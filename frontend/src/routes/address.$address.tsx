import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import {
  addressQueryOptions,
  addressTransactionsQueryOptions,
} from "@/lib/api/addresses";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import { TRANSACTION_TYPE_VALUES } from "@/lib/transaction-types";
import AddressDetailPage from "@/themes/dash/pages/address-detail";

export const Route = createFileRoute("/address/$address")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema.extend({
    order: z.enum(["asc", "desc"]).optional().catch(undefined),
    type: z.enum(TRANSACTION_TYPE_VALUES).optional().catch(undefined),
    hash: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-f0-9]{64}$/)
      .optional()
      .catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  component: AddressDetailRoute,
  head: ({ params }) => ({
    meta: [
      { title: `Address ${params.address.slice(0, 12)}... | Dashscan` },
      {
        property: "og:title",
        content: `Address ${params.address.slice(0, 12)}…`,
      },
      { property: "og:image", content: `/og/address/${params.address}` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: `/og/address/${params.address}` },
    ],
  }),
  loader: ({
    context,
    params: { address },
    deps: { page, limit, order, type, hash },
  }) =>
    prefetchSsrData(context.queryClient, [
      () =>
        context.queryClient.prefetchQuery(
          addressQueryOptions({ network: defaultNetwork, address }),
        ),
      async () => {
        if (!hash)
          await context.queryClient.prefetchInfiniteQuery(
            addressTransactionsQueryOptions({
              network: defaultNetwork,
              address,
              page,
              limit,
              order,
              transactionType: type,
            }),
          );
      },
    ]),
});

function AddressDetailRoute() {
  const { address } = Route.useParams();
  const { page, limit } = Route.useSearch();
  return <AddressDetailPage address={address} page={page} limit={limit} />;
}
