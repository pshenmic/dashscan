import { createFileRoute } from "@tanstack/react-router";
import {
  budgetQueryOptions,
  proposalsQueryOptions,
} from "@/lib/api/governance";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import BudgetPage from "@/themes/dash/pages/dao";

export const Route = createFileRoute("/dao/")({
  component: BudgetPage,
  head: () => ({
    meta: [{ title: "Budget Proposals | Dashscan" }],
  }),
  loader: ({ context }) =>
    prefetchSsrData(context.queryClient, [
      () =>
        context.queryClient.prefetchQuery(
          budgetQueryOptions({
            network: defaultNetwork,
          }),
        ),
      () =>
        context.queryClient.prefetchQuery(
          proposalsQueryOptions({
            network: defaultNetwork,
            proposalType: "all",
          }),
        ),
    ]),
});
