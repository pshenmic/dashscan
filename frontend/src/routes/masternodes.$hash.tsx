import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import {
  masternodeQueryOptions,
  masternodeTransactionsQueryOptions,
} from "@/lib/api/masternodes";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import MasternodeDetailPage from "@/themes/dash/pages/masternode-detail";

export const Route = createFileRoute("/masternodes/$hash")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema.extend({
    view: z.enum(["pagination", "infinite"]).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  component: MasternodeDetailRoute,
  head: ({ params }) => ({
    meta: [
      { title: `Masternode ${params.hash.slice(0, 12)}... | Dashscan` },
      {
        property: "og:title",
        content: `Masternode ${params.hash.slice(0, 12)}…`,
      },
      { property: "og:image", content: `/og/masternode/${params.hash}` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: `/og/masternode/${params.hash}` },
    ],
  }),
  loader: ({ context, params: { hash }, deps: { page, limit, view } }) =>
    prefetchSsrData(context.queryClient, [
      async () => {
        const node = await context.queryClient.fetchQuery(
          masternodeQueryOptions({ network: defaultNetwork, hash }),
        );
        if (node)
          void context.queryClient.prefetchInfiniteQuery(
            masternodeTransactionsQueryOptions({
              network: defaultNetwork,
              hash: node.proTxHash,
              page: view === "infinite" ? 1 : page,
              limit,
            }),
          );
      },
    ]),
});

function MasternodeDetailRoute() {
  const { hash } = Route.useParams();
  return <MasternodeDetailPage hash={hash} />;
}
