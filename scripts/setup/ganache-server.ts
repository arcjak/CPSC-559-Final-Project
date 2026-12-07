import ganache from "ganache";
import {
  LOCAL_CHAIN_ID,
  LOCAL_HOST,
  LOCAL_NETWORK_ID,
  LOCAL_PORT,
} from "../../src/blockchain/local-network";

export async function startGanache(): Promise<
  ReturnType<typeof ganache.server>
> {
  const server = ganache.server({
    chain: {
      chainId: LOCAL_CHAIN_ID,
      networkId: LOCAL_NETWORK_ID,
      hardfork: "shanghai",
    },
    // Public deterministic development accounts; never use them for real funds.
    wallet: { deterministic: true, totalAccounts: 10, defaultBalance: 1000 },
    logging: { quiet: true },
  });
  await server.listen(LOCAL_PORT, LOCAL_HOST);
  return server;
}
