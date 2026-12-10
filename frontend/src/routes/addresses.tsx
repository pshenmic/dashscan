import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import {
  addressRankingInfiniteQueryOptions,
  addressRankingQueryOptions,
} from "@/lib/api/address-ranking";
import { addressLookupQueryOptions } from "@/lib/api/addresses";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import AddressesPage from "@/themes/dash/pages/addresses";

const addressesSearchSchema = z.object({
  address: z
    .string()
    .regex(/^[X7y8][1-9A-HJ-NP-Za-km-z]{33}$/)
    .optional()
    .catch(undefined),
  tab: z.enum(["active", "rich"]).optional().catch(undefined),
  window: z.enum(["24h", "3d", "7d", "30d"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  limit: z
    .union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)])
    .optional()
    .catch(undefined),
  order: z.enum(["asc", "desc"]).optional().catch(undefined),
  view: z.enum(["pagination", "infinite"]).optional().catch(undefined),
});

export const Route = createFileRoute("/addresses")({
  component: AddressesPage,
  search: {
    middlewares: [
      stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE, order: "desc" }),
    ],
  },
  validateSearch: addressesSearchSchema,
  loaderDeps: ({ search: { address, view, page, order, limit } }) => ({
    address,
    view: view ?? ((page ?? 1) > 1 ? "pagination" : "infinite"),
    page: page ?? 1,
    limit: limit ?? DEFAULT_PAGE_SIZE,
    order: order ?? "desc",
  }),
  head: () => ({
    meta: [{ title: "Addresses | Dashscan" }],
  }),
  loader: ({ context, deps: { address, view, page, limit, order } }) =>
    prefetchSsrData(context.queryClient, [
      () => {
        if (address)
          return context.queryClient.prefetchQuery(
            addressLookupQueryOptions(defaultNetwork, address),
          );
        const params = { network: defaultNetwork, limit, order };
        return view === "infinite"
          ? context.queryClient.prefetchInfiniteQuery(
              addressRankingInfiniteQueryOptions(params),
            )
          : context.queryClient.prefetchQuery(
              addressRankingQueryOptions(params, page),
            );
      },
    ]),
});
