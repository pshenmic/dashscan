import type { Network } from "@/lib/store";
import mainnet from "./examples/mainnet.json";
import testnet from "./examples/testnet.json";

type Sample = {
  target: string;
  body?: Record<string, unknown>;
  response: unknown;
  excerpt?: boolean;
};
const samples: Record<Network, Record<string, Sample>> = { mainnet, testnet };

export function exampleFor(network: Network, path: string) {
  const source =
    network === "mainnet" &&
    [
      "/supply",
      "/addresses/rich-list",
      "/addresses/payouts",
      "/address/:address/payouts",
    ].includes(path) &&
    !samples.mainnet[path]
      ? "testnet"
      : network;
  const sample = samples[source][path];
  if (!sample) throw new Error(`Missing API example: ${path}`);
  return { ...sample, network: source };
}
