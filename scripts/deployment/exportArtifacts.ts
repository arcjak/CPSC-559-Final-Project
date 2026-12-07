import { access, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  deploymentPath,
  type DeploymentMetadata,
} from "../../src/blockchain/deployment";

/** Publish one complete metadata document; readers never observe a partial JSON write. */
export async function exportArtifacts(
  metadata: DeploymentMetadata,
  path = deploymentPath,
): Promise<void> {
  const destinations =
    resolve(path) === deploymentPath
      ? [path, resolve(__dirname, "../../frontend/public/deployment.json")]
      : [path];
  if (resolve(path) === deploymentPath) {
    try {
      await access(resolve(__dirname, "../../frontend/dist/index.html"));
      destinations.push(
        resolve(__dirname, "../../frontend/dist/deployment.json"),
      );
    } catch {
      /* No production build exists yet; Vite will copy public data on build. */
    }
  }
  for (const destination of destinations) {
    await mkdir(dirname(destination), { recursive: true });
    const temporaryPath = `${destination}.${process.pid}.tmp`;
    try {
      await writeFile(
        temporaryPath,
        `${JSON.stringify(metadata, null, 2)}\n`,
        "utf8",
      );
      await rename(temporaryPath, destination);
    } finally {
      await rm(temporaryPath, { force: true });
    }
  }
}
