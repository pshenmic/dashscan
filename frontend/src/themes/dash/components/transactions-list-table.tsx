import {
  type QueryFilters,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useHydrated, useNavigate } from "@tanstack/react-router";
import {
  type ColumnDef,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ChevronDown, LockKeyhole, X } from "lucide-react";
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { searchQueryOptions } from "@/lib/api/search";
import {
  transactionsInfiniteQueryOptions,
  transactionsQueryOptions,
} from "@/lib/api/transactions";
import type { ApiTransaction } from "@/lib/api/types";
import type { Network } from "@/lib/store";
import { TRANSACTION_TYPES } from "@/lib/transaction-types";
import {
  type TableViewMode,
  useTableViewMode,
} from "@/lib/use-table-view-mode";
import { TableHeading } from "@/themes/dash/components/table-heading";
import {
  newRowHashes,
  refreshListHead,
  TableRefresh,
} from "@/themes/dash/components/table-refresh";
import { TableViewToggle } from "@/themes/dash/components/table-view-toggle";
import { metricBytes, metricNumber } from "@/themes/dash/lib/home-metrics";
import { transactionAmount } from "@/themes/dash/lib/transaction-metrics";
import type { TransactionsListSearch } from "@/themes/dash/pages/transactions-list";
import { BlockAge } from "./block-age";
import { ColumnSearch } from "./column-search";
import { DataTable, listTableClassName } from "./data-table";
import { FormattedAmount } from "./formatted-amount";
import { IdentifierLink } from "./identifier-link";
import { LoadMore } from "./load-more";
import { Pagination } from "./pagination";
import { TransactionTypeBadge } from "./transaction-type-badge";
import { TransactionTypeFilter } from "./transaction-type-filter";

const toolbarChipClass =
  "inline-flex h-9 max-w-48 items-center gap-2 rounded-xl bg-secondary px-3 text-xs text-foreground hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring";

