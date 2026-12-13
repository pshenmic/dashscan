import { blocksQueryOptions } from "./api/blocks";
import { chainStatsQueryOptions } from "./api/chain";
import type { Network } from "./store";

export function homeBlocksQueryOptions(network: Network) {
  return {
    ...blocksQueryOptions({ network, page: 1, limit: 10, order: "desc" }),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  };
}

export function homeChainQueryOptions(network: Network) {
  return {
    ...chainStatsQueryOptions({ network }),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  };
}
