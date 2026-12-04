import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { masternodesInfiniteQueryOptions } from "@/lib/api/masternodes";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import { LazyThemePageFallback } from "@/themes/LazyThemeFallback";

const ClassicMasternodesListPage = lazy(
  () => import("@/themes/dash/pages/masternodes-list"),
);

export const Route = createFileRoute("/masternodes/")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema,
  component: MasternodesListRoute,
  head: () => ({
    meta: [{ title: "Masternodes | Dashscan" }],
  }),
  loader: ({ context }) =>
    prefetchSsrData(context.queryClient, [
      () =>
        context.queryClient.prefetchInfiniteQuery(
          masternodesInfiniteQueryOptions({
            network: defaultNetwork,
            limit: 25,
            order: "desc",
          }),
        ),
    ]),
});

function MasternodesListRoute() {
  const { page, limit } = Route.useSearch();
  return (
    <Suspense fallback={<LazyThemePageFallback />}>
      <ClassicMasternodesListPage page={page} limit={limit} />
    </Suspense>
  );
}
