export type VerificationStatus = "PASS" | "FAIL" | "NOT_VERIFIED";
export type SecurityCategory =
  | "reentrancy"
  | "access_control"
  | "validation"
  | "emergency_pause"
  | "withdrawal_limit"
  | "comparison"
  | "analysis";
export type ScenarioKind =
  | "baseline_limitation"
  | "secure_behavior"
  | "shared_behavior"
  | "administrative_tradeoff"
  | "unverified";

export interface SecurityScenario {
  id: string;
  category: SecurityCategory;
  description: string;
  expectedBehavior: string;
  implementationFile: string;
  kind: ScenarioKind;
  required: boolean;
}
export interface SecurityTestResult extends SecurityScenario {
  observedBehavior: string;
  status: VerificationStatus;
  executedAt: string | null;
  testFile: string | null;
  evidence: Record<string, string>;
  classification:
    | "expected_baseline_limitation"
    | "verified_secure_behavior"
    | "verified_shared_behavior"
    | "verified_administrative_tradeoff"
    | "unexpected_implementation_failure"
    | "unverified_property";
}
export interface SecurityImprovement {
  id: string;
  description: string;
  motivation: string;
  implementationFiles: string[];
  scenarioIds: string[];
  status: VerificationStatus;
}
export interface SecurityObservation {
  observedBehavior: string;
  evidence: Record<string, string>;
}
export interface TestOutcome {
  title: string;
  file: string | null;
  status: VerificationStatus;
  error: string | null;
  executedAt: string;
}
export interface SecurityNetwork {
  rpcUrl: string;
  chainId: number | null;
  networkId: number | null;
  clientVersion: string | null;
  status: VerificationStatus;
}
export interface StaticAnalysis {
  status: VerificationStatus;
  description: string;
  toolVersion?: string;
  executedAt?: string;
  exitCode?: number;
  findings: {
    check: string;
    impact: string;
    confidence: string;
    description: string;
  }[];
}
export interface SecurityReport {
  schemaVersion: 1;
  runId: string;
  startedAt: string;
  generatedAt: string;
  executionStatus: VerificationStatus;
  runnerError: string | null;
  network: SecurityNetwork;
  suiteTotals: {
    tests: number;
    passed: number;
    failed: number;
    skipped: number;
    failuresIncludingHooks: number;
  };
  totals: Record<VerificationStatus, number>;
  results: SecurityTestResult[];
  unexpectedFailures: TestOutcome[];
  improvements: SecurityImprovement[];
  staticAnalysis: StaticAnalysis;
  limitations: string[];
}
