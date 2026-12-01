import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { z } from "zod";
import { masternodeQueryOptions } from "@/lib/api/masternodes";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import { LazyThemePageFallback } from "@/themes/LazyThemeFallback";

const ClassicMasternodeDetailPage = lazy(
  () => import("@/themes/dash/pages/masternode-detail"),
);

export const Route = createFileRoute("/masternodes/$hash")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema.extend({
    view: z.enum(["pagination", "infinite"]).optional().catch(undefined),
  }),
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
  loader: ({ context, params: { hash } }) =>
    prefetchSsrData(context.queryClient, [
      () =>
        context.queryClient.prefetchQuery(
          masternodeQueryOptions({ network: defaultNetwork, hash }),
        ),
    ]),
});

function MasternodeDetailRoute() {
  const { hash } = Route.useParams();
  return (
    <Suspense fallback={<LazyThemePageFallback />}>
      <ClassicMasternodeDetailPage hash={hash} />
    </Suspense>
  );
}
