import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  Contract,
  ContractFactory,
  Interface,
  keccak256,
  parseEther,
} from "ethers";
import baseline from "../../artifacts/contracts/vault/BaselineVault.sol/BaselineVault.json";
import secure from "../../artifacts/contracts/vault/SecureVault.sol/SecureVault.json";
import probeArtifact from "../../artifacts/contracts/test/LocalCallbackProbe.sol/LocalCallbackProbe.json";
import {
  deploymentPath,
  loadDeploymentMetadata,
  type DeploymentMetadata,
  type ContractDeployment,
} from "../../src/blockchain/deployment";
import { verifyDeployment } from "../../src/blockchain/contracts.shared";
import {
  getDevelopmentAccounts,
  getDevelopmentSigner,
  verifyLocalNetwork,
} from "../../src/blockchain/network";
import { closeProvider, getProvider } from "../../src/blockchain/provider";
import { LOCAL_RPC_URL } from "../../src/blockchain/local-network";
import { createLiveReentrancyExperiment } from "../../src/features/security/live-reentrancy.service";
import type {
  LiveVersion,
  LiveWorkspace,
} from "../../src/features/security/live-reentrancy.types";
import { exportArtifacts } from "../deployment/exportArtifacts";

interface WorkspaceManifest extends LiveWorkspace {
  schemaVersion: 1;
  deploymentId: string;
  probeTransactions: Record<LiveVersion, { hash: string; blockHash: string }>;
}
const versions = ["baseline", "secure"] as const;
const artifactFor = (version: LiveVersion) =>
  version === "baseline" ? baseline : secure;
const manifestPath = (path: string) => `${path}.live.json`;

