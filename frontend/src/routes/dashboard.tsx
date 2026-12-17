import { createFileRoute, redirect } from "@tanstack/react-router";
import { statisticsSearch } from "@/lib/dashboard";

export const Route = createFileRoute("/dashboard")({
  validateSearch: statisticsSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/statistics", search, replace: true });
  },
});
