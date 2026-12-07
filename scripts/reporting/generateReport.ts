import { runTests } from "../setup/run-tests";
import {
  frontendReportPath,
  reportPath,
} from "../../src/features/security/security.service";

// Execute a fresh complete suite; never turn an old JSON document into a new PASS.
void runTests()
  .then(() => {
    console.log(`Actual regression report: ${reportPath}`);
    console.log(`Frontend-readable copy: ${frontendReportPath}`);
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    console.error(
      `Verification failed. Available outcomes are retained in ${reportPath}`,
    );
    process.exitCode = 1;
  });
