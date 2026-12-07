import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { chromium, type Browser } from "playwright";
import { parseSecurityReport } from "../../src/features/security/security.report";

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  });
}
async function main(): Promise<void> {
  const actual = parseSecurityReport(
    JSON.parse(
      await readFile("frontend/public/security-report.json", "utf8"),
    ) as unknown,
  );
  assert.ok(actual.results.some((result) => result.id === "RE-BASE"));
  assert.ok(actual.results.some((result) => result.id === "RE-SECURE"));
  const vite = join(
    dirname(require.resolve("vite/package.json")),
    "bin/vite.js",
  );
  const server = spawn(
    process.execPath,
    [vite, "preview", "--config", "frontend/vite.config.mts", "--port", "4185"],
    { stdio: "ignore" },
  );
  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({
      executablePath:
        process.env.CHROME_BIN ??
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
    });
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (server.exitCode !== null)
        throw new Error(
          "Experiment preview failed to start; port 4185 must be free.",
        );
      try {
        if (
          (
            await fetch("http://127.0.0.1:4185", {
              signal: AbortSignal.timeout(1000),
            })
          ).ok
        ) {
          ready = true;
          break;
        }
      } catch {
        /* Wait for our preview server. */
      }
      await wait(200);
    }
    assert.ok(ready, "Preview did not become ready");
    const context = await browser.newContext({
      viewport: { width: 1500, height: 1100 },
    });
    let writes = 0;
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (!["127.0.0.1", "localhost"].includes(url.hostname))
        return route.abort();
      if (url.port === "8545") {
        if (
          /eth_send(Transaction|RawTransaction)/.test(request.postData() ?? "")
        )
          writes++;
        return route.abort(); // Historical visualization must work with no Ganache connection.
      }
      return route.continue();
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let payload: unknown = actual;
    let missingReport = false;
    await page.route("**/security-report.json", (route) =>
      missingReport
        ? route.fulfill({ status: 404, body: "" })
        : route.fulfill({ status: 200, json: payload }),
    );
    await page.goto("http://127.0.0.1:4185");
    const section = page.getByRole("region", {
      name: "The reentrancy experiment",
      exact: true,
    });
    const baseline = section.getByRole("article", {
      name: "Baseline vault experiment",
    });
    const secure = section.getByRole("article", {
      name: "Secure vault experiment",
    });
    await baseline
      .getByText("Security failure reproduced", { exact: true })
      .waitFor();
    await secure
      .getByText("Mitigation verified in this regression", { exact: true })
      .waitFor();
    assert.equal(await baseline.getAttribute("data-outcome"), "failure");
    assert.equal(await secure.getAttribute("data-outcome"), "mitigated");
    await section.getByText(/First captured recipient callback/).waitFor();
    await section
      .getByRole("button", { name: "Show recorded outcomes" })
      .click();
    await section.getByText(/Recorded outcomes — baseline/).waitFor();
    await baseline.getByText(/Insolvent for the recorded depositor/).waitFor();
    await secure
      .getByText(/NOT_VERIFIED — final depositor liability/)
      .waitFor();
    await baseline.locator(".experiment-details > summary").click();
    assert.equal(
      await baseline.getByTestId("experiment-baseline-funding").textContent(),
      "Not recorded",
    );
    assert.equal(
      await baseline.getByTestId("experiment-baseline-backing").textContent(),
      "0.0 ETH",
    );
    await baseline.locator(".experiment-details > summary").click();
    await mkdir("reports", { recursive: true });
    await section.screenshot({ path: "reports/reentrancy-experiment.png" });
    await section.getByRole("button", { name: "Reset visualization" }).click();
    await section.getByText(/First captured recipient callback/).waitFor();
    await page.setViewportSize({ width: 390, height: 900 });
    await section.scrollIntoViewIfNeeded();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.screenshot({ path: "reports/reentrancy-experiment-mobile.png" });
    await page.setViewportSize({ width: 1500, height: 1100 });
    console.log(
      `PASS: actual report ${actual.runId}, callback/outcome/reset, baseline red/secure green, honest missing funding/solvency, mobile rendering.`,
    );

    // Browser-only mutation fixtures; no generated report file is changed.
    const partial = structuredClone(actual);
    const partialBaseline = partial.results.find(
      (entry) => entry.id === "RE-BASE",
    );
    assert.ok(partialBaseline);
    delete partialBaseline.evidence.victimCreditWei;
    payload = partial;
    await section
      .getByRole("button", { name: "Reload experiment evidence" })
      .click();
    await baseline.getByText(/Incomplete evidence: victimCreditWei/).waitFor();
    assert.equal(await baseline.getAttribute("data-outcome"), "unverified");
    const missing = structuredClone(actual);
    missing.results = missing.results.filter(
      (entry) => entry.id !== "RE-SECURE",
    );
    missing.totals.PASS--;
    payload = missing;
    await section
      .getByRole("button", { name: "Reload experiment evidence" })
      .click();
    await secure.getByText(/RE-SECURE result unavailable/).waitFor();
    const failed = structuredClone(actual);
    const failedSecure = failed.results.find(
      (entry) => entry.id === "RE-SECURE",
    );
    assert.ok(failedSecure);
    failedSecure.status = "FAIL";
    failed.executionStatus = "FAIL";
    failed.totals.PASS--;
    failed.totals.FAIL++;
    payload = failed;
    await section
      .getByRole("button", { name: "Reload experiment evidence" })
      .click();
    await secure.getByText(/This result did not pass/).waitFor();
    assert.equal(await secure.getAttribute("data-outcome"), "unverified");
    missingReport = true;
    await section
      .getByRole("button", { name: "Reload experiment evidence" })
      .click();
    await section.getByText(/Experiment unavailable/).waitFor();
    assert.equal(await section.locator(".experiment-vault").count(), 0);
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: partial evidence, missing scenario, failing result, missing report; zero transaction submissions and no uncaught page errors.",
    );
  } finally {
    await browser?.close();
    await stop(server);
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
