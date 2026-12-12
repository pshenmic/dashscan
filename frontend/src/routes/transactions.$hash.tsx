import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { transactionQueryOptions } from "@/lib/api/transactions";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import TransactionDetailPage from "@/themes/dash/pages/transaction-detail";

export const Route = createFileRoute("/transactions/$hash")({
  validateSearch: z.object({
    address: z
      .string()
      .regex(/^[X7y8][1-9A-HJ-NP-Za-km-z]{33}$/)
      .optional()
      .catch(undefined),
  }),
  component: TransactionDetailRoute,
  head: ({ params }) => ({
    meta: [
      { title: `TX ${params.hash.slice(0, 12)}... | Dashscan` },
      {
        property: "og:title",
        content: `Transaction ${params.hash.slice(0, 12)}…`,
      },
      { property: "og:image", content: `/og/transaction/${params.hash}` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: `/og/transaction/${params.hash}` },
    ],
  }),
  loader: ({ context, params: { hash } }) =>
    prefetchSsrData(context.queryClient, [
      () =>
        context.queryClient.prefetchQuery(
          transactionQueryOptions({ network: defaultNetwork, hash }),
        ),
    ]),
});

function TransactionDetailRoute() {
  const { hash } = Route.useParams();
  const { address } = Route.useSearch();
  return <TransactionDetailPage hash={hash} viewedAddress={address} />;
}
