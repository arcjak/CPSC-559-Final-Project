import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Contract, parseEther } from "ethers";
import probeArtifact from "../../artifacts/contracts/test/LocalCallbackProbe.sol/LocalCallbackProbe.json";
import {
  prepareLiveDemo,
  runLiveDemo,
  validateLiveDemo,
} from "../../scripts/setup/live-demo";
import { loadDeploymentMetadata } from "../../src/blockchain/deployment";
import { getProvider, closeProvider } from "../../src/blockchain/provider";
import { createVaultService } from "../../src/features/vault/vault.service";
import { createChainHistoryReader } from "../../src/features/transactions/chain-history.service";

// New integration coverage; original security regression tests/fixtures remain unchanged.
describe("Shared live demonstration workspace", () => {
  let directory: string;
  let path: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "live-workspace-"));
    path = join(directory, "local.json");
    await prepareLiveDemo(path);
  });
  afterEach(async () => {
    closeProvider();
    await rm(directory, { recursive: true, force: true });
  });

  it("runs the existing bounded scenarios on the displayed vaults, then records real victim recovery and a mined revert", async () => {
    const workspace = await validateLiveDemo(path);
    const history = createChainHistoryReader(() =>
      loadDeploymentMetadata(path),
    );
    const service = await createVaultService(path);
    for (const version of ["baseline", "secure"] as const) {
      assert.equal(
        (await service.getState(version)).totalBalanceWei,
        parseEther("5"),
      );
      assert.equal(
        (await service.getAccountBalance(version, workspace.victim)).balanceWei,
        parseEther("5"),
      );
    }
    await runLiveDemo(path);
    assert.equal((await service.getState("baseline")).totalBalanceWei, 0n);
    assert.equal(
      (await service.getState("secure")).totalBalanceWei,
      parseEther("5"),
    );
    const observed = await history();
    const baselineRun = observed.entries.find(
      (tx) => tx.to === workspace.vaults.baseline.probe,
    )!;
    assert.ok(baselineRun);
    assert.equal(baselineRun.valueWei, parseEther("1"));
    assert.equal(
      baselineRun.events
        .filter((event) => event.name === "Withdrawn")
        .reduce((sum, event) => sum + event.amountWei, 0n),
      parseEther("6"),
    );
    const failed = await service.withdraw({
      version: "baseline",
      account: workspace.victim,
      amountWei: parseEther("5"),
      submitReverting: true,
    });
    assert.equal(failed.status, "failed");
    assert.ok(failed.hash);
    assert.equal(failed.receipt?.status, "reverted");
    const recovered = await service.withdraw({
      version: "secure",
      account: workspace.victim,
      amountWei: parseEther("5"),
      submitReverting: true,
    });
    assert.equal(recovered.status, "confirmed");
    assert.equal(
      (await service.getAccountBalance("baseline", workspace.victim))
        .balanceWei,
      parseEther("5"),
    );
    assert.equal(
      (await service.getAccountBalance("secure", workspace.victim)).balanceWei,
      0n,
    );
    assert.equal((await service.getState("secure")).totalBalanceWei, 0n);
    const after = await history();
    const reverted = after.entries.find((entry) => entry.hash === failed.hash)!;
    assert.equal(reverted.status, "reverted");
    assert.equal(reverted.amountWei, parseEther("5"));
    assert.equal(reverted.transferredValueWei, 0n);
    assert.deepEqual(reverted.events, []);
    const payout = after.entries.find(
      (entry) => entry.hash === recovered.hash,
    )!;
    assert.equal(payout.valueWei, 0n); // withdraw call sends no top-level ETH
    assert.equal(payout.events[0]?.amountWei, parseEther("5")); // actual outgoing value is in the mined event
    await assert.rejects(() => runLiveDemo(path), /already started/);
  });

  it("rejects unequal initial funds before either scenario executes", async () => {
    const workspace = await validateLiveDemo(path);
    const service = await createVaultService(path);
    await service.deposit({
      version: "baseline",
      account: workspace.victim,
      amountWei: parseEther("0.1"),
    });
    await assert.rejects(() => runLiveDemo(path), /exactly 5 ETH backing/);
    for (const version of ["baseline", "secure"] as const) {
      const probe = new Contract(
        workspace.vaults[version].probe,
        probeArtifact.abi,
        getProvider(),
      );
      assert.equal(await probe.getFunction("started").staticCall(), false);
    }
  });

  it("rejects substituted probe addresses and stale workspace identities", async () => {
    const manifestPath = `${path}.live.json`;
    const raw = await readFile(manifestPath, "utf8");
    const manifest = JSON.parse(raw) as Awaited<
      ReturnType<typeof validateLiveDemo>
    >;
    manifest.vaults.baseline.probe = manifest.vaults.secure.probe;
    await writeFile(manifestPath, JSON.stringify(manifest));
    await assert.rejects(
      () => validateLiveDemo(path),
      /authorized regression fixture/,
    );
    manifest.deploymentId = "stale";
    await writeFile(manifestPath, JSON.stringify(manifest));
    await assert.rejects(() => validateLiveDemo(path), /Workspace changed/);
  });

  it("resets by publishing fresh vaults and switches the chain reader to their actual history", async () => {
    const read = createChainHistoryReader(() => loadDeploymentMetadata(path));
    const first = await read();
    const next = await prepareLiveDemo(path);
    const second = await read();
    assert.equal(second.deploymentId, next.deploymentId);
    assert.notEqual(second.deploymentId, first.deploymentId);
    assert.ok(second.entries.length > 0);
    assert.ok(
      second.entries.every(
        (entry) => !first.entries.some((old) => old.hash === entry.hash),
      ),
    );
    await validateLiveDemo(path);
  });
});
