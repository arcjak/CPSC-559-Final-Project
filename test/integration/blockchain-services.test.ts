import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "chai";
import { deployVaults } from "../../scripts/deployment/deploy";
import { seedVaults } from "../../scripts/setup/seed";
import { resetClassroom } from "../../scripts/setup/reset";
import {
  loadDeploymentMetadata,
  type DeploymentMetadata,
} from "../../src/blockchain/deployment";
import {
  loadVaultContracts,
  connectVault,
} from "../../src/blockchain/contracts";
import {
  getDevelopmentAccounts,
  getDevelopmentSigner,
} from "../../src/blockchain/network";
import { getProvider, closeProvider } from "../../src/blockchain/provider";
import { createVaultService } from "../../src/features/vault/vault.service";
import type { VaultVersion } from "../../src/features/vault/vault.types";
import {
  getTransactionReceipt,
  submitTransaction,
} from "../../src/features/transactions/transaction.service";
import { ethToWei } from "../../src/utils/currency";

describe("Phase 3 deployment and blockchain services", () => {
  let directory: string;
  let path: string;
  let metadata: DeploymentMetadata;
  let alice: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "defi-services-"));
    path = join(directory, "local.json");
    metadata = await deployVaults(path);
    const accounts = await getDevelopmentAccounts();
    assert.ok(accounts[1]);
    alice = accounts[1];
  });
  afterEach(async () => {
    closeProvider();
    await rm(directory, { recursive: true, force: true });
  });

  it("exports confirmed deployments and creates services from generated addresses/ABIs", async () => {
    const loaded = await loadDeploymentMetadata(path);
    expect(loaded).to.deep.equal(metadata);
    expect(loaded.chainId).to.equal(1337);
    expect(Number.isFinite(Date.parse(loaded.deployedAt))).to.equal(true);
    const service = await createVaultService(path);
    for (const version of ["baseline", "secure"] as const) {
      const state = await service.getState(version);
      expect(state.totalBalanceWei).to.equal(0n);
      if (state.version === "secure") {
        expect(state.paused).to.equal(false);
        expect(state.withdrawalLimitWei).to.equal(ethToWei("10"));
      }
    }
  });

  it("deposits and partially withdraws through services with receipts and decoded events", async () => {
    const service = await createVaultService(path);
    const versions: VaultVersion[] = ["baseline", "secure"];
    for (const version of versions) {
      const deposit = await service.deposit({
        version,
        account: alice,
        amountWei: ethToWei("1.25"),
      });
      assert.equal(deposit.status, "confirmed");
      expect(deposit.receipt.status).to.equal("success");
      expect(deposit.events).to.deep.equal([
        { name: "Deposited", account: alice, amountWei: ethToWei("1.25") },
      ]);
      const withdrawal = await service.withdraw({
        version,
        account: alice,
        amountWei: ethToWei("0.25"),
      });
      assert.equal(withdrawal.status, "confirmed");
      expect(withdrawal.events).to.deep.equal([
        { name: "Withdrawn", account: alice, amountWei: ethToWei("0.25") },
      ]);
      expect(await getTransactionReceipt(withdrawal.hash)).to.deep.equal(
        withdrawal.receipt,
      );
      expect(withdrawal.receipt.gasUsed > 0n).to.equal(true);
      expect(typeof withdrawal.receipt.feeWei).to.equal("bigint");
      expect(
        (await service.getAccountBalance(version, alice)).balanceWei,
      ).to.equal(ethToWei("1"));
      const state = await service.getState(version);
      expect(state.totalBalanceWei).to.equal(ethToWei("1"));
      expect(await getProvider().getBalance(state.address)).to.equal(
        state.totalBalanceWei,
      );
    }
  });

  it("returns readable validation and insufficient-credit errors without claiming success", async () => {
    const service = await createVaultService(path);
    const invalid = await service.deposit({
      version: "secure",
      account: alice,
      amountWei: 0n,
    });
    assert.equal(invalid.status, "failed");
    expect(invalid.error.code).to.equal("validation");
    expect(invalid.hash).to.equal(null);
    const insufficient = await service.withdraw({
      version: "secure",
      account: alice,
      amountWei: 1n,
    });
    assert.equal(insufficient.status, "failed");
    expect(insufficient.error.code).to.equal("reverted");
    expect(insufficient.error.message).to.equal("Insufficient balance");
    expect((await service.getState("secure")).totalBalanceWei).to.equal(0n);
  });

  it("normalizes a mined reverting transaction and preserves its hash/receipt", async () => {
    const context = await loadVaultContracts(path);
    const vault = connectVault(
      context.contracts.BaselineVault,
      await getDevelopmentSigner(alice),
    );
    const result = await submitTransaction(
      () => vault.withdraw.send(1n, { gasLimit: 300_000 }),
      vault,
    );
    assert.equal(result.status, "failed");
    assert.ok(result.hash);
    expect(result.receipt?.status).to.equal("reverted");
    expect(result.events).to.deep.equal([]);
    expect((await getTransactionReceipt(result.hash))?.status).to.equal(
      "reverted",
    );
  });

  it("seeds the same exact balances and repeats without extra deposits", async () => {
    await seedVaults(path);
    const blockBefore = await getProvider().getBlockNumber();
    await seedVaults(path);
    expect(await getProvider().getBlockNumber()).to.equal(blockBefore);
    const accounts = await getDevelopmentAccounts();
    assert.ok(accounts[2]);
    const service = await createVaultService(path);
    for (const version of ["baseline", "secure"] as const) {
      expect(
        (await service.getAccountBalance(version, alice)).balanceWei,
      ).to.equal(ethToWei("5"));
      expect(
        (await service.getAccountBalance(version, accounts[2])).balanceWei,
      ).to.equal(ethToWei("3"));
      expect((await service.getState(version)).totalBalanceWei).to.equal(
        ethToWei("8"),
      );
    }
  });

  it("resets to fresh seeded vaults and rejects services holding old metadata", async () => {
    const oldService = await createVaultService(path);
    await oldService.deposit({
      version: "baseline",
      account: alice,
      amountWei: ethToWei("6"),
    });
    await assert.rejects(() => seedVaults(path), /exceed seed targets/);
    await resetClassroom(path);
    const next = await loadDeploymentMetadata(path);
    expect(next.deploymentId).not.to.equal(metadata.deploymentId);
    expect(next.contracts.BaselineVault.address).not.to.equal(
      metadata.contracts.BaselineVault.address,
    );
    await assert.rejects(
      () => oldService.getState("baseline"),
      /deployment changed/,
    );
    const service = await createVaultService(path);
    expect((await service.getState("baseline")).totalBalanceWei).to.equal(
      ethToWei("8"),
    );
    expect((await service.getState("secure")).totalBalanceWei).to.equal(
      ethToWei("8"),
    );
  });

  it("rejects missing, malformed, wrong-chain, and stale deployment metadata", async () => {
    await assert.rejects(
      () => createVaultService(join(directory, "missing.json")),
      /metadata is missing/,
    );
    await writeFile(path, "{broken");
    await assert.rejects(
      () => createVaultService(path),
      /metadata is missing or unreadable/,
    );
    await writeFile(path, JSON.stringify({ ...metadata, chainId: 1 }));
    await assert.rejects(
      () => createVaultService(path),
      /Invalid deployment metadata/,
    );
    const changed = structuredClone(metadata);
    changed.contracts.BaselineVault.runtimeCodeHash = `0x${"0".repeat(64)}`;
    await writeFile(path, JSON.stringify(changed));
    await assert.rejects(
      () => createVaultService(path),
      /Stale BaselineVault deployment/,
    );
  });

  it("rejects metadata after its deployment transactions have been reverted", async () => {
    const snapshot: unknown = await getProvider().send("evm_snapshot", []);
    await deployVaults(path);
    await getProvider().send("evm_revert", [snapshot]);
    await assert.rejects(
      () => createVaultService(path),
      /Stale BaselineVault deployment/,
    );
  });
});
