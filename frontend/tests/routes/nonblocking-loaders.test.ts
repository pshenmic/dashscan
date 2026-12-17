import { describe, expect, it, vi } from "vitest";
import { chainHistoryQueryOptions } from "@/lib/api/stats";
import { comparisonRange } from "@/themes/dash/lib/comparison";
import { Route as addressDetailRoute } from "@/routes/address.$address";
import { Route as addressesRoute } from "@/routes/addresses";
import { Route as blockDetailRoute } from "@/routes/blocks.$hashOrHeight";
import { Route as blocksRoute } from "@/routes/blocks.index";
import { Route as proposalDetailRoute } from "@/routes/dao.$hash";
import { Route as daoRoute } from "@/routes/dao.index";
import { Route as masternodeDetailRoute } from "@/routes/masternodes.$hash";
import { Route as masternodesRoute } from "@/routes/masternodes.index";
import { Route as ogRoute } from "@/routes/og.$kind.$id";
import { Route as peersRoute } from "@/routes/peers.index";
import { Route as statisticsRoute } from "@/routes/statistics";
import { Route as transactionDetailRoute } from "@/routes/transactions.$hash";
import { Route as transactionsRoute } from "@/routes/transactions.index";

describe("route data loading", () => {
  it("prefetches initial data for routes with SSR loaders", () => {
    const routes = [
      blocksRoute,
      blockDetailRoute,
      transactionsRoute,
      transactionDetailRoute,
      masternodeDetailRoute,
      addressDetailRoute,
      addressesRoute,
      daoRoute,
      proposalDetailRoute,
    ];

    expect(masternodesRoute.options.loader).toBeUndefined();
    expect(peersRoute.options.loader).toBeUndefined();
    expect(statisticsRoute.options.loader).toBeUndefined();
    for (const route of routes) {
      expect(route.options.loader).toBeTypeOf("function");
    }
  });

  it("prefetches address details and history together before SSR", async () => {
    const loader = addressDetailRoute.options.loader;
    if (typeof loader !== "function") throw new Error("Expected an address loader");
    vi.useFakeTimers();
    const queryClient = {
      prefetchQuery: vi.fn(() => new Promise(resolve => setTimeout(resolve, 10))),
      prefetchInfiniteQuery: vi.fn(() => new Promise(resolve => setTimeout(resolve, 20))),
    };
    try {
      const done = vi.fn();
      const loading = loader({
        context: { queryClient },
        params: { address: "address" },
        deps: { page: 2, limit: 25, order: "asc" },
      } as never);
      void Promise.resolve(loading).then(done);
      await vi.advanceTimersByTimeAsync(10);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10);
      expect(done).toHaveBeenCalledOnce();
      expect(queryClient.prefetchInfiniteQuery).toHaveBeenCalledWith(
        expect.objectContaining({ initialPageParam: 2 }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("starts the requested transaction page without waiting for it", async () => {
    const queryClient = {
      fetchQuery: vi.fn().mockResolvedValue({ height: 42, hash: "block" }),
      prefetchInfiniteQuery: vi.fn(() => new Promise<void>(() => {})),
    };

    const loader = blockDetailRoute.options.loader;
    if (typeof loader !== "function") throw new Error("Expected a route loader");

    await expect(
      loader({
        context: { queryClient },
        params: { hashOrHeight: "slow-block" },
        deps: { page: 2, limit: 10 },
      } as never),
    ).resolves.toBeUndefined();

    expect(queryClient.prefetchInfiniteQuery).toHaveBeenCalledWith(
      expect.objectContaining({ initialPageParam: 2, queryKey: [
        "block-transactions", expect.any(String), "block", 2, 10,
      ] }),
    );
  });

  it("keeps the OG route blocking for complete image data", () => {
    expect(ogRoute.options.loader).toBeTypeOf("function");
  });

  it("uses hourly intervals for one day of network statistics", () => {
    const end = Date.UTC(2025, 0, 2);
    expect(chainHistoryQueryOptions({
      network: "mainnet",
      ...comparisonRange(Date.UTC(2025, 0, 1), end),
    }).queryKey).toEqual([
      "chainHistory",
      "mainnet",
      "2025-01-01T00:00:00.000Z",
      "2025-01-02T00:00:00.000Z",
      24,
    ]);
  });
});
