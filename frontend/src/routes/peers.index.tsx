import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import PeersListPage from "@/themes/dash/pages/peers";

export const Route = createFileRoute("/peers/")({
  search: {
    middlewares: [stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE })],
  },
  validateSearch: paginationSearchSchema,
  component: PeersListPage,
  head: () => ({
    meta: [{ title: "Peers | Dashscan" }],
  }),
});
