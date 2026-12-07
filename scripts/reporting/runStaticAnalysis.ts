import { spawn } from "node:child_process";
import { readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { run } from "hardhat";
import { contractFingerprint } from "../../src/features/security/security.service";

async function execute(
  binary: string,
  args: string[],
): Promise<{ code: number | null; stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "inherit"] });
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout }));
  });
}
async function main(): Promise<void> {
  await mkdir("reports", { recursive: true });
  await rm("reports/slither-context.json", { force: true });
  await rm("reports/slither.json", { force: true });
  await run("compile");
  const fingerprint = contractFingerprint();
  const binary = process.env.SLITHER_BIN ?? "slither";
  const version = await execute(binary, ["--version"]);
  if (version.code !== 0) throw new Error("Slither version check failed.");
  const result = await execute(binary, [
    ".",
    "--hardhat-ignore-compile",
    "--json",
    "reports/slither.json",
  ]);
  const raw: unknown = JSON.parse(
    await readFile("reports/slither.json", "utf8"),
  );
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("success" in raw) ||
    raw.success !== true ||
    fingerprint !== contractFingerprint()
  ) {
    throw new Error(
      "Static analysis did not complete against the current source snapshot.",
    );
  }
  await writeFile(
    "reports/slither-context.json",
    JSON.stringify(
      {
        toolVersion: version.stdout.trim(),
        executedAt: new Date().toISOString(),
        contractFingerprint: fingerprint,
        exitCode: result.code,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Slither completed (exit ${result.code}); findings retained in reports/slither.json. This is not a clean-audit claim.`,
  );
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
