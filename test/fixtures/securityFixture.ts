import assert from "node:assert/strict";
import { ethers } from "hardhat";
import { securityScenarios } from "../../src/features/security/security.scenarios";
import { recordObservation } from "../../src/features/security/security.service";
import type { SecurityObservation } from "../../src/features/security/security.types";
import { vaultFixture, confirmed, type VaultName } from "./vaultFixture";

export function securityTest(
  id: string,
  execute: () => Promise<SecurityObservation>,
): void {
  const scenario = securityScenarios.find((entry) => entry.id === id);
  if (!scenario) throw new Error(`Unknown security scenario ${id}`);
  it(`[${id}] ${scenario.description}`, async () => {
    recordObservation(id, await execute());
  });
}

/** Probe can only run once on the exact lab bytecode, never an external target. */
export async function callbackFixture(name: VaultName, nestedDeposit = false) {
  const fixture = await vaultFixture(name);
  const probe = await (
    await ethers.getContractFactory("LocalCallbackProbe", fixture.owner)
  ).deploy(fixture.address, nestedDeposit);
  await probe.waitForDeployment();
  await confirmed(
    await fixture
      .vaultFor(fixture.alice)
      .deposit.send({ value: ethers.parseEther("5") }),
  );
  return { ...fixture, probe, probeAddress: await probe.getAddress() };
}

export async function assertBacking(
  fixture: Awaited<ReturnType<typeof vaultFixture>>,
  accounts: string[],
): Promise<bigint> {
  let credit = 0n;
  for (const account of accounts)
    credit += await fixture.account.balanceOf(account);
  assert.equal(await fixture.account.totalBalance(), credit);
  assert.equal(await ethers.provider.getBalance(fixture.address), credit);
  return credit;
}
