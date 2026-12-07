import { formatEther, parseEther } from "ethers";

export function ethToWei(eth: string): bigint {
  if (!/^(0|[1-9]\d*)(\.\d{1,18})?$/.test(eth)) {
    throw new Error(
      "Enter a nonnegative ETH decimal with at most 18 decimal places.",
    );
  }
  return parseEther(eth);
}

export function weiToEth(wei: bigint): string {
  return formatEther(wei);
}

/** Exact decimal output: no floating-point conversion or hidden rounding. */
export function formatBalance(wei: bigint): string {
  return `${weiToEth(wei)} ETH`;
}
