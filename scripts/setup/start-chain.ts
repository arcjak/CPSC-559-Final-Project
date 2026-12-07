import { LOCAL_RPC_URL } from "../../src/blockchain/local-network";
import { startGanache } from "./ganache-server";

async function main(): Promise<void> {
  const server = await startGanache();
  console.log(`Ganache listening at ${LOCAL_RPC_URL} (chain 1337, Shanghai).`);
  console.log(
    "Ten temporary accounts with simulated ETH. Ctrl+C resets the chain.",
  );

  let closing = false;
  const shutdown = async (): Promise<void> => {
    if (closing) return;
    closing = true;
    await server.close();
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void shutdown().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
      });
    });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
