import { Link } from "@tanstack/react-router";
import {
  type ColumnDef,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { X } from "lucide-react";
import { useId, useMemo } from "react";
import { Hint } from "@/components/ui/tooltip";
import type { Network } from "@/lib/store";
import { getTxTypeLabel, selectedTypes } from "@/lib/transaction-types";
import { TableHeading } from "@/themes/dash/components/table-heading";
import { TableRefresh } from "@/themes/dash/components/table-refresh";
import { TableViewToggle } from "@/themes/dash/components/table-view-toggle";
import { metricBytes, metricNumber } from "@/themes/dash/lib/home-metrics";
import { isPendingTransaction } from "@/themes/dash/lib/transaction-detail";
import { transactionAmount } from "@/themes/dash/lib/transaction-metrics";
import type { TransactionsListSearch } from "@/themes/dash/pages/transactions-list";
import {
  type TransactionRow,
  useTransactionsList,
} from "../hooks/use-transactions-list";
import { BlockAge } from "./block-age";
import { ColumnLabel } from "./column-label";
import { ColumnSearch } from "./column-search";
import { ColumnSelect } from "./column-select";
import { DataTable, listTableClassName } from "./data-table";
import { FormattedAmount } from "./formatted-amount";
import { IdentifierLink } from "./identifier-link";
import { LoadMore } from "./load-more";
import { Pagination } from "./pagination";
import { statusColumn } from "./transaction-status";
import {
  TransactionTypeBadge,
  transactionAttributes,
} from "./transaction-type-badge";
import { TransactionTypesMenu } from "./transaction-type-filter";

const toolbarChipClass =
  "inline-flex h-9 max-w-48 items-center gap-2 rounded-xl bg-secondary px-3 text-xs text-foreground hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring";

export function TransactionsListTable({
  network,
  search,
}: {
  network: Network;
  search: TransactionsListSearch;
}) {
  const titleId = useId();
  const multipleTypes = Array.isArray(search.transaction_type);
  const searching = search.hash !== undefined;
  const unconfirmed = search.confirmations === "unconfirmed";
  const {
    rows,
    arrivals,
    pendingArrivals,
    update,
    view,
    isPending,
    isError,
    loadMore,
    pagination,
    isFetching,
    resultCount,
    refreshKey,
    refreshProps,
  } = useTransactionsList(network, search);
  const columns = useMemo<ColumnDef<TransactionRow>[]>(
    () => [
      {
        accessorKey: "blockHeight",
        header: () =>
          unconfirmed ? (
            "Block"
          ) : (
            <ColumnSearch
              kind="height"
              label="Block"
              activeValue={search.block_height?.toString()}
              onChange={(value) =>
                update({
                  block_height: value === undefined ? undefined : Number(value),
                })
              }
              sorting={{
                order: search.order,
                onChange: (order) => update({ order }),
              }}
            />
          ),
        cell: ({ row }) =>
          row.original.blockHash ? (
            <Link
              to="/blocks/$hashOrHeight"
              params={{ hashOrHeight: row.original.blockHash }}
              className="rounded-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {metricNumber(row.original.blockHeight, 0)}
            </Link>
          ) : isPendingTransaction(row.original) ? (
            <Hint content="Waiting for block inclusion.">
              <span className="inline-flex cursor-help rounded-md bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground">
                Mempool
              </span>
            </Hint>
          ) : (
            "—"
          ),
      },
      {
        ...statusColumn,
        header: () => (
          <ColumnSelect
            label="Status"
            value={search.confirmations ?? "all"}
            onChange={(value) =>
              update({
                confirmations:
                  value === "confirmed" || value === "unconfirmed"
                    ? value
                    : undefined,
              })
            }
            options={[
              { value: "all", label: "All" },
              { value: "unconfirmed", label: "Unconfirmed" },
              { value: "confirmed", label: "Confirmed" },
            ]}
          />
        ),
      },
      {
        accessorKey: "hash",
        header: () => (
          <ColumnSearch
            kind="hash"
            label="Transaction Hash"
            activeValue={search.hash}
            onChange={(hash) => update({ hash })}
          />
        ),
        cell: ({ row }) => (
          <div className="max-sm:w-36">
            <IdentifierLink
              accent
              kind="transaction"
              value={row.original.hash}
            />
          </div>
        ),
      },
      {
        accessorKey: "type",
        header: unconfirmed ? "Type" : TransactionTypesMenu,
        cell: ({ row }) => (
          <div className="flex w-44 flex-wrap items-center gap-1">
            {(row.original.type !== "CLASSIC" ||
              (!row.original.coinjoin && !row.original.multisig)) && (
              <TransactionTypeBadge type={row.original.type} />
            )}
            {transactionAttributes.map(
              ({ key, label, hint }) =>
                row.original[key] && (
                  <Hint key={key} content={hint}>
                    <button
                      type="button"
                      className="cursor-help rounded-full bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {label}
                    </button>
                  </Hint>
                ),
            )}
          </div>
        ),
      },
      {
        accessorKey: "size",
        header: "Size",
        cell: ({ row }) => metricBytes(row.original.size),
      },
      {
        accessorKey: "amount",
        header: () => (
          <ColumnLabel
            label="Output (DASH)"
            description="Sum of all outputs, including change."
          />
        ),
        cell: ({ row }) => (
          <FormattedAmount
            emphasized
            value={transactionAmount(row.original.amount).replace(/ DASH$/, "")}
          />
        ),
      },
      {
        accessorKey: "timestamp",
        header: "Timestamp",
        cell: ({ row }) =>
          row.original.mempoolFirstSeenAt ? (
            <BlockAge
              timestamp={row.original.mempoolFirstSeenAt}
              mempoolFirstSeen
            />
          ) : row.original.timestamp ? (
            <BlockAge timestamp={row.original.timestamp} />
          ) : (
            "—"
          ),
      },
    ],
    [
      search.hash,
      search.confirmations,
      unconfirmed,
      search.block_height,
      search.order,
      update,
    ],
  );
  const table = useReactTable({
    data: rows,
    columns,
    manualFiltering: true,
    manualSorting: true,
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.hash,
  });
  const filters = [
    {
      key: "confirmations" as const,
      label: "Status",
      value:
        search.confirmations && (unconfirmed ? "Unconfirmed" : "Confirmed"),
    },
    { key: "hash" as const, label: "Hash", value: search.hash },
    {
      key: "block_height" as const,
      label: "Block",
      value: search.block_height,
    },
    {
      key: "transaction_type" as const,
      label: "Type",
      value:
        selectedTypes(search.transaction_type).map(getTxTypeLabel).join(", ") ||
        undefined,
    },
    {
      key: "coinjoin" as const,
      label: "CoinJoin",
      value:
        search.coinjoin === undefined
          ? undefined
          : search.coinjoin
            ? "Included"
            : "Excluded",
    },
    {
      key: "multisig" as const,
      label: "Multisig",
      value:
        search.multisig === undefined
          ? undefined
          : search.multisig
            ? "Included"
            : "Excluded",
    },
  ].filter((filter) => filter.value !== undefined);
  const estimated =
    !unconfirmed && filters.every((filter) => filter.key === "confirmations");
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-3xl bg-card p-4 sm:p-6"
    >
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-4 max-sm:[&>h2]:basis-full">
        <TableHeading
          id={titleId}
          label="Transactions"
          count={resultCount}
          countTitle={
            estimated
              ? "Estimated total confirmed transactions."
              : "Matching transactions"
          }
        />
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {filters.map((filter) => (
            <Hint key={filter.key} content={String(filter.value)}>
              <button
                type="button"
                aria-label={`Clear ${filter.label} filter`}
                onClick={() => update({ [filter.key]: undefined })}
                className={toolbarChipClass}
              >
                <span className="truncate">
                  {filter.label}: {filter.value}
                </span>
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            </Hint>
          ))}
          {search.order === "asc" && (
            <button
              type="button"
              aria-label="Reset sort to newest blocks first"
              onClick={() => update({ order: "desc" })}
              className={toolbarChipClass}
            >
              Oldest blocks first
              <X className="size-3 shrink-0" aria-hidden="true" />
            </button>
          )}
          <TableRefresh
            key={refreshKey}
            label="Refresh transactions page"
            {...refreshProps}
          />
          <TableViewToggle
            disabled={multipleTypes}
            disabledReason="Multiple types require infinite scroll."
            {...view}
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <DataTable
          getRowProps={(row) => ({
            "data-arrival": isPendingTransaction(row)
              ? pendingArrivals.has(row.hash)
                ? "pending"
                : undefined
              : arrivals.has(row.hash) || undefined,
          })}
          table={table}
          isFetching={isFetching}
          isEmpty={!rows.length}
          variant="plain"
          growColumn="hash"
          caption={
            unconfirmed
              ? "Transactions waiting for block inclusion."
              : "Output totals include change. Timestamps refer to the containing block."
          }
          skeletonRows={searching ? 1 : search.limit}
          skeletonWidths={[
            "w-24",
            "w-6",
            "w-52",
            "w-24",
            "w-16",
            "w-28",
            "w-20",
          ]}
          emptyMessage={
            isPending
              ? "Loading transactions…"
              : isError
                ? "Transactions unavailable"
                : unconfirmed && !searching
                  ? search.page > 1
                    ? "Mempool changed. Return to the first page."
                    : "No pending transactions."
                  : "No matching transactions."
          }
          className={`${listTableClassName} max-sm:w-max sm:min-w-[920px] [&_th[data-column=blockHeight]]:min-w-24 [&_th[data-column=amount]]:min-w-32 [&_.dash-data-mono]:text-[13px] [&_.dash-data-mono]:leading-5 [&_[data-column]:not([data-column=blockHeight]):not([data-column=status]):not([data-column=hash]):not([data-column=type])]:text-right`}
        />
      </div>
      {loadMore && (
        <LoadMore
          {...loadMore}
          errorMessage="Could not load more transactions."
        />
      )}
      {pagination && (
        <Pagination
          page={search.page}
          {...pagination}
          pageSize={search.limit}
          align="end"
          onPageChange={(page) => update({ page, view: "pagination" })}
          onPageSizeChange={(limit) => update({ limit })}
        />
      )}
    </section>
  );
}
