import {
  Contract,
  ContractFactory,
  Interface,
  isError,
  keccak256,
  parseEther,
  type JsonRpcSigner,
  type TransactionReceipt,
  type TransactionRequest,
} from "ethers";
import baselineArtifact from "../../../artifacts/contracts/vault/BaselineVault.sol/BaselineVault.json";
import secureArtifact from "../../../artifacts/contracts/vault/SecureVault.sol/SecureVault.json";
import probeArtifact from "../../../artifacts/contracts/test/LocalCallbackProbe.sol/LocalCallbackProbe.json";
import { getProvider } from "../../blockchain/provider";
import {
  getDevelopmentAccounts,
  getDevelopmentSigner,
  verifyLocalNetwork,
} from "../../blockchain/network";
import type {
  LiveExperimentState,
  LiveSnapshot,
  LiveVault,
  LiveVersion,
  LiveWorkspace,
} from "./live-reentrancy.types";

const victimDeposit = parseEther("5");
const participantDeposit = parseEther("1");
const cap = parseEther("10");
const vaultInterface = new Interface(baselineArtifact.abi);
const probeInterface = new Interface(probeArtifact.abi);
const clone = <T>(value: T): T => structuredClone(value);

export class LiveTransactionPending extends Error {
  constructor(public readonly hash: string | null) {
    super(
      hash
        ? "Transaction is awaiting a receipt. Check pending transaction to continue the same operation; it will not be resubmitted."
        : "Submission outcome is unknown. No transaction hash was returned. Do not retry this session blindly; inspect local Ganache first.",
    );
  }
}

