import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import MasternodesListPage from "@/themes/dash/pages/masternodes-list";

export const Route = createFileRoute("/masternodes/")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema,
  component: MasternodesListRoute,
  head: () => ({
    meta: [{ title: "Masternodes | Dashscan" }],
  }),
});

function MasternodesListRoute() {
  const { page, limit } = Route.useSearch();
  return <MasternodesListPage page={page} limit={limit} />;
}
