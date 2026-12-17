import { createFileRoute } from "@tanstack/react-router";
import { statisticsSearch } from "@/lib/dashboard";
import DashboardPage from "@/themes/dash/pages/dashboard";

export const Route = createFileRoute("/statistics")({
  component: DashboardPage,
  head: () => ({ meta: [{ title: "Network statistics | Dashscan" }] }),
  validateSearch: statisticsSearch,
});
