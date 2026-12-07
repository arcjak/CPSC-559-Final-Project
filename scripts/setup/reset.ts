import { deploymentPath } from "../../src/blockchain/deployment";
import { closeProvider } from "../../src/blockchain/provider";
import { normalizeError } from "../../src/utils/errors";
import { deployVaults } from "../deployment/deploy";
import { seedVaults } from "./seed";

/** Logical classroom reset: new vault pair + seed, preserving other local chain history. */
export async function resetClassroom(path = deploymentPath): Promise<void> {
  await deployVaults(path);
  await seedVaults(path);
}

if (require.main === module) {
  void resetClassroom()
    .then(() =>
      console.log(
        "Classroom reset complete: fresh vaults seeded; local chain history retained.",
      ),
    )
    .catch((error: unknown) => {
      console.error(normalizeError(error).message);
      process.exitCode = 1;
    })
    .finally(closeProvider);
}