export function TransactionsListTable({
  network,
  search,
}: {
  network: Network;
  search: TransactionsListSearch;
}) {
  const hydrated = useHydrated();
  const navigate = useNavigate({ from: "/transactions/" });
  const titleId = useId();
  const [arrivals, setArrivals] = useState<Set<string>>(new Set());
  const typeTrigger = useRef<HTMLButtonElement>(null);
  const [attributesOpen, setAttributesOpen] = useState(false);
  const queryClient = useQueryClient();
  const statsFilters: QueryFilters = {
    type: "active",
    predicate: ({ queryKey: [resource, chain] }) =>
      chain === network &&
      [
        "chainStats",
        "transactionsBreakdown24h",
        "transactionsStats",
        "chainHistory",
      ].includes(String(resource)),
  };
  const cache = queryClient.getQueryCache();
  const statsFailed = useSyncExternalStore(
    cache.subscribe,
    () =>
      cache
        .findAll(statsFilters)
        .some((entry) => entry.state.status === "error"),
    () => false,
  );
  const [storedMode, setMode] = useTableViewMode("dash-transactions");
  const mode = search.view ?? (search.page > 1 ? "pagination" : storedMode);
  const isInfinite = mode === "infinite";
  const searching = search.hash !== undefined;
  const params = {
    network,
    limit: search.limit,
    order: search.order,
    transactionType: search.transaction_type,
    coinjoin: search.coinjoin,
    multisig: search.multisig,
    blockHeight: search.block_height,
  };
  const infiniteOptions = transactionsInfiniteQueryOptions(params);
  const pagedOptions = transactionsQueryOptions({
    ...params,
    page: search.page,
  });
  const paged = useQuery({
    ...pagedOptions,
    enabled: !searching && !isInfinite,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === network &&
      JSON.stringify(previousQuery.queryKey.slice(5)) ===
        JSON.stringify(pagedOptions.queryKey.slice(5))
        ? previous
        : undefined,
  });
  const infinite = useInfiniteQuery({
    ...infiniteOptions,
    enabled: !searching && isInfinite,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const lookup = useQuery({
    ...searchQueryOptions({ network, query: search.hash ?? "" }),
    enabled: searching,
  });
  const rows = useMemo(() => {
    if (searching) {
      const found = lookup.data?.transaction;
      return found &&
        (search.transaction_type === undefined ||
          found.type === search.transaction_type) &&
        (search.coinjoin === undefined || found.coinjoin === search.coinjoin) &&
        (search.multisig === undefined || found.multisig === search.multisig) &&
        (search.block_height === undefined ||
          found.blockHeight === search.block_height)
        ? [found]
        : [];
    }
    if (!isInfinite) return paged.data?.resultSet ?? [];
    const seen = new Set<string>();
    return (
      infinite.data?.pages.flatMap((batch) => batch.resultSet) ?? []
    ).filter((transaction) => {
      if (seen.has(transaction.hash)) return false;
      seen.add(transaction.hash);
      return true;
    });
  }, [
    searching,
    lookup.data,
    search.transaction_type,
    search.coinjoin,
    search.multisig,
    search.block_height,
    isInfinite,
    paged.data,
    infinite.data,
  ]);
  const update = useCallback(
    (patch: Partial<TransactionsListSearch>) => {
      void navigate({
        search: (previous) => ({ ...previous, page: 1, ...patch }),
        resetScroll: false,
      });
    },
    [navigate],
  );
  const columns = useMemo<ColumnDef<ApiTransaction>[]>(
    () => [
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
          <div className="flex items-center gap-2 max-sm:w-36">
            <div className="min-w-0 flex-1">
              <IdentifierLink
                kind="transaction"
                value={row.original.hash}
                prefix={
                  <img
                    src="/icons/home/transaction.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="size-6 shrink-0"
                  />
                }
              />
            </div>
            <span className="flex size-6 shrink-0 items-center justify-center">
              {row.original.instantLock && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="InstantSend locked"
                      className="rounded-full text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <LockKeyhole className="size-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    InstantSend locked. A masternode quorum has locked the
                    transaction inputs to prevent double-spending.
                  </TooltipContent>
                </Tooltip>
              )}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "type",
        header: () => (
          <TransactionTypeFilter
            value={search.transaction_type}
            onChange={(transaction_type) => update({ transaction_type })}
            trigger={typeTrigger}
          />
        ),
        cell: ({ row }) => <TransactionTypeBadge type={row.original.type} />,
      },
      {
        accessorKey: "blockHeight",
        header: () => (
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
              className="text-brand hover:underline"
            >
              {metricNumber(row.original.blockHeight, 0)}
            </Link>
          ) : (
            "—"
          ),
      },
      {
        id: "attributes",
        header: () => (
          <DropdownMenu
            modal={false}
            open={attributesOpen}
            onOpenChange={setAttributesOpen}
          >
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Filter: Attributes"
                data-active={
                  search.coinjoin !== undefined || search.multisig !== undefined
                }
                className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-action-subtle data-[active=true]:text-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                Attributes
                <ChevronDown className="size-3" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              collisionPadding={8}
              aria-label="Transaction attributes"
              className="w-44 rounded-xl"
            >
              {(
                [
                  ["coinjoin", "CoinJoin", search.coinjoin],
                  ["multisig", "Multisig", search.multisig],
                ] as const
              ).map(([key, label, value]) => (
                <DropdownMenuCheckboxItem
                  key={key}
                  checked={value === true}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(checked) =>
                    update({ [key]: checked ? true : undefined })
                  }
                  className="rounded-md focus:bg-action-subtle focus:text-foreground data-[state=checked]:text-accent"
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
        cell: ({ row }) => {
          const attributes = [
            row.original.coinjoin && "CoinJoin",
            row.original.multisig && "Multisig",
          ].filter(Boolean);
          return attributes.length ? (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              {attributes.map((attribute) => (
                <span
                  key={String(attribute)}
                  className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground"
                >
                  {attribute}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          );
        },
      },
      {
        accessorKey: "size",
        header: "Size",
        cell: ({ row }) => metricBytes(row.original.size),
      },
      {
        accessorKey: "amount",
        header: () => (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
              >
                Output total (DASH)
              </button>
            </TooltipTrigger>
            <TooltipContent>
              Sum of all outputs, including change. This is not the transaction
              fee.
            </TooltipContent>
          </Tooltip>
        ),
        cell: ({ row }) => (
          <FormattedAmount
            value={transactionAmount(row.original.amount).replace(/ DASH$/, "")}
          />
        ),
      },
      {
        accessorKey: "confirmations",
        header: "Confirmations",
        cell: ({ row }) => metricNumber(row.original.confirmations, 0),
      },
      {
        accessorKey: "timestamp",
        header: "Timestamp",
        cell: ({ row }) =>
          row.original.timestamp ? (
            <BlockAge timestamp={row.original.timestamp} />
          ) : (
            "—"
          ),
      },
    ],
    [
      search.hash,
      search.block_height,
      search.order,
      search.transaction_type,
      search.coinjoin,
      search.multisig,
      attributesOpen,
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
  const query = searching ? lookup : isInfinite ? infinite : paged;
  const tableFailed =
    query.isError &&
    !(isInfinite && !searching && infinite.isFetchNextPageError);
  const isFetching = hydrated && query.isFetching;
  const hasNextPage = paged.data?.resultSet.length === search.limit;
  const changeMode = (next: TableViewMode) => {
    if (
      next === "infinite" &&
      !queryClient.getQueryData(infiniteOptions.queryKey) &&
      !paged.isPlaceholderData &&
      paged.data?.pagination.page === 1
    )
      queryClient.setQueryData(infiniteOptions.queryKey, {
        pages: [paged.data],
        pageParams: [1],
      });
    if (
      next === "pagination" &&
      !queryClient.getQueryData(
        transactionsQueryOptions({ ...params, page: 1 }).queryKey,
      ) &&
      infinite.data?.pages[0]
    )
      queryClient.setQueryData(
        transactionsQueryOptions({ ...params, page: 1 }).queryKey,
        infinite.data.pages[0],
      );
    setMode(next);
    update({ view: next });
  };
  const filters = [
    { key: "hash" as const, label: "Hash", value: search.hash },
    {
      key: "block_height" as const,
      label: "Block",
      value: search.block_height,
    },
    {
      key: "transaction_type" as const,
      label: "Type",
      value: TRANSACTION_TYPES.find(
        (type) => type.name === search.transaction_type,
      )?.label,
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
  const resultPage = isInfinite ? infinite.data?.pages[0] : paged.data;
  const resultCount = searching
    ? lookup.isSuccess
      ? rows.length
      : undefined
    : resultPage?.pagination.total;
  const estimated = filters.length === 0;
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-3xl bg-card p-4 sm:p-6"
    >
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-4 max-sm:[&>h2]:basis-full">
        <TableHeading
          id={titleId}
          label="Transactions"
          count={query.isPlaceholderData ? undefined : resultCount}
          countTitle={
            estimated
              ? "Estimated total indexed transactions"
              : "Matching transactions"
          }
        />
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {filters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              title={String(filter.value)}
              aria-label={`Clear ${filter.label} filter`}
              onClick={() => update({ [filter.key]: undefined })}
              className={toolbarChipClass}
            >
              <span className="truncate">
                {filter.label}: {filter.value}
              </span>
              <X className="size-3 shrink-0" aria-hidden="true" />
            </button>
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
            label="Refresh transactions page"
            failedQuery={tableFailed || statsFailed}
            key={JSON.stringify([infiniteOptions.queryKey, mode, search.page])}
            live={
              !searching &&
              search.order === "desc" &&
              search.block_height === undefined &&
              (isInfinite || search.page === 1)
            }
            busy={query.isFetching || query.isPlaceholderData}
            onRefresh={async (canApply, manual) => {
              const refreshTable = async () => {
                if (searching || tableFailed) {
                  await query.refetch({ throwOnError: true });
                  return;
                }
                const before = (
                  isInfinite ? infinite.data?.pages[0] : paged.data
                )?.resultSet;
                const updated = isInfinite
                  ? await refreshListHead(
                      queryClient,
                      infiniteOptions.queryKey,
                      () =>
                        queryClient.fetchQuery({
                          ...transactionsQueryOptions({ ...params, page: 1 }),
                          staleTime: 0,
                        }),
                      canApply,
                    )
                  : (await paged.refetch({ throwOnError: true })).data
                      ?.resultSet;
                if (before && updated && canApply()) {
                  setArrivals(newRowHashes(before, updated));
                }
              };
              if (!manual) return refreshTable();
              const results = await Promise.allSettled([
                refreshTable(),
                queryClient.refetchQueries(statsFilters, {
                  throwOnError: true,
                  cancelRefetch: false,
                }),
              ]);
              for (const result of results) {
                if (result.status === "rejected") throw result.reason;
              }
            }}
          />
          <TableViewToggle value={mode} onChange={changeMode} className="h-9" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <DataTable
          getRowProps={(row) => ({
            "data-arrival": arrivals.has(row.hash) || undefined,
          })}
          table={table}
          isFetching={query.isPending || isFetching}
          isEmpty={!rows.length}
          variant="plain"
          growColumn="hash"
          caption="Indexed transactions, ordered by block height. Output totals include change; timestamps come from containing blocks."
          skeletonRows={searching ? 1 : search.limit}
          skeletonWidths={[
            "w-52",
            "w-24",
            "w-24",
            "w-24",
            "w-16",
            "w-28",
            "w-16",
            "w-20",
          ]}
          emptyMessage={
            query.isPending
              ? "Loading transactions…"
              : query.isError
                ? "Transactions unavailable"
                : "No matching transactions."
          }
          className={`${listTableClassName} max-sm:w-max sm:min-w-[1120px] [&_.dash-data-mono]:text-[13px] [&_.dash-data-mono]:leading-5 [&_[data-column]:not([data-column=hash]):not([data-column=type]):not([data-column=attributes])]:text-right`}
        />
      </div>
      {!searching && isInfinite && infinite.hasNextPage && (
        <LoadMore
          loading={infinite.isFetching || infinite.isPlaceholderData}
          failed={infinite.isFetchNextPageError}
          onLoad={infinite.fetchNextPage}
          errorMessage="Could not load more transactions."
        />
      )}
      {!searching && !isInfinite && (
        <Pagination
          page={search.page}
          hasNextPage={hasNextPage}
          disabled={
            isFetching ||
            paged.isPlaceholderData ||
            paged.isError ||
            !paged.data
          }
          pageSize={search.limit}
          align="end"
          onPageChange={(page) => update({ page, view: "pagination" })}
          onPageSizeChange={(limit) => update({ limit })}
        />
      )}
    </section>
  );
}