/** Reuse the existing regression implementation; publish its real vaults to the UI. */
export async function prepareLiveDemo(
  path = deploymentPath,
): Promise<DeploymentMetadata> {
  const experiment = await createLiveReentrancyExperiment();
  const state = await experiment.prepare();
  const provider = getProvider();
  const contracts = {} as DeploymentMetadata["contracts"];
  const manifest: WorkspaceManifest = {
    schemaVersion: 1,
    deploymentId: randomUUID(),
    genesisHash: state.genesisHash,
    operator: state.operator,
    victim: state.victim,
    vaults: {} as LiveWorkspace["vaults"],
    probeTransactions: {} as WorkspaceManifest["probeTransactions"],
  };
  let timestamp = 0;
  for (const version of versions) {
    const vault = state.vaults[version];
    const tx = state.transactions.find(
      (entry) => entry.key === `${version}-vault`,
    );
    const probeTx = state.transactions.find(
      (entry) => entry.key === `${version}-probe`,
    );
    assert.ok(vault && tx?.hash && probeTx?.hash);
    const receipt = await provider.getTransactionReceipt(tx.hash);
    const probeReceipt = await provider.getTransactionReceipt(probeTx.hash);
    const block = receipt && (await provider.getBlock(receipt.blockHash));
    assert.ok(receipt && probeReceipt && block);
    const name = version === "baseline" ? "BaselineVault" : "SecureVault";
    const entry: ContractDeployment = {
      name,
      address: vault.address,
      abi: new Interface(artifactFor(version).abi).format(),
      transactionHash: receipt.hash,
      blockHash: receipt.blockHash,
      runtimeCodeHash: keccak256(await provider.getCode(vault.address)),
    };
    contracts[name] = entry;
    manifest.vaults[version] = { address: vault.address, probe: vault.probe };
    manifest.probeTransactions[version] = {
      hash: probeReceipt.hash,
      blockHash: probeReceipt.blockHash,
    };
    timestamp = Math.max(timestamp, block.timestamp);
  }
  const metadata: DeploymentMetadata = {
    schemaVersion: 1,
    deploymentId: manifest.deploymentId,
    chainId: 1337,
    networkId: 5777,
    genesisHash: state.genesisHash,
    deployedAt: new Date(timestamp * 1000).toISOString(),
    contracts,
  };
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${manifestPath(path)}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`);
  await rename(temporary, manifestPath(path));
  await exportArtifacts(metadata, path);
  return metadata;
}

/** Validate chain, deployment receipts, exact vault bytecode and probe creation input. */
export async function validateLiveDemo(
  path = deploymentPath,
): Promise<WorkspaceManifest> {
  await verifyLocalNetwork();
  const metadata = await loadDeploymentMetadata(path);
  await verifyDeployment(metadata);
  const manifest = JSON.parse(
    await readFile(manifestPath(path), "utf8"),
  ) as WorkspaceManifest;
  const accounts = await getDevelopmentAccounts();
  assert.ok(
    manifest.schemaVersion === 1 &&
      manifest.deploymentId === metadata.deploymentId &&
      manifest.genesisHash === metadata.genesisHash &&
      manifest.operator === accounts[0] &&
      manifest.victim === accounts[1],
    "Workspace changed or is invalid. Run npm run demo:prepare.",
  );
  const provider = getProvider();
  const signer = await getDevelopmentSigner(manifest.operator);
  for (const version of versions) {
    const vault = manifest.vaults[version];
    const name = version === "baseline" ? "BaselineVault" : "SecureVault";
    assert.equal(
      vault.address,
      metadata.contracts[name].address,
      "Vault address changed.",
    );
    assert.equal(
      keccak256(await provider.getCode(vault.address)),
      keccak256(artifactFor(version).deployedBytecode),
      "Expected exact compiled lab vault bytecode.",
    );
    const saved = manifest.probeTransactions[version];
    const tx = await provider.getTransaction(saved.hash);
    const receipt = await provider.getTransactionReceipt(saved.hash);
    const expected = await new ContractFactory(
      probeArtifact.abi,
      probeArtifact.bytecode,
      signer,
    ).getDeployTransaction(vault.address, false);
    assert.ok(
      tx &&
        receipt &&
        receipt.status === 1 &&
        receipt.blockHash === saved.blockHash &&
        receipt.contractAddress === vault.probe &&
        tx.from === manifest.operator &&
        tx.to === null &&
        tx.data === expected.data,
      "Probe is not the existing authorized regression fixture.",
    );
    const probe = new Contract(vault.probe, probeArtifact.abi, provider);
    assert.equal(await probe.getFunction("vault").staticCall(), vault.address);
    assert.equal(
      await probe.getFunction("operator").staticCall(),
      manifest.operator,
    );
    assert.equal(await probe.getFunction("attemptDeposit").staticCall(), false);
  }
  return manifest;
}

export async function runLiveDemo(path = deploymentPath): Promise<void> {
  const workspace = await validateLiveDemo(path);
  const experiment = await createLiveReentrancyExperiment(() => {}, workspace);
  const before = await experiment.refresh();
  // Check BOTH fixtures before submitting either probe transaction.
  for (const version of versions) {
    const vault = before.vaults[version];
    assert.ok(vault?.current);
    assert.equal(
      vault.current.started,
      false,
      "Scenario already started. Run npm run demo:prepare to repeat.",
    );
    assert.equal(
      vault.current.vaultWei,
      parseEther("5"),
      "Expected exactly 5 ETH backing. Prepare again after normal operations.",
    );
    assert.equal(
      vault.current.victimCreditWei,
      parseEther("5"),
      "Expected exactly 5 ETH victim credit.",
    );
    assert.equal(vault.current.probeCreditWei, 0n);
    assert.equal(vault.current.probeHeldWei, 0n);
    if (version === "secure") {
      const contract = new Contract(vault.address, secure.abi, getProvider());
      assert.equal(await contract.getFunction("paused").staticCall(), false);
      assert.equal(
        await contract.getFunction("withdrawalLimit").staticCall(),
        parseEther("10"),
      );
    }
  }
  for (const version of versions) {
    await validateLiveDemo(path);
    const state = await experiment.run(version);
    const observed = state.vaults[version]?.current;
    assert.ok(observed);
    const isBaseline = version === "baseline";
    assert.equal(observed.callbacks, isBaseline ? 6n : 1n);
    assert.equal(observed.victimCreditWei, parseEther("5"));
    assert.equal(observed.vaultWei, isBaseline ? 0n : parseEther("5"));
    assert.equal(observed.callbackCreditWei, isBaseline ? parseEther("1") : 0n);
    assert.equal(observed.callbackBackingWei, parseEther("5"));
    assert.equal(observed.probeCreditWei, 0n);
    assert.equal(
      observed.probeHeldWei,
      isBaseline ? parseEther("6") : parseEther("1"),
    );
    if (!isBaseline) assert.equal(observed.blocked, 1n);
    console.log(
      `${version}: ${state.transactions.find((tx) => tx.key === `${version}-run`)?.hash}`,
    );
    console.log(
      `Observed vault funds ${observed.vaultWei} wei; victim credit ${observed.victimCreditWei} wei; callbacks ${observed.callbacks}.`,
    );
  }
  console.log(
    "Both scenarios executed on the dashboard vaults. Select Account 1 and withdraw 5 ETH from each vault in the browser.",
  );
}

async function main() {
  if (LOCAL_RPC_URL !== "http://127.0.0.1:8545")
    throw new Error(
      "Live demonstration requires the fixed interactive Ganache endpoint at 127.0.0.1:8545.",
    );
  const [action, ...extra] = process.argv.slice(2);
  if (!action || !["prepare", "run"].includes(action) || extra.length)
    throw new Error(
      "Use npm run demo:prepare or npm run demo:run; no targets or network arguments are accepted.",
    );
  await mkdir(dirname(deploymentPath), { recursive: true });
  const lockPath = `${deploymentPath}.live.lock`;
  const lock = await open(lockPath, "wx");
  try {
    if (action === "prepare") {
      const metadata = await prepareLiveDemo();
      console.log(
        "Live workspace prepared: Account 1 has 5 ETH credit and each vault holds 5 ETH. Dashboard updates automatically.",
      );
      console.log(
        `Baseline: ${metadata.contracts.BaselineVault.address}\nSecure: ${metadata.contracts.SecureVault.address}`,
      );
    } else await runLiveDemo();
  } finally {
    await lock.close();
    await rm(lockPath, { force: true });
  }
}
if (require.main === module)
  void main()
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(closeProvider);
