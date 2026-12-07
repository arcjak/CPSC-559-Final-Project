export type VaultVersion = "baseline" | "secure";

interface CommonVaultState {
  address: string;
  totalBalanceWei: bigint;
  blockNumber: number;
}
export type VaultState =
  | (CommonVaultState & { version: "baseline" })
  | (CommonVaultState & {
      version: "secure";
      owner: string;
      paused: boolean;
      withdrawalLimitWei: bigint;
    });

export interface AccountBalance {
  version: VaultVersion;
  account: string;
  balanceWei: bigint;
}
export interface DepositRequest {
  version: VaultVersion;
  account: string;
  amountWei: bigint;
}
export interface WithdrawalRequest {
  version: VaultVersion;
  account: string;
  amountWei: bigint;
  /** Local presentation: retain a mined revert and its actual receipt/hash. */
  submitReverting?: boolean;
}
