import { describe, expect, it, vi } from "vitest";
import { networkStatisticsQuery } from "@/lib/dashboard";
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

  it("does not require detail data to render the route", async () => {
    const queryClient = {
      prefetchQuery: vi.fn().mockResolvedValue(undefined),
    };

    const loader = blockDetailRoute.options.loader;
    if (typeof loader !== "function") throw new Error("Expected a route loader");

    await expect(
      loader({
        context: { queryClient },
        params: { hashOrHeight: "slow-block" },
      } as never),
    ).resolves.toBeUndefined();

    expect(queryClient.prefetchQuery).toHaveBeenCalledTimes(1);
  });

  it("keeps the OG route blocking for complete image data", () => {
    expect(ogRoute.options.loader).toBeTypeOf("function");
  });

  it("uses hourly intervals for one day of network statistics", () => {
    const end = Date.UTC(2025, 0, 2);
    expect(networkStatisticsQuery("mainnet", end, 1).queryKey).toEqual([
      "chainHistory",
      "mainnet",
      "2025-01-01T00:00:00.000Z",
      "2025-01-02T00:00:00.000Z",
      24,
    ]);
  });
});
