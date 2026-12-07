import { FetchRequest, JsonRpcProvider } from "ethers";
import { LOCAL_RPC_URL } from "./local-network";

let provider: JsonRpcProvider | undefined;

/** One provider shared by application services; the endpoint cannot be overridden. */
export function getProvider(): JsonRpcProvider {
  if (!provider) {
    const request = new FetchRequest(LOCAL_RPC_URL);
    request.timeout = 5000;
    provider = new JsonRpcProvider(request, undefined, {
      cacheTimeout: -1,
      batchMaxCount: 1,
    });
    provider.pollingInterval = 100;
  }
  return provider;
}

export function closeProvider(): void {
  provider?.destroy();
  provider = undefined;
}
