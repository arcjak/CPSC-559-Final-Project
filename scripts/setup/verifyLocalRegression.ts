import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  });
}
async function main() {
  const server = spawn(
    process.execPath,
    [
      join(dirname(require.resolve("vite/package.json")), "bin/vite.js"),
      "preview",
      "--config",
      "frontend/vite.config.mts",
      "--port",
      "4187",
    ],
    { stdio: "ignore" },
  );
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  let regression: ChildProcess | undefined;
  try {
    for (let attempt = 0; ; attempt++) {
      assert.ok(
        attempt < 60 && server.exitCode === null,
        "Preview unavailable on 4187",
      );
      try {
        if ((await fetch("http://127.0.0.1:4187")).ok) break;
      } catch {
        /* Wait for owned preview. */
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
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
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (/eth_send(Transaction|RawTransaction)/.test(request.postData() ?? ""))
        writes++;
      if (url.hostname !== "127.0.0.1" || url.port !== "4187")
        return route.abort();
      return route.continue();
    });
    await page.goto("http://127.0.0.1:4187");
    const demo = page.getByRole("region", {
      name: "Reentrancy Vulnerability — Reproduction and Mitigation",
      exact: true,
    });
    const workflow = demo.locator('[aria-label="Local regression workflow"]');
    await workflow.getByText(/Previously recorded evidence/).waitFor();
    const old = JSON.parse(
      await readFile("frontend/public/security-report.json", "utf8"),
    ) as { runId: string };
    regression = spawn(
      process.execPath,
      ["-r", "ts-node/register", "scripts/setup/run-isolated-regression.ts"],
      { stdio: "pipe" },
    );
    let log = "";
    regression.stdout?.on("data", (chunk: Buffer) => {
      log += chunk.toString();
    });
    regression.stderr?.on("data", (chunk: Buffer) => {
      log += chunk.toString();
    });
    const code = await new Promise<number | null>((resolve, reject) => {
      regression!.once("error", reject);
      regression!.once("exit", resolve);
    });
    assert.equal(code, 0, log);
    const current = JSON.parse(
      await readFile("frontend/public/security-report.json", "utf8"),
    ) as { runId: string };
    assert.notEqual(current.runId, old.runId);
    await demo
      .getByRole("button", { name: "Refresh Experiment Results", exact: true })
      .click();
    await workflow.getByText(/Fresh execution/).waitFor();
    await workflow.getByText(/Loaded a different run/).waitFor();
    await demo.getByText(new RegExp(current.runId)).waitFor();
    await demo
      .getByRole("button", {
        name: "Show Reentrancy Experiment Results",
        exact: true,
      })
      .click();
    await demo.getByText("VULNERABILITY REPRODUCED", { exact: true }).waitFor();
    await demo.getByText("VULNERABILITY MITIGATED", { exact: true }).waitFor();
    await demo
      .getByText("View recorded observations in execution order", {
        exact: true,
      })
      .click();
    await demo
      .getByText(/First callback: vault backing/)
      .first()
      .waitFor();
    await demo
      .getByRole("button", { name: "Show Victim Recovery", exact: true })
      .click();
    await demo.getByText("0% recovered", { exact: true }).waitFor();
    await demo
      .getByRole("button", { name: "View Initial Conditions", exact: true })
      .click();
    assert.equal(await demo.locator(".demo-recovery").count(), 0);
    await demo
      .getByRole("button", { name: "Refresh Experiment Results", exact: true })
      .click();
    await workflow.getByText(/No new run found/).waitFor();
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: real new regression published while browser open; refreshed run ID and freshness; outcome/recovery/initial controls; chronology; unchanged-run notice; mobile layout; zero browser transactions or page errors.",
    );
  } finally {
    if (regression) await stop(regression);
    await browser?.close();
    await stop(server);
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
