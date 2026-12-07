import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { startGanache } from "./ganache-server";
import { LOCAL_RPC_URL } from "../../src/blockchain/local-network";
import {
  buildSecurityReport,
  readStaticAnalysis,
  reportPath,
  writeSecurityReport,
} from "../../src/features/security/security.service";
import type {
  SecurityNetwork,
  SecurityReport,
} from "../../src/features/security/security.types";

function hardhat(
  args: string[],
  environment: NodeJS.ProcessEnv,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [require.resolve("hardhat/internal/cli/cli"), ...args],
      { stdio: "inherit", env: environment },
    );
    const interrupt = (): void => {
      child.kill("SIGTERM");
    };
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
    child.once("error", reject);
    child.once("close", (code, signal) => {
      process.removeListener("SIGINT", interrupt);
      process.removeListener("SIGTERM", interrupt);
      if (code === 0) resolve();
      else reject(new Error(`Hardhat ${args[0]} failed (${signal ?? code}).`));
    });
  });
}

export async function runTests(): Promise<void> {
  const runId = randomUUID();
  const startedAt = new Date().toISOString();
  const network: SecurityNetwork = {
    rpcUrl: LOCAL_RPC_URL,
    chainId: null,
    networkId: null,
    clientVersion: null,
    status: "NOT_VERIFIED",
  };
  let report = buildSecurityReport({
    runId,
    startedAt,
    network,
    outcomes: [],
    observations: new Map(),
    failuresIncludingHooks: 0,
    staticAnalysis: readStaticAnalysis(),
  });
  // Replace an old PASS before compiling/binding, so failed initialization cannot reuse it.
  writeSecurityReport(report);
  let server: Awaited<ReturnType<typeof startGanache>> | undefined;
  try {
    await hardhat(["compile"], process.env);
    server = await startGanache();
    const chainId = await server.provider.request({
      method: "eth_chainId",
      params: [],
    });
    const networkId = await server.provider.request({
      method: "net_version",
      params: [],
    });
    const client = await server.provider.request({
      method: "web3_clientVersion",
      params: [],
    });
    if (
      chainId !== "0x539" ||
      networkId !== "5777" ||
      typeof client !== "string" ||
      !client.toLowerCase().includes("ganache")
    )
      throw new Error("Unexpected local test network.");
    Object.assign(network, {
      chainId: 1337,
      networkId: 5777,
      clientVersion: client,
      status: "PASS",
    });
    const environment = {
      ...process.env,
      SECURITY_RUN_ID: runId,
      SECURITY_STARTED_AT: startedAt,
      SECURITY_NETWORK: JSON.stringify(network),
    };
    await hardhat(
      ["test", "--network", "ganache", "--no-compile"],
      environment,
    );
    const completed = JSON.parse(
      readFileSync(reportPath, "utf8"),
    ) as SecurityReport;
    if (completed.runId !== runId || completed.executionStatus !== "PASS")
      throw new Error(
        "Security report is incomplete or contains failures; inspect reports/latest-security.json.",
      );
  } catch (error: unknown) {
    const saved = JSON.parse(
      readFileSync(reportPath, "utf8"),
    ) as SecurityReport;
    if (saved.runId === runId) report = saved;
    report.executionStatus = "FAIL";
    report.runnerError = error instanceof Error ? error.message : String(error);
    report.generatedAt = new Date().toISOString();
    writeSecurityReport(report);
    throw error;
  } finally {
    await server?.close();
  }
}

if (require.main === module) {
  void runTests().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
