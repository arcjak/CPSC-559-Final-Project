import { AbiCoder, isError } from "ethers";

export interface ReadableError {
  code: "connection" | "validation" | "reverted" | "unknown";
  message: string;
}

export class LabError extends Error {
  constructor(
    public readonly code: ReadableError["code"],
    message: string,
  ) {
    super(message);
    this.name = "LabError";
  }
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

export function normalizeError(error: unknown): ReadableError {
  if (error instanceof LabError)
    return { code: error.code, message: error.message };
  if (isError(error, "INVALID_ARGUMENT") || isError(error, "NUMERIC_FAULT")) {
    return { code: "validation", message: error.shortMessage };
  }
  // Ganache estimateGas embeds revert bytes in info.error.data.result.
  const rpcData = field(field(field(error, "info"), "error"), "data");
  const data: unknown =
    field(error, "data") ??
    (typeof rpcData === "string" ? rpcData : field(rpcData, "result"));
  if (typeof data === "string" && data.startsWith("0x08c379a0")) {
    try {
      const reason: unknown = AbiCoder.defaultAbiCoder().decode(
        ["string"],
        `0x${data.slice(10)}`,
      )[0];
      if (typeof reason === "string")
        return { code: "reverted", message: reason };
    } catch {
      /* Malformed data must not hide the original error. */
    }
  }
  if (isError(error, "CALL_EXCEPTION")) {
    return {
      code: "reverted",
      message: error.reason ?? "The transaction reverted on the local chain.",
    };
  }
  if (
    isError(error, "NETWORK_ERROR") ||
    isError(error, "SERVER_ERROR") ||
    isError(error, "TIMEOUT") ||
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT"].includes(
      String(field(error, "code")),
    )
  ) {
    return {
      code: "connection",
      message:
        "Cannot reach local Ganache. Start npm run chain:start on port 8545.",
    };
  }
  return {
    code: "unknown",
    message:
      error instanceof Error ? error.message : "Unexpected blockchain error.",
  };
}
