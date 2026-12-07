import { expect } from "chai";
import {
  AbiCoder,
  isError,
  type ConstantContractMethod,
  type ContractMethod,
  type ContractTransactionReceipt,
  type ContractTransactionResponse,
  type Signer,
} from "ethers";
import { ethers, network } from "hardhat";
import { assertLocalGanache } from "../../src/blockchain/local-network";

export const vaultNames = ["BaselineVault", "SecureVault"] as const;
export type VaultName = (typeof vaultNames)[number];
export const defaultWithdrawalLimit = ethers.parseEther("10");

/** Fresh deployment for each test, using the same IVault ABI for both implementations. */
export async function vaultFixture(
  name: VaultName,
  withdrawalLimit = defaultWithdrawalLimit,
) {
  if (network.name !== "ganache") throw new Error("Local Ganache required.");
  await assertLocalGanache(ethers.provider);
  const [owner, alice, bob] = await ethers.getSigners();
  if (!owner || !alice || !bob)
    throw new Error("Three local accounts required.");
  const factory = await ethers.getContractFactory(name, owner);
  const vault = await factory.deploy(
    ...(name === "SecureVault" ? [withdrawalLimit] : []),
  );
  await vault.waitForDeployment();
  const address = await vault.getAddress();

  const interfaceContract = await ethers.getContractAt("IVault", address);
  function vaultFor(signer: Signer) {
    const connected = interfaceContract.connect(signer);
    // Narrow ethers' dynamic ABI methods at this single boundary to match IVault.
    return {
      deposit: connected.getFunction("deposit") as ContractMethod<[], void>,
      withdraw: connected.getFunction("withdraw") as ContractMethod<
        [bigint],
        void
      >,
      balanceOf: connected.getFunction("balanceOf") as ConstantContractMethod<
        [string],
        bigint
      >,
      totalBalance: connected.getFunction(
        "totalBalance",
      ) as ConstantContractMethod<[], bigint>,
    };
  }

  const account = vaultFor(owner);
  async function expectVaultEvent(
    transaction: ContractTransactionResponse,
    name:
      | "Deposited"
      | "Withdrawn"
      | "Paused"
      | "Unpaused"
      | "WithdrawalLimitUpdated",
    args: readonly (string | bigint)[],
  ): Promise<void> {
    const receipt = await confirmed(transaction);
    const matchingEvents = receipt.logs
      .filter((log) => log.address.toLowerCase() === address.toLowerCase())
      .map((log) => vault.interface.parseLog(log))
      .filter((event) => event?.name === name);
    expect(matchingEvents).to.have.length(1);
    expect(Array.from(matchingEvents[0]!.args)).to.deep.equal(args);
  }

  return {
    vault,
    address,
    owner,
    alice,
    bob,
    vaultFor,
    account,
    expectVaultEvent,
  };
}

export async function confirmed(
  transaction: ContractTransactionResponse,
): Promise<ContractTransactionReceipt> {
  const receipt = await transaction.wait();
  if (!receipt || receipt.status !== 1)
    throw new Error("Transaction was not successful.");
  return receipt;
}

/** Match an EVM call revert and its reason; RPC or connection failures must fail. */
export async function expectRevert(
  action: Promise<unknown>,
  reason: string,
): Promise<void> {
  try {
    await action;
  } catch (error: unknown) {
    // Hardhat may preserve Ganache's ProviderError rather than wrapping it.
    const data = isError(error, "CALL_EXCEPTION")
      ? error.data
      : error instanceof Error && "data" in error
        ? error.data
        : null;
    if (typeof data !== "string" || !data.startsWith("0x08c379a0")) throw error;
    const [decodedReason] = AbiCoder.defaultAbiCoder().decode(
      ["string"],
      `0x${data.slice(10)}`,
    );
    expect(decodedReason).to.equal(reason);
    return;
  }
  throw new Error(`Expected revert: ${reason}`);
}

export async function expectMinedRevert(
  action: Promise<ContractTransactionResponse>,
): Promise<void> {
  try {
    await (await action).wait();
  } catch (error: unknown) {
    if (!isError(error, "CALL_EXCEPTION")) throw error;
    expect(error.receipt?.status).to.equal(0);
    return;
  }
  throw new Error("Expected a mined transaction to revert.");
}
