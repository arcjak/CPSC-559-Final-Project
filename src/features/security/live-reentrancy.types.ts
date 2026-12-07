export type LiveVersion = "baseline" | "secure";
export type LiveAction =
  | "prepare"
  | "baseline"
  | "secure"
  | "recover"
  | "depositGuard";
export interface LiveSnapshot {
  blockNumber: number;
  vaultWei: bigint;
  victimCreditWei: bigint;
  probeCreditWei: bigint;
  probeHeldWei: bigint;
  callbacks: bigint;
  blocked: bigint;
  callbackCreditWei: bigint;
  callbackBackingWei: bigint;
  started: boolean;
}
export interface LiveVault {
  version: LiveVersion;
  address: string;
  probe: string;
  initial: LiveSnapshot | null;
  current: LiveSnapshot | null;
  afterRun: LiveSnapshot | null;
  afterRecovery: LiveSnapshot | null;
  recoveredWei: bigint | null;
  withdrawal: "not attempted" | "successful" | "reverted";
  depositWei: bigint | null;
  withdrawalEvents: { account: string; amountWei: bigint }[];
}
export interface LiveTransaction {
  key: string;
  label: string;
  hash: string | null;
  status: "submitting" | "pending" | "confirmed" | "reverted" | "unknown";
  blockNumber: number | null;
  gasUsed: bigint | null;
  feeWei: bigint | null;
  from: string;
  to: string | null;
  contractAddress: string | null;
  expectedRevert: boolean;
}
export interface LiveExperimentState {
  id: string;
  operator: string;
  victim: string;
  genesisHash: string;
  prepared: boolean;
  vaults: Partial<Record<LiveVersion, LiveVault>>;
  depositGuard: LiveVault | null;
  transactions: LiveTransaction[];
}

/** Addresses of the fixed lab fixtures; no saved balances or outcomes. */
export interface LiveWorkspace {
  genesisHash: string;
  operator: string;
  victim: string;
  vaults: Record<LiveVersion, { address: string; probe: string }>;
}
