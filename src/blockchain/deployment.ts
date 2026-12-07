import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  parseDeploymentMetadata,
  type DeploymentMetadata,
} from "./deployment.schema";
import { LabError } from "../utils/errors";
export * from "./deployment.schema";
export const deploymentPath = resolve(
  __dirname,
  "../../deployments/local.json",
);
export async function loadDeploymentMetadata(
  path = deploymentPath,
): Promise<DeploymentMetadata> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new LabError(
      "validation",
      "Deployment metadata is missing or unreadable. Run npm run deploy.",
    );
  }
  return parseDeploymentMetadata(value);
}
