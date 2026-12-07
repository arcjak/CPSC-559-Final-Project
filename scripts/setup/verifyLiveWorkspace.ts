import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chromium, type Locator } from "playwright";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function text(locator: Locator, expected: string) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if ((await locator.textContent()) === expected) return;
    await delay(100);
  }
  assert.equal(await locator.textContent(), expected);
}
async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  });
}
async function main() {
  // Owned verification chain only; the shipped browser still requests port 8545.
  process.env.LOCAL_SECURITY_REGRESSION = "isolated";
  const { startGanache } = await import("./ganache-server");
  const { prepareLiveDemo } = await import("./live-demo");
  const { closeProvider, getProvider } =
    await import("../../src/blockchain/provider");
  const { createVaultService } =
    await import("../../src/features/vault/vault.service");
  const { parseEther } = await import("ethers");
  const directory = await mkdtemp(join(tmpdir(), "live-dashboard-"));
  const path = join(directory, "local.json");
  let chain: Awaited<ReturnType<typeof startGanache>> | undefined;
  let preview: ChildProcess | undefined;
  let terminal: ChildProcess | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    chain = await startGanache();
    let metadata = await prepareLiveDemo(path);
    preview = spawn(
      process.execPath,
      [
        join(dirname(require.resolve("vite/package.json")), "bin/vite.js"),
        "preview",
        "--config",
        "frontend/vite.config.mts",
        "--port",
        "4189",
      ],
      { stdio: "ignore" },
    );
    for (let attempt = 0; ; attempt++) {
      assert.ok(
        attempt < 60 && preview.exitCode === null,
        "Preview unavailable on 4189.",
      );
      try {
        if ((await fetch("http://127.0.0.1:4189")).ok) break;
      } catch {
        /* Wait for owned preview. */
      }
      await delay(200);
    }
    browser = await chromium.launch({
      executablePath:
        process.env.CHROME_BIN ??
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    const errors: string[] = [];
    let reportReads = 0;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (url.pathname === "/security-report.json") {
        reportReads++;
        return route.abort();
      }
      if (url.pathname === "/deployment.json")
        return route.fulfill({
          contentType: "application/json",
          body: await readFile(path, "utf8"),
        });
      if (url.port === "8545") {
        url.port = "8546";
        return route.fulfill({
          response: await route.fetch({ url: url.toString() }),
        });
      }
      if (url.port !== "4189") return route.abort();
      return route.continue();
    });
    await page.goto("http://127.0.0.1:4189");
    await text(page.getByTestId("baseline-total"), "5.0 ETH");
    await text(page.getByTestId("secure-total"), "5.0 ETH");
    await text(page.getByTestId("secure-credit"), "5.0 ETH");
    const walletBefore = await page.getByTestId("wallet-balance").textContent();
    const secure = page.getByRole("region", {
      name: "Secure vault",
      exact: true,
    });
    const baseline = page.getByRole("region", {
      name: "Baseline vault",
      exact: true,
    });
    const history = page.getByRole("region", {
      name: "Transaction history",
      exact: true,
    });
    const submit = async (
      vault: Locator,
      operation: string,
      amount: string,
    ) => {
      await vault
        .getByRole("form", { name: `${operation} ETH` })
        .getByRole("textbox")
        .fill(amount);
      await vault.getByRole("button", { name: operation, exact: true }).click();
    };
    await submit(secure, "Deposit", "0.25");
    await text(page.getByTestId("secure-credit"), "5.25 ETH");
    await submit(secure, "Withdraw", "0.25");
    await text(page.getByTestId("secure-credit"), "5.0 ETH");
    for (
      let attempt = 0;
      attempt < 60 &&
      (await page.getByTestId("wallet-balance").textContent()) === walletBefore;
      attempt++
    )
      await delay(100);
    assert.notEqual(
      await page.getByTestId("wallet-balance").textContent(),
      walletBefore,
    );
    const accounts = await getProvider().listAccounts();
    const second = accounts[2];
    assert.ok(second);
    await page.locator("#account").selectOption(second.address);
    await text(page.getByTestId("baseline-credit"), "0.0 ETH");
    const service = await createVaultService(path);
    await service.deposit({
      version: "baseline",
      account: second.address,
      amountWei: parseEther("0.1"),
    });
    await text(page.getByTestId("baseline-credit"), "0.1 ETH");
    await service.withdraw({
      version: "baseline",
      account: second.address,
      amountWei: parseEther("0.1"),
    });
    await text(page.getByTestId("baseline-credit"), "0.0 ETH");
    assert.ok(accounts[1]);
    await page.locator("#account").selectOption(accounts[1].address);
    await text(page.getByTestId("baseline-credit"), "5.0 ETH");
    console.log(
      "PASS: actual dashboard deposits/withdrawals, wallet balances, account switching, and automatic updates from terminal transactions.",
    );

    // Separate Node process invokes the same runner used by demo:run.
    terminal = spawn(
      process.execPath,
      [
        "-r",
        "ts-node/register",
        "-e",
        "require('./scripts/setup/live-demo').runLiveDemo(process.argv[1]).catch(e=>{console.error(e);process.exitCode=1}).finally(require('./src/blockchain/provider').closeProvider)",
        path,
      ],
      { stdio: "pipe", env: process.env },
    );
    let output = "";
    terminal.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    terminal.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      terminal!.once("error", reject);
      terminal!.once("exit", resolve);
    });
    assert.equal(exitCode, 0, output);
    await text(page.getByTestId("baseline-total"), "0.0 ETH");
    await text(page.getByTestId("baseline-credit"), "5.0 ETH");
    await text(page.getByTestId("secure-total"), "5.0 ETH");
    await text(page.getByTestId("secure-credit"), "5.0 ETH");
    await baseline.getByTestId("baseline-shortfall").waitFor();
    for (const match of output.matchAll(
      /(?:baseline|secure): (0x[\da-f]{64})/g,
    ))
      await history.locator(`[data-transaction-hash="${match[1]}"]`).waitFor();
    await submit(baseline, "Withdraw", "5");
    await history.getByText("reverted", { exact: true }).waitFor();
    await text(page.getByTestId("baseline-credit"), "5.0 ETH");
    const reverted = history
      .locator("li[data-transaction-hash]")
      .filter({ has: page.getByText("reverted", { exact: true }) });
    assert.equal(await reverted.count(), 1);
    const revertedHash = await reverted.getAttribute("data-transaction-hash");
    assert.ok(revertedHash);
    assert.equal(
      (await getProvider().getTransactionReceipt(revertedHash))?.status,
      0,
    );
    await submit(secure, "Withdraw", "5");
    await text(page.getByTestId("secure-credit"), "0.0 ETH");
    await text(page.getByTestId("secure-total"), "0.0 ETH");
    const securePayout = history
      .locator("li[data-transaction-hash]")
      .filter({
        has: page.getByText("Withdrawal · secure vault", { exact: true }),
      })
      .filter({ has: page.getByText("5.0 ETH requested", { exact: true }) });
    await securePayout.waitFor();
    const securePayoutHash = await securePayout.getAttribute(
      "data-transaction-hash",
    );
    assert.ok(securePayoutHash);
    assert.equal(
      (await getProvider().getTransactionReceipt(securePayoutHash))?.status,
      1,
    );
    await securePayout
      .getByText("Vault transfer events (1)", { exact: true })
      .click();
    await securePayout.getByText(/Withdrawn to/).waitFor();
    await history
      .getByText(/Transferred to recipient:/)
      .first()
      .waitFor();
    assert.equal(reportReads, 0);
    assert.equal(
      await page.getByRole("button", { name: /Experiment/ }).count(),
      0,
    );
    console.log(
      "PASS: separate-terminal callback execution on the displayed vaults, real baseline revert/hash, secure victim recovery, live receipt history, zero recorded-report reads.",
    );
    await page.screenshot({
      path: "reports/live-workspace.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.screenshot({
      path: "reports/live-workspace-mobile.png",
      fullPage: true,
    });
    metadata = await prepareLiveDemo(path);
    await text(page.getByTestId("baseline-total"), "5.0 ETH");
    await text(page.getByTestId("secure-credit"), "5.0 ETH");
    await baseline.getByText("Contract details", { exact: true }).click();
    await baseline
      .getByText(metadata.contracts.BaselineVault.address, { exact: true })
      .waitFor();
    for (
      let attempt = 0;
      attempt < 100 &&
      (await history
        .locator(`[data-transaction-hash="${revertedHash}"]`)
        .count());
      attempt++
    )
      await delay(100);
    assert.equal(
      await history
        .locator(`[data-transaction-hash="${revertedHash}"]`)
        .count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: mobile layout; reset switches live addresses, restores 5 ETH backing/credit and switches history without reloading; zero page errors.",
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });
  } finally {
    if (terminal) await stop(terminal);
    await browser?.close();
    if (preview) await stop(preview);
    closeProvider();
    await chain?.close();
    await rm(directory, { recursive: true, force: true });
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
