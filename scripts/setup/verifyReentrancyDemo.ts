import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { parseSecurityReport } from "../../src/features/security/security.report";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function main() {
  const actual = parseSecurityReport(
    JSON.parse(
      await readFile("frontend/public/security-report.json", "utf8"),
    ) as unknown,
  );
  const server = spawn(
    process.execPath,
    [
      join(dirname(require.resolve("vite/package.json")), "bin/vite.js"),
      "preview",
      "--config",
      "frontend/vite.config.mts",
      "--port",
      "4186",
    ],
    { stdio: "ignore" },
  );
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    for (let attempt = 0; ; attempt++) {
      assert.ok(
        attempt < 60 && server.exitCode === null,
        "Preview unavailable on port 4186",
      );
      try {
        if ((await fetch("http://127.0.0.1:4186")).ok) break;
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
      viewport: { width: 1500, height: 1100 },
    });
    let writes = 0;
    let payload: unknown = actual;
    let missing = false;
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (!["127.0.0.1", "localhost"].includes(url.hostname))
        return route.abort();
      if (/eth_send(Transaction|RawTransaction)/.test(request.postData() ?? ""))
        writes++;
      if (url.port === "8545") return route.abort();
      if (url.pathname === "/security-report.json")
        return missing
          ? route.fulfill({ status: 404, body: "" })
          : route.fulfill({ status: 200, json: payload });
      return route.continue();
    });
    await page.goto("http://127.0.0.1:4186");
    const demo = page.getByRole("region", {
      name: "Reentrancy Vulnerability — Reproduction and Mitigation",
      exact: true,
    });
    const baseline = demo.getByRole("article", {
      name: "Baseline Vault — Vulnerable",
      exact: true,
    });
    const secure = demo.getByRole("article", {
      name: "Secure Vault — Protected",
      exact: true,
    });
    const show = demo.getByRole("button", {
      name: "Show Reentrancy Experiment Results",
      exact: true,
    });
    await demo.getByText(/Initial conditions — both fixtures/).waitFor();
    assert.equal(await show.isDisabled(), false);
    assert.equal(
      await baseline
        .locator(".experiment-metrics dd")
        .allTextContents()
        .then((values) => values.every((value) => value === "Not recorded")),
      true,
    );
    assert.equal(
      await baseline.getAttribute("class"),
      "experiment-vault unverified",
    );
    await show.click();
    await baseline
      .getByText("VULNERABILITY REPRODUCED", { exact: true })
      .waitFor();
    await secure
      .getByText("VULNERABILITY MITIGATED", { exact: true })
      .waitFor();
    assert.equal(await demo.locator(".demo-recovery").count(), 0);
    await demo
      .getByRole("button", { name: "Show Victim Recovery", exact: true })
      .click();
    await demo.getByText("0% recovered", { exact: true }).waitFor();
    await demo
      .getByText("Recovery percentage: Unavailable", { exact: true })
      .waitFor();
    assert.ok(
      (await demo.locator(".demo-recovery").textContent())?.includes("5.0 ETH"),
    );
    await secure.getByText(/Final vault balance/).waitFor();
    await demo.locator(".demo-source > summary").last().click();
    await demo
      .getByText(
        actual.results.find((result) => result.id === "RE-DEPOSIT")!
          .observedBehavior,
        { exact: true },
      )
      .waitFor();
    const sections = await page
      .locator("main > section")
      .evaluateAll((nodes) =>
        nodes.map(
          (node) =>
            node.getAttribute("aria-label") ??
            node.querySelector("h2")?.textContent,
        ),
      );
    assert.ok(
      sections.indexOf(
        "Reentrancy Vulnerability — Reproduction and Mitigation",
      ) < sections.indexOf("The reentrancy experiment"),
    );
    assert.equal(
      await page
        .getByRole("region", { name: "The reentrancy experiment", exact: true })
        .count(),
      1,
    );
    await demo.screenshot({ path: "reports/reentrancy-financial-demo.png" });
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await demo.screenshot({
      path: "reports/reentrancy-financial-demo-mobile.png",
    });
    await demo
      .getByRole("button", { name: "Reset Experiment", exact: true })
      .click();
    await demo.getByText(/Initial conditions — both fixtures/).waitFor();
    assert.equal(await demo.locator(".demo-recovery").count(), 0);
    assert.equal(await show.isDisabled(), false);
    console.log(
      "PASS: actual report, initial/results/recovery/reset, recovery provenance, mobile layout, existing callback section retained.",
    );

    // Reload through the existing shared report control; mutations stay in browser memory.
    const reload = page.getByRole("button", {
      name: "Reload experiment evidence",
      exact: true,
    });
    const partial = structuredClone(actual);
    delete partial.results.find((result) => result.id === "RE-BASE")!.evidence
      .victimCreditWei;
    payload = partial;
    await reload.click();
    await demo.getByText(/Initial conditions — both fixtures/).waitFor();
    await show.click();
    await baseline.getByText("Outcome unverified", { exact: true }).waitFor();
    payload = {
      ...actual,
      results: actual.results.filter((result) => result.id !== "RE-SECURE"),
      totals: { ...actual.totals, PASS: actual.totals.PASS - 1 },
    };
    await reload.click();
    await secure
      .getByText("Regression result unavailable.", { exact: true })
      .waitFor();
    const failed = structuredClone(actual);
    failed.results.find((result) => result.id === "RE-SECURE")!.status = "FAIL";
    failed.totals.PASS--;
    failed.totals.FAIL++;
    failed.executionStatus = "FAIL";
    payload = failed;
    await reload.click();
    await demo.getByText(/This report is not a clean/).waitFor();
    await show.click();
    await secure.getByText("Outcome unverified", { exact: true }).waitFor();
    missing = true;
    await reload.click();
    await demo.getByText(/Experiment unavailable/).waitFor();
    assert.equal(await demo.getByRole("article").count(), 0);
    assert.equal(await show.isDisabled(), true);
    missing = false;
    payload = { schemaVersion: 99 };
    await reload.click();
    await demo.getByText(/Security report is malformed/).waitFor();
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: partial/missing/failed scenarios, missing/malformed report, reset on reload; zero transactions or page errors.",
    );
  } finally {
    await browser?.close();
    if (server.exitCode === null)
      await new Promise<void>((resolve) => {
        server.once("exit", () => resolve());
        server.kill("SIGTERM");
      });
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
