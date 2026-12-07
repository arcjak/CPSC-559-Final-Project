import Mocha from "mocha";
import {
  buildSecurityReport,
  readStaticAnalysis,
  securityObservations,
  writeSecurityReport,
} from "../../src/features/security/security.service";
import type {
  SecurityNetwork,
  TestOutcome,
} from "../../src/features/security/security.types";
import { LOCAL_RPC_URL } from "../../src/blockchain/local-network";

class SecurityReporter extends Mocha.reporters.Spec {
  constructor(runner: Mocha.Runner) {
    super(runner);
    const outcomes: TestOutcome[] = [];
    function record(
      test: Mocha.Runnable,
      status: TestOutcome["status"],
      error: Error | null = null,
    ): void {
      outcomes.push({
        title: `${test instanceof Mocha.Hook ? "HOOK: " : ""}${test.fullTitle()}`,
        file: test.file ?? null,
        status,
        error: error?.stack ?? error?.message ?? null,
        executedAt: new Date().toISOString(),
      });
    }
    runner.on("pass", (test) => record(test, "PASS"));
    runner.on("fail", (test, error) => record(test, "FAIL", error));
    runner.on("pending", (test) => record(test, "NOT_VERIFIED"));
    runner.once("end", () => {
      let network: SecurityNetwork = {
        rpcUrl: LOCAL_RPC_URL,
        chainId: null,
        networkId: null,
        clientVersion: null,
        status: "NOT_VERIFIED",
      };
      if (process.env.SECURITY_NETWORK) {
        const value: unknown = JSON.parse(process.env.SECURITY_NETWORK);
        if (
          typeof value === "object" &&
          value !== null &&
          "chainId" in value &&
          value.chainId === 1337 &&
          "networkId" in value &&
          value.networkId === 5777 &&
          "clientVersion" in value &&
          typeof value.clientVersion === "string" &&
          value.clientVersion.toLowerCase().includes("ganache")
        ) {
          network = {
            rpcUrl: LOCAL_RPC_URL,
            chainId: value.chainId,
            networkId: value.networkId,
            clientVersion: value.clientVersion,
            status: "PASS",
          };
        }
      }
      writeSecurityReport(
        buildSecurityReport({
          runId: process.env.SECURITY_RUN_ID ?? "direct-mocha-run",
          startedAt:
            process.env.SECURITY_STARTED_AT ?? new Date().toISOString(),
          network,
          outcomes,
          observations: securityObservations,
          failuresIncludingHooks: runner.failures,
          staticAnalysis: readStaticAnalysis(),
        }),
      );
    });
  }
}
export = SecurityReporter;