/** Fresh exact lab bytecode only. No arbitrary target, RPC URL, or recipient input. */
export async function createLiveReentrancyExperiment(
  onChange: (state: LiveExperimentState) => void = () => {},
  workspace?: LiveWorkspace,
) {
  await verifyLocalNetwork();
  const accounts = await getDevelopmentAccounts();
  const operator = accounts[0];
  const victim = accounts[1];
  const genesisHash = (await getProvider().getBlock(0))?.hash;
  if (!operator || !victim || operator === victim || !genesisHash)
    throw new Error(
      "Two distinct unlocked local accounts and a genesis block are required.",
    );
  const state: LiveExperimentState = {
    id: crypto.randomUUID(),
    operator,
    victim,
    genesisHash,
    prepared: false,
    vaults: {},
    depositGuard: null,
    transactions: [],
  };
  if (workspace) {
    if (
      workspace.genesisHash !== genesisHash ||
      workspace.operator !== operator ||
      workspace.victim !== victim
    )
      throw new Error(
        "Workspace does not match the current local development chain.",
      );
    for (const version of ["baseline", "secure"] as const) {
      state.vaults[version] = {
        version,
        ...workspace.vaults[version],
        initial: null,
        current: null,
        afterRun: null,
        afterRecovery: null,
        recoveredWei: null,
        withdrawal: "not attempted",
        depositWei: null,
        withdrawalEvents: [],
      };
    }
    state.prepared = true;
  }
  const receipts = new Map<string, TransactionReceipt>();
  let active = false;
  function emit() {
    onChange(clone(state));
  }
  async function assertChain() {
    await verifyLocalNetwork();
    if ((await getProvider().getBlock(0))?.hash !== genesisHash)
      throw new Error(
        "Ganache was restarted. This experiment is stale; prepare a fresh experiment.",
      );
    for (const tx of state.transactions) {
      const saved = receipts.get(tx.key);
      if (
        saved &&
        (await getProvider().getTransactionReceipt(saved.hash))?.blockHash !==
          saved.blockHash
      )
        throw new Error(
          "An experiment transaction was removed from this chain. Prepare a fresh experiment.",
        );
    }
  }
  async function exclusive<T>(action: () => Promise<T>): Promise<T> {
    if (active)
      throw new Error("An experiment operation is already in progress.");
    active = true;
    try {
      await assertChain();
      return await action();
    } finally {
      active = false;
    }
  }
  async function transact(
    key: string,
    label: string,
    signer: JsonRpcSigner,
    request: TransactionRequest,
    expectedRevert = false,
  ): Promise<TransactionReceipt> {
    await assertChain();
    let entry = state.transactions.find((tx) => tx.key === key);
    if (entry?.status === "unknown") throw new LiveTransactionPending(null);
    let receipt = receipts.get(key);
    if (receipt) {
      if (receipt.status !== 1 && !expectedRevert)
        throw new Error(`${label} reverted. Prepare a new experiment.`);
      return receipt;
    }
    if (!entry) {
      entry = {
        key,
        label,
        hash: null,
        status: "submitting",
        blockNumber: null,
        gasUsed: null,
        feeWei: null,
        from: signer.address,
        to: typeof request.to === "string" ? request.to : null,
        contractAddress: null,
        expectedRevert,
      };
      state.transactions.push(entry);
      emit();
      try {
        const transaction = await signer.sendTransaction(request);
        entry.hash = transaction.hash;
        entry.status = "pending";
        emit();
      } catch (error: unknown) {
        // A transport failure can happen after acceptance. Never automatically resend.
        entry.status = "unknown";
        emit();
        if (
          isError(error, "CALL_EXCEPTION") ||
          isError(error, "INSUFFICIENT_FUNDS")
        )
          throw new Error(
            `${label} was rejected before a receipt: ${error.shortMessage}. Prepare a fresh experiment.`,
          );
        throw new LiveTransactionPending(null);
      }
    }
    if (!entry.hash) throw new LiveTransactionPending(null);
    receipt =
      (await getProvider().getTransactionReceipt(entry.hash)) ?? undefined;
    if (!receipt) {
      try {
        receipt =
          (await getProvider().waitForTransaction(entry.hash, 1, 10_000)) ??
          undefined;
      } catch {
        throw new LiveTransactionPending(entry.hash);
      }
    }
    if (!receipt) throw new LiveTransactionPending(entry.hash);
    receipts.set(key, receipt);
    Object.assign(entry, {
      status: receipt.status === 1 ? "confirmed" : "reverted",
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      feeWei: receipt.fee,
      contractAddress: receipt.contractAddress,
    });
    emit();
    if (receipt.status !== 1 && !expectedRevert)
      throw new Error(`${label} reverted on chain. Prepare a new experiment.`);
    return receipt;
  }
  async function deploy(
    version: LiveVersion,
    key: string,
    nestedDeposit = false,
  ): Promise<LiveVault> {
    const signer = await getDevelopmentSigner(operator!);
    const artifact = version === "baseline" ? baselineArtifact : secureArtifact;
    const deployment = await new ContractFactory(
      artifact.abi,
      artifact.bytecode,
    ).getDeployTransaction(...(version === "secure" ? [cap] : []));
    const receipt = await transact(
      `${key}-vault`,
      `Deploy ${key} vault`,
      signer,
      deployment,
    );
    if (!receipt.contractAddress)
      throw new Error("Vault deployment address missing.");
    const address = receipt.contractAddress;
    if (
      keccak256(await getProvider().getCode(address)) !==
      keccak256(artifact.deployedBytecode)
    )
      throw new Error(
        "Experiment vault runtime differs from the compiled lab bytecode.",
      );
    const probeDeployment = await new ContractFactory(
      probeArtifact.abi,
      probeArtifact.bytecode,
    ).getDeployTransaction(address, nestedDeposit);
    const probeReceipt = await transact(
      `${key}-probe`,
      `Deploy ${key} callback contract`,
      signer,
      probeDeployment,
    );
    if (!probeReceipt.contractAddress)
      throw new Error("Probe deployment address missing.");
    return {
      version,
      address,
      probe: probeReceipt.contractAddress,
      initial: null,
      current: null,
      afterRun: null,
      afterRecovery: null,
      recoveredWei: null,
      withdrawal: "not attempted",
      depositWei: null,
      withdrawalEvents: [],
    };
  }
  async function read(vault: LiveVault): Promise<LiveSnapshot> {
    const artifact =
      vault.version === "baseline" ? baselineArtifact : secureArtifact;
    if (
      keccak256(await getProvider().getCode(vault.address)) !==
      keccak256(artifact.deployedBytecode)
    )
      throw new Error(
        "Experiment vault is no longer present with the expected code. Prepare a new experiment.",
      );
    const blockNumber = await getProvider().getBlockNumber();
    const at = { blockTag: blockNumber };
    const contract = new Contract(vault.address, artifact.abi, getProvider());
    const probe = new Contract(vault.probe, probeArtifact.abi, getProvider());
    const [target, owner] = await Promise.all([
      probe.getFunction("vault").staticCall(at),
      probe.getFunction("operator").staticCall(at),
    ]);
    if (
      String(target).toLowerCase() !== vault.address.toLowerCase() ||
      String(owner).toLowerCase() !== operator!.toLowerCase()
    )
      throw new Error("Probe identity does not match this experiment.");
    const [
      vaultWei,
      victimCreditWei,
      probeCreditWei,
      probeHeldWei,
      callbacks,
      blocked,
      callbackCreditWei,
      callbackBackingWei,
      started,
    ] = await Promise.all([
      getProvider().getBalance(vault.address, blockNumber),
      contract.getFunction("balanceOf").staticCall(victim, at),
      contract.getFunction("balanceOf").staticCall(vault.probe, at),
      getProvider().getBalance(vault.probe, blockNumber),
      ...[
        "callbacks",
        "blocked",
        "creditDuringCallback",
        "fundsDuringCallback",
        "started",
      ].map((name) => probe.getFunction(name).staticCall(at)),
    ]);
    return {
      blockNumber,
      vaultWei,
      victimCreditWei,
      probeCreditWei,
      probeHeldWei,
      callbacks,
      blocked,
      callbackCreditWei,
      callbackBackingWei,
      started,
    };
  }
  async function seed(vault: LiveVault, key: string) {
    await transact(
      `${key}-fund`,
      `Victim deposits 5 ETH in ${key}`,
      await getDevelopmentSigner(victim!),
      {
        to: vault.address,
        data: vaultInterface.encodeFunctionData("deposit"),
        value: victimDeposit,
        gasLimit: 200_000,
      },
    );
    vault.current = await read(vault);
    vault.initial ??= clone(vault.current);
    emit();
  }
  async function runProbe(vault: LiveVault, key: string) {
    const receipt = await transact(
      `${key}-run`,
      `Run ${key} reentrancy experiment (1 ETH)`,
      await getDevelopmentSigner(operator!),
      {
        to: vault.probe,
        data: probeInterface.encodeFunctionData("run"),
        value: participantDeposit,
        gasLimit: 2_000_000,
      },
    );
    let deposit = 0n;
    const withdrawals: LiveVault["withdrawalEvents"] = [];
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== vault.address.toLowerCase()) continue;
      const event = vaultInterface.parseLog(log);
      if (event?.args[0]?.toLowerCase() !== vault.probe.toLowerCase()) continue;
      if (event.name === "Deposited") deposit += event.args[1] as bigint;
      if (event.name === "Withdrawn")
        withdrawals.push({
          account: event.args[0] as string,
          amountWei: event.args[1] as bigint,
        });
    }
    vault.depositWei = deposit;
    vault.withdrawalEvents = withdrawals;
    vault.current = await read(vault);
    vault.afterRun ??= clone(vault.current);
    emit();
  }
  async function recoverVault(vault: LiveVault, key: string) {
    if (!vault.afterRun)
      throw new Error("Run both experiments before victim recovery.");
    const receipt = await transact(
      `${key}-recover`,
      `Victim attempts ${key} recovery (5 ETH)`,
      await getDevelopmentSigner(victim!),
      {
        to: vault.address,
        data: vaultInterface.encodeFunctionData("withdraw", [victimDeposit]),
        gasLimit: 300_000,
      },
      true,
    );
    vault.withdrawal = receipt.status === 1 ? "successful" : "reverted";
    let recovered = 0n;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== vault.address.toLowerCase()) continue;
      const event = vaultInterface.parseLog(log);
      if (
        event?.name === "Withdrawn" &&
        String(event.args[0]).toLowerCase() === victim!.toLowerCase()
      )
        recovered += event.args[1] as bigint;
    }
    vault.recoveredWei = recovered;
    vault.current = await read(vault);
    vault.afterRecovery ??= clone(vault.current);
    emit();
  }
  async function prepare() {
    return exclusive(async () => {
      for (const version of ["baseline", "secure"] as const) {
        state.vaults[version] ??= await deploy(version, version);
        emit();
        await seed(state.vaults[version]!, version);
      }
      state.prepared = true;
      emit();
      return clone(state);
    });
  }
  async function run(version: LiveVersion) {
    return exclusive(async () => {
      if (!state.prepared || !state.vaults[version])
        throw new Error("Prepare the experiment first.");
      await runProbe(state.vaults[version]!, version);
      return clone(state);
    });
  }
  async function recover() {
    return exclusive(async () => {
      if (!state.vaults.baseline?.afterRun || !state.vaults.secure?.afterRun)
        throw new Error("Run both baseline and secure experiments first.");
      for (const version of ["baseline", "secure"] as const)
        await recoverVault(state.vaults[version]!, version);
      return clone(state);
    });
  }
  async function testDepositGuard() {
    return exclusive(async () => {
      if (!state.prepared) throw new Error("Prepare the experiment first.");
      state.depositGuard ??= await deploy("secure", "deposit-guard", true);
      emit();
      await seed(state.depositGuard, "deposit-guard");
      await runProbe(state.depositGuard, "deposit-guard");
      // Keep the measured pre-recovery frame, then return the victim's local ETH.
      await recoverVault(state.depositGuard, "deposit-guard");
      return clone(state);
    });
  }
  async function refresh() {
    return exclusive(async () => {
      for (const vault of Object.values(state.vaults))
        vault.current = await read(vault);
      if (state.depositGuard)
        state.depositGuard.current = await read(state.depositGuard);
      emit();
      return clone(state);
    });
  }
  emit();
  return {
    prepare,
    run,
    recover,
    testDepositGuard,
    refresh,
    getState: () => clone(state),
  };
}
export type LiveReentrancyExperiment = Awaited<
  ReturnType<typeof createLiveReentrancyExperiment>
>;
