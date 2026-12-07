import type { SecurityTestResult } from "../../../../../src/features/security/security.types";

export type DemoStage = "initial" | "results" | "recovery";
export interface FinancialSnapshot {
  vault: bigint | null;
  victimCredit: bigint | null;
  recoverable: bigint | null;
  participantDeposit: bigint | null;
  obligations: bigint | null;
  shortfall: bigint | null;
}
export interface VaultEvidence {
  version: "baseline" | "secure";
  result: SecurityTestResult | null;
  verified: boolean;
  initial: FinancialSnapshot;
  outcome: FinancialSnapshot;
  recovered: bigint | null;
  recoveryTarget: bigint | null;
  recoverySource: "numeric" | "observed narrative" | "empty vault" | null;
  finalVault: bigint | null;
  callbackBacking: bigint | null;
  callbackCredit: bigint | null;
}
export interface DemoEvidence {
  vaults: VaultEvidence[];
  nestedDeposit: SecurityTestResult | null;
}
