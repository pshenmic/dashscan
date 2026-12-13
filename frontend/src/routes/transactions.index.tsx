import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import {
  TRANSACTION_TYPE_VALUES,
  transactionLookupOptions,
  transactionsInfiniteQueryOptions,
  transactionsQueryOptions,
} from "@/lib/api/transactions";
import { DEFAULT_PAGE_SIZE, paginationSearchSchema } from "@/lib/pagination";
import { prefetchSsrData } from "@/lib/ssr-prefetch";
import { defaultNetwork } from "@/lib/store";
import {
  mempoolSearch,
  pendingPreviewOptions,
} from "@/themes/dash/lib/transaction-metrics";
import TransactionsListPage from "@/themes/dash/pages/transactions-list";

const typeName = z.enum(TRANSACTION_TYPE_VALUES);
const transactionsSearchSchema = paginationSearchSchema.extend({
  confirmations: z
    .enum(["confirmed", "unconfirmed"])
    .optional()
    .catch(undefined),
  transaction_type: z
    .union([
      typeName,
      z
        .array(typeName)
        .max(TRANSACTION_TYPE_VALUES.length)
        .transform((values) => {
          const types = TRANSACTION_TYPE_VALUES.filter((name) =>
            values.includes(name),
          );
          return types.length > 1 ? types : types[0];
        }),
    ])
    .optional()
    .catch(undefined),
  coinjoin: z.boolean().optional().catch(undefined),
  multisig: z.boolean().optional().catch(undefined),
  block_height: z
    .number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .catch(undefined),
  hash: z
    .string()
    .regex(/^[a-f\d]{64}$/i)
    .transform((value) => value.toLowerCase())
    .optional()
    .catch(undefined),
  order: z.enum(["asc", "desc"]).catch("desc").default("desc"),
  view: z.enum(["pagination", "infinite"]).optional().catch(undefined),
});

export const Route = createFileRoute("/transactions/")({
  search: {
    middlewares: [
      stripSearchParams({ page: 1, limit: DEFAULT_PAGE_SIZE, order: "desc" }),
    ],
  },
  validateSearch: transactionsSearchSchema.transform((search) =>
    search.confirmations === "unconfirmed"
      ? { ...mempoolSearch(search), page: search.page, hash: search.hash }
      : Array.isArray(search.transaction_type)
        ? { ...search, page: 1, view: "infinite" as const }
        : search,
  ),
  loaderDeps: ({ search }) => search,
  component: TransactionsListRoute,
  head: () => ({
    meta: [{ title: "Transactions | Dashscan" }],
  }),
  loader: ({ context, deps }) => {
    const {
      transaction_type,
      coinjoin,
      multisig,
      block_height,
      page,
      limit,
      hash,
      order,
      view,
    } = deps;
    const preview = pendingPreviewOptions(defaultNetwork, deps);
    const params = {
      network: defaultNetwork,
      limit,
      order,
      unconfirmed: deps.confirmations === "unconfirmed",
      transactionType: transaction_type,
      coinjoin,
      multisig,
      blockHeight: block_height,
    };
    return prefetchSsrData(context.queryClient, [
      async () => {
        if (preview.enabled) await context.queryClient.prefetchQuery(preview);
      },
      () =>
        hash
          ? context.queryClient.prefetchQuery(
              transactionLookupOptions({ network: defaultNetwork, hash }),
            )
          : (view === "pagination" || (view == null && page > 1)) &&
              !(params.unconfirmed && page === 1)
            ? context.queryClient.prefetchQuery(
                transactionsQueryOptions({ ...params, page }),
              )
            : context.queryClient.prefetchInfiniteQuery(
                transactionsInfiniteQueryOptions(params),
              ),
    ]);
  },
});

function TransactionsListRoute() {
  return <TransactionsListPage {...Route.useSearch()} />;
}
