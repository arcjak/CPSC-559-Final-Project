import { ethers, network } from "hardhat";
import {
  assertLocalGanache,
  LOCAL_RPC_URL,
} from "../../src/blockchain/local-network";

async function main(): Promise<void> {
  if (network.name !== "ganache") throw new Error("Select --network ganache.");
  await assertLocalGanache(ethers.provider);
  const signers = await ethers.getSigners();
  if (signers.length !== 10)
    throw new Error("Expected ten local Ganache accounts.");
  console.log(
    `Hardhat connected to Ganache at ${LOCAL_RPC_URL}; 10 accounts available.`,
  );
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
