import { expect } from "chai";
import { ethers, network } from "hardhat";
import {
  assertLocalGanache,
  LOCAL_CHAIN_ID,
} from "../../src/blockchain/local-network";

describe("Phase 1 local infrastructure", () => {
  before(async () => {
    expect(network.name).to.equal("ganache");
    await assertLocalGanache(ethers.provider);
  });

  it("connects Hardhat to ten funded Ganache accounts", async () => {
    const signers = await ethers.getSigners();
    expect(signers).to.have.length(10);
    for (const signer of signers) {
      expect((await ethers.provider.getBalance(signer.address)) > 0n).to.equal(
        true,
      );
    }
  });

  it("deploys compiled bytecode, reads state, and mines a transaction", async () => {
    const factory = await ethers.getContractFactory("InfrastructureProbe");
    const probe = await factory.deploy();
    await probe.waitForDeployment();
    const address = await probe.getAddress();
    expect(await ethers.provider.getCode(address)).not.to.equal("0x");
    const chainId: unknown = await probe.getFunction("chainId").staticCall();
    expect(chainId).to.equal(BigInt(LOCAL_CHAIN_ID));
    const receipt = await (await probe.getFunction("ping").send()).wait();
    expect(receipt?.status).to.equal(1);
    const ping = probe.interface.getEvent("Ping");
    expect(ping).not.to.equal(null);
    expect(
      receipt?.logs.some((log) => log.topics[0] === ping?.topicHash),
    ).to.equal(true);
  });
});
