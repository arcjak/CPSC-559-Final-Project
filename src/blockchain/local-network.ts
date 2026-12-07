export const LOCAL_HOST = "127.0.0.1";
// Only the dedicated Node regression entry point opts into the second fixed
// loopback port. Browser/interactive sessions retain their existing port.
export const LOCAL_PORT =
  typeof process !== "undefined" &&
  process.env.LOCAL_SECURITY_REGRESSION === "isolated"
    ? 8546
    : 8545;
export const LOCAL_CHAIN_ID = 1337;
export const LOCAL_NETWORK_ID = 5777;
export const LOCAL_RPC_URL = `http://${LOCAL_HOST}:${LOCAL_PORT}`;

/** Check both identity values and client type before a script sends transactions. */
export async function assertLocalGanache(provider: {
  send(method: string, params: unknown[]): Promise<unknown>;
}): Promise<void> {
  const chainId: unknown = await provider.send("eth_chainId", []);
  const networkId: unknown = await provider.send("net_version", []);
  const clientVersion: unknown = await provider.send("web3_clientVersion", []);
  if (
    chainId !== `0x${LOCAL_CHAIN_ID.toString(16)}` ||
    networkId !== String(LOCAL_NETWORK_ID) ||
    typeof clientVersion !== "string" ||
    !clientVersion.toLowerCase().includes("ganache")
  ) {
    throw new Error(
      "Expected the local Ganache lab (chain 1337, network 5777).",
    );
  }
}
