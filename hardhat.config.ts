import "@nomicfoundation/hardhat-ethers";
import { subtask, type HardhatUserConfig } from "hardhat/config";
import { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } from "hardhat/builtin-tasks/task-names";
import { LOCAL_CHAIN_ID, LOCAL_RPC_URL } from "./src/blockchain/local-network";

// Use the locked npm compiler instead of downloading an independent compiler build.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(
  async ({ solcVersion }: { solcVersion: string }) => {
    if (solcVersion !== "0.8.21") {
      throw new Error(`Unexpected compiler version: ${solcVersion}`);
    }
    return {
      compilerPath: require.resolve("solc/soljson.js"),
      isSolcJs: true,
      version: solcVersion,
      longVersion: "0.8.21+commit.d9974bed",
    };
  },
);

const config: HardhatUserConfig = {
  defaultNetwork: "ganache",
  solidity: {
    version: "0.8.21",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "shanghai",
    },
  },
  networks: {
    ganache: {
      url: LOCAL_RPC_URL,
      chainId: LOCAL_CHAIN_ID,
      accounts: "remote",
    },
  },
  mocha: {
    timeout: 30_000,
    reporter: require.resolve("./scripts/reporting/mochaReporter.ts"),
  },
};

export default config;
