import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { chromium, type Locator } from "playwright";
import { startGanache } from "./ganache-server";
import { resetClassroom } from "./reset";
import { getDevelopmentAccounts } from "../../src/blockchain/network";
import { closeProvider } from "../../src/blockchain/provider";
import { createVaultService } from "../../src/features/vault/vault.service";
import { ethToWei } from "../../src/utils/currency";
import { parseSecurityReport } from "../../src/features/security/security.report";

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
async function waitForServer(url: string): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch {
      /* Wait for the owned Vite process. */
    }
    await delay(250);
  }
  throw new Error(`Dashboard server did not start at ${url}`);
}
async function text(locator: Locator, expected: string): Promise<void> {
  for (let attempt = 0; attempt < 160; attempt++) {
    if ((await locator.textContent()) === expected) return;
    await delay(100);
  }
  assert.equal(await locator.textContent(), expected);
}
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  });
}
async function main(): Promise<void> {
  let server: Awaited<ReturnType<typeof startGanache>> | undefined;
  const children: ChildProcess[] = [];
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_BIN ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  console.log(`Browser runtime: Chrome ${browser.version()}`);
  try {
    server = await startGanache();
    await resetClassroom();
    const executable = join(
      dirname(require.resolve("vite/package.json")),
      "bin/vite.js",
    );
    await new Promise<void>((resolve, reject) => {
      const build = spawn(
        process.execPath,
        [executable, "build", "--config", "frontend/vite.config.mts"],
        { stdio: "inherit" },
      );
      build.once("error", reject);
      build.once("exit", (code) =>
        code === 0
          ? resolve()
          : reject(new Error(`Dashboard build failed (${code}).`)),
      );
    });
    for (const args of [[], ["preview"]]) {
      children.push(
        spawn(
          process.execPath,
          [executable, ...args, "--config", "frontend/vite.config.mts"],
          { stdio: "ignore" },
        ),
      );
    }
    await Promise.all([
      waitForServer("http://127.0.0.1:5173"),
      waitForServer("http://127.0.0.1:4173"),
    ]);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (!["127.0.0.1", "localhost"].includes(url.hostname))
        return route.abort();
      if (
        url.port === "8545" &&
        request.postData()?.includes('"eth_sendTransaction"')
      )
        await delay(800);
      return route.continue();
    });
    const development = await context.newPage();
    await development.goto("http://127.0.0.1:5173");
    await text(development.getByTestId("secure-total"), "8.0 ETH");
    await development.close();
    console.log(
      "PASS: Vite development server renders the connected dashboard.",
    );

    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto("http://127.0.0.1:4173");
    await text(page.getByTestId("baseline-total"), "8.0 ETH");
    await text(page.getByTestId("secure-total"), "8.0 ETH");
    await text(page.getByTestId("secure-credit"), "5.0 ETH");
    const secure = page.getByRole("region", {
      name: "Secure vault",
      exact: true,
    });
    const baseline = page.getByRole("region", {
      name: "Baseline vault",
      exact: true,
    });
    const history = page.getByRole("region", { name: "Transaction history" });
    await secure
      .getByRole("form", { name: "Deposit ETH" })
      .getByRole("textbox")
      .fill("1");
    await secure.getByRole("button", { name: "Deposit", exact: true }).click();
    assert.equal(await page.locator("#account").isDisabled(), true);
    assert.equal(
      await baseline
        .getByRole("button", { name: "Withdraw", exact: true })
        .isDisabled(),
      true,
    );
    await text(page.getByTestId("secure-total"), "9.0 ETH");
    await text(page.getByTestId("secure-credit"), "6.0 ETH");
    await secure
      .getByRole("form", { name: "Withdraw ETH" })
      .getByRole("textbox")
      .fill("0.5");
    await secure.getByRole("button", { name: "Withdraw", exact: true }).click();
    await text(page.getByTestId("secure-total"), "8.5 ETH");
    await text(page.getByTestId("secure-credit"), "5.5 ETH");
    await baseline
      .getByRole("form", { name: "Deposit ETH" })
      .getByRole("textbox")
      .fill("0.25");
    await baseline
      .getByRole("button", { name: "Deposit", exact: true })
      .click();
    await text(page.getByTestId("baseline-credit"), "5.25 ETH");
    await baseline
      .getByRole("form", { name: "Withdraw ETH" })
      .getByRole("textbox")
      .fill("0.25");
    await baseline
      .getByRole("button", { name: "Withdraw", exact: true })
      .click();
    await text(page.getByTestId("baseline-total"), "8.0 ETH");
    await secure
      .getByRole("form", { name: "Withdraw ETH" })
      .getByRole("textbox")
      .fill("20");
    await secure.getByRole("button", { name: "Withdraw", exact: true }).click();
    await history.getByText("Insufficient balance", { exact: true }).waitFor();
    assert.equal(await history.getByText("failed", { exact: true }).count(), 1);
    assert.equal(
      await history.getByText("confirmed", { exact: true }).count(),
      4,
    );
    assert.equal(await history.locator(".hash").count(), 4);
    const accounts = await getDevelopmentAccounts();
    assert.ok(accounts[2]);
    await page.locator("#account").selectOption(accounts[2]);
    await text(page.getByTestId("secure-credit"), "3.0 ETH");
    await text(page.getByTestId("baseline-credit"), "3.0 ETH");
    const service = await createVaultService();
    assert.equal(
      (await service.getState("secure")).totalBalanceWei,
      ethToWei("8.5"),
    );
    assert.equal(
      (await service.getState("baseline")).totalBalanceWei,
      ethToWei("8"),
    );
    const report = parseSecurityReport(
      JSON.parse(
        await readFile("frontend/public/security-report.json", "utf8"),
      ) as unknown,
    );
    await page
      .getByText(`${report.suiteTotals.passed}/${report.suiteTotals.tests}`, {
        exact: true,
      })
      .waitFor();
    await page
      .getByText("Historical test executions", { exact: true })
      .waitFor();
    await page
      .getByLabel("Filter security results")
      .selectOption("NOT_VERIFIED");
    assert.equal(
      await page.locator(".scenario-list > details").count(),
      report.totals.NOT_VERIFIED,
    );
    await page.getByLabel("Filter security results").selectOption("ALL");
    const observedScenario = report.results[0];
    assert.ok(observedScenario);
    await page
      .locator(".scenario-list > details")
      .first()
      .locator("summary")
      .click();
    await page
      .getByText(observedScenario.expectedBehavior, { exact: true })
      .waitFor();
    await page
      .getByText(observedScenario.observedBehavior, { exact: true })
      .waitFor();
    await page
      .locator(".scenario-list > details")
      .first()
      .locator("summary")
      .click();
    await mkdir("reports", { recursive: true });
    await page.screenshot({
      path: "reports/dashboard-desktop.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await delay(100);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    await page.screenshot({
      path: "reports/dashboard-mobile.png",
      fullPage: false,
    });
    await baseline
      .getByRole("form", { name: "Deposit ETH" })
      .getByRole("textbox")
      .fill("0.1");
    await baseline
      .getByRole("button", { name: "Deposit", exact: true })
      .click();
    await text(page.getByTestId("baseline-credit"), "3.1 ETH");
    await baseline.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "reports/dashboard-mobile-vault.png",
      fullPage: false,
    });
    await baseline
      .getByRole("form", { name: "Withdraw ETH" })
      .getByRole("textbox")
      .fill("0.1");
    await baseline
      .getByRole("button", { name: "Withdraw", exact: true })
      .click();
    await text(page.getByTestId("baseline-credit"), "3.0 ETH");
    await page.setViewportSize({ width: 1440, height: 1000 });
    console.log(
      "PASS: Production UI balances, real deposits/withdrawals, pending locks, account switching, failed transaction, history, historical report, and mobile layout.",
    );
    await page.route("**/security-report.json", (route) =>
      route.fulfill({
        status: 200,
        json: { ...report, totals: { ...report.totals, PASS: -1 } },
      }),
    );
    await page.getByRole("button", { name: "Reload results" }).click();
    await page.getByText(/Security report is malformed/).waitFor();
    await page.route("**/security-report.json", (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    await page.getByRole("button", { name: "Reload results" }).click();
    await page.getByText(/No recorded report available/).waitFor();
    await page.route("**/deployment.json", (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    await secure.getByRole("button", { name: "Refresh", exact: true }).click();
    await secure.getByText(/Deployment unavailable/).waitFor();
    await text(page.getByTestId("secure-total"), "—");
    await server.close();
    server = undefined;
    await page.getByRole("button", { name: "Reconnect" }).click();
    await page.getByText("disconnected", { exact: true }).waitFor();
    assert.equal(
      await baseline
        .getByRole("button", { name: "Deposit", exact: true })
        .isDisabled(),
      true,
    );
    assert.deepEqual(pageErrors, []);
    console.log(
      "PASS: Missing report, missing metadata, and disconnected Ganache states; no uncaught page errors.",
    );
  } finally {
    await browser.close();
    for (const child of children) await stop(child);
    closeProvider();
    await server?.close();
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
