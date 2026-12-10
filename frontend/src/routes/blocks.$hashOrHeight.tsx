import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { blockQueryOptions } from "@/lib/api/blocks";
import { blockTransactionsQueryOptions } from "@/lib/api/transactions";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import BlockDetailPage from "@/themes/dash/pages/block-detail";

export const Route = createFileRoute("/blocks/$hashOrHeight")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema,
  loaderDeps: ({ search }) => search,
  component: BlockDetailRoute,
  head: ({ params }) => ({
    meta: [
      { title: `Block ${params.hashOrHeight} | Dashscan` },
      { property: "og:title", content: `Block ${params.hashOrHeight}` },
      {
        property: "og:image",
        content: `/og/block/${params.hashOrHeight}`,
      },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:image",
        content: `/og/block/${params.hashOrHeight}`,
      },
    ],
  }),
  loader: ({ context, params: { hashOrHeight }, deps: { page, limit } }) =>
    prefetchSsrData(context.queryClient, [
      async () => {
        const block = await context.queryClient.fetchQuery(
          blockQueryOptions({ network: defaultNetwork, hash: hashOrHeight }),
        );
        void context.queryClient.prefetchInfiniteQuery(
          blockTransactionsQueryOptions(defaultNetwork, block, page, limit),
        );
      },
    ]),
});

function BlockDetailRoute() {
  const { hashOrHeight } = Route.useParams();
  const { page, limit } = Route.useSearch();
  return (
    <BlockDetailPage
      key={hashOrHeight}
      hashOrHeight={hashOrHeight}
      page={page}
      limit={limit}
    />
  );
}
