import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { LoaderCircle, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Hint } from "@/components/ui/tooltip";
import {
  blockLookupQueryOptions,
  blocksInfiniteQueryOptions,
  blocksQueryOptions,
} from "@/lib/api/blocks";
import { homeBlocksQueryOptions, homeChainQueryOptions } from "@/lib/home";
import type { PageSize } from "@/lib/pagination";
import { appStore } from "@/lib/store";
import {
  type TableViewMode,
  useTableViewMode,
} from "@/lib/use-table-view-mode";
import { BlocksOverview } from "@/themes/dash/components/blocks-overview";
import { BlocksTable } from "@/themes/dash/components/blocks-table";
import { LoadMore } from "@/themes/dash/components/load-more";
import { Pagination } from "@/themes/dash/components/pagination";
import { BlockTip, TableHeading } from "@/themes/dash/components/table-heading";
import {
  newRowHashes,
  refreshListHead,
  TableRefresh,
} from "@/themes/dash/components/table-refresh";
import { TableViewToggle } from "@/themes/dash/components/table-view-toggle";

export default function BlocksListPage({
  page,
  limit,
  superblock,
  view,
  order,
  height,
  hash,
}: {
  page: number;
  limit: PageSize;
  superblock?: boolean;
  view?: TableViewMode;
  order: "asc" | "desc";
  height?: string;
  hash?: string;
}) {
  const network = useStore(appStore, (state) => state.network);
  const chain = useQuery({
    ...homeChainQueryOptions(network),
    refetchInterval: false,
  });
  const hydrated = useHydrated();
  const queryClient = useQueryClient();
  const navigate = useNavigate({ from: "/blocks/" });
  const titleId = useId();
  const [arrivals, setArrivals] = useState<Set<string>>(new Set());
  const [storedMode, setStoredMode] = useTableViewMode("dash-blocks");
  const mode = view ?? (page > 1 ? "pagination" : storedMode);
  const isInfinite = mode === "infinite";
  const lookup = hash ?? height;
  const filteredQuery = useQuery({
    ...blockLookupQueryOptions({ network, value: lookup ?? "" }),
    enabled: lookup !== undefined,
  });
  const infiniteOptions = blocksInfiniteQueryOptions({
    network,
    limit,
    order,
    superblock,
  });
  const pagedQuery = useQuery({
    ...blocksQueryOptions({ network, page, limit, order, superblock }),
    enabled: !isInfinite && lookup === undefined,
    placeholderData: (previous, previousQuery) => {
      if (
        previous &&
        previousQuery?.queryKey[1] === network &&
        previousQuery.queryKey.at(-1) === (superblock ?? null)
      )
        return previous;
      const cached = queryClient.getQueryData(infiniteOptions.queryKey)
        ?.pages[0];
      return cached
        ? { ...cached, resultSet: cached.resultSet.slice(0, limit) }
        : undefined;
    },
  });
  const infiniteQuery = useInfiniteQuery({
    ...infiniteOptions,
    enabled: isInfinite && lookup === undefined,
    placeholderData: (previous, previousQuery) => {
      if (
        previous &&
        previousQuery?.queryKey[1] === network &&
        previousQuery.queryKey.at(-1) === (superblock ?? null)
      )
        return previous;
      return pagedQuery.data
        ? { pages: [pagedQuery.data], pageParams: [1] }
        : undefined;
    },
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const blocks = useMemo(() => {
    if (lookup !== undefined) {
      const block = filteredQuery.data;
      return block &&
        (height === undefined || block.height === Number(height)) &&
        (superblock === undefined || Boolean(block.superblock) === superblock)
        ? [block]
        : [];
    }
    if (!isInfinite) return pagedQuery.data?.resultSet ?? [];
    const seen = new Set<string>();
    return (
      infiniteQuery.data?.pages.flatMap((batch) => batch.resultSet) ?? []
    ).filter((block) => {
      if (seen.has(block.hash)) return false;
      seen.add(block.hash);
      return true;
    });
  }, [
    lookup,
    filteredQuery.data,
    height,
    superblock,
    isInfinite,
    pagedQuery.data,
    infiniteQuery.data,
  ]);
  const query =
    lookup !== undefined
      ? filteredQuery
      : isInfinite
        ? infiniteQuery
        : pagedQuery;
  const tableFailed =
    query.isError &&
    !(lookup === undefined && isInfinite && infiniteQuery.isFetchNextPageError);
  const isFetching = hydrated && query.isFetching;
  const hasNextPage = pagedQuery.data?.resultSet.length === limit;

  const changeMode = (next: TableViewMode) => {
    setStoredMode(next);
    void navigate({
      search: { page: 1, limit, superblock, order, view: next, height, hash },
      resetScroll: false,
    });
  };

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8 sm:pt-8">
      <BlocksOverview network={network} />
      <section
        aria-labelledby={titleId}
        className="min-w-0 rounded-3xl bg-card p-4 sm:p-6"
      >
        <div className="relative mb-4 flex flex-wrap items-center justify-between gap-4 max-sm:[&>h2]:basis-full">
          <TableHeading
            id={titleId}
            label={superblock ? "Superblocks" : "Blocks"}
            count={
              query.isPlaceholderData
                ? undefined
                : lookup !== undefined
                  ? filteredQuery.isSuccess
                    ? blocks.length
                    : undefined
                  : !superblock
                    ? undefined
                    : (isInfinite
                        ? infiniteQuery.data?.pages[0]
                        : pagedQuery.data
                      )?.pagination.total
            }
          >
            {lookup === undefined && superblock == null && (
              <BlockTip
                height={
                  order === "desc" &&
                  (isInfinite || page === 1) &&
                  !query.isPlaceholderData &&
                  blocks[0]
                    ? blocks[0].height
                    : chain.data?.latestHeight
                }
                estimate={
                  (isInfinite ? infiniteQuery.data?.pages[0] : pagedQuery.data)
                    ?.pagination.total
                }
              />
            )}
            <LoaderCircle
              aria-hidden="true"
              className={`size-3.5 motion-safe:animate-spin ${isFetching ? "" : "invisible"}`}
            />
          </TableHeading>
          <div className="order-3 flex min-w-0 basis-full flex-wrap items-center gap-2 empty:hidden sm:order-none sm:flex-1 sm:basis-auto sm:justify-end sm:empty:flex">
            {order === "asc" && (
              <button
                type="button"
                aria-label="Reset height sorting"
                onClick={() =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      page: 1,
                      order: "desc",
                    }),
                    resetScroll: false,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-action-subtle px-3 py-1 text-xs text-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                Sort: Height · Ascending
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            )}
            {(["height", "hash"] as const).map((kind) => {
              const value = kind === "height" ? height : hash;
              return (
                value !== undefined && (
                  <Hint key={kind} content={value}>
                    <button
                      type="button"
                      aria-label={`Clear ${kind} filter`}
                      onClick={() =>
                        void navigate({
                          search: (previous) => ({
                            ...previous,
                            page: 1,
                            [kind]: undefined,
                          }),
                          resetScroll: false,
                        })
                      }
                      className="inline-flex max-w-full sm:max-w-64 items-center gap-2 rounded-lg bg-action-subtle px-3 py-1 text-xs text-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="truncate">
                        {kind === "height" ? "Height" : "Block Hash"}: {value}
                      </span>
                      <X className="size-3 shrink-0" aria-hidden="true" />
                    </button>
                  </Hint>
                )
              );
            })}
            {(lookup !== undefined || order === "asc") && (
              <button
                type="button"
                aria-label="Clear all filters and sorting"
                onClick={() =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      page: 1,
                      height: undefined,
                      hash: undefined,
                      order: "desc",
                    }),
                    resetScroll: false,
                  })
                }
                className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                Clear
              </button>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <TableRefresh
              label="Refresh blocks page"
              failedQuery={tableFailed}
              key={JSON.stringify([infiniteOptions.queryKey, mode, page])}
              live={
                lookup === undefined &&
                order === "desc" &&
                (isInfinite || page === 1)
              }
              busy={query.isFetching || query.isPlaceholderData}
              onRefresh={async (canApply, manual) => {
                const refreshTable = async () => {
                  if (lookup !== undefined || tableFailed) {
                    await query.refetch({ throwOnError: true });
                    return;
                  }
                  const before = (
                    isInfinite ? infiniteQuery.data?.pages[0] : pagedQuery.data
                  )?.resultSet;
                  const updated = isInfinite
                    ? await refreshListHead(
                        queryClient,
                        infiniteOptions.queryKey,
                        () =>
                          queryClient.fetchQuery({
                            ...blocksQueryOptions({
                              network,
                              page: 1,
                              limit,
                              order,
                              superblock,
                            }),
                            staleTime: 0,
                          }),
                        canApply,
                      )
                    : (await pagedQuery.refetch({ throwOnError: true })).data
                        ?.resultSet;
                  if (before && updated && canApply()) {
                    setArrivals(newRowHashes(before, updated));
                  }
                };
                if (!manual) return refreshTable();
                const options = { throwOnError: true, cancelRefetch: false };
                const results = await Promise.allSettled([
                  refreshTable(),
                  queryClient.refetchQueries(
                    {
                      type: "active",
                      exact: true,
                      queryKey: homeBlocksQueryOptions(network).queryKey,
                    },
                    options,
                  ),
                  ...["chainStats", "blockReward", "transactionsStats"].map(
                    (key) =>
                      queryClient.refetchQueries(
                        { type: "active", queryKey: [key, network] },
                        options,
                      ),
                  ),
                ]);
                const failure = results.find(
                  (result) => result.status === "rejected",
                );
                if (failure) throw failure.reason;
              }}
            />
            <TableViewToggle
              value={mode}
              onChange={changeMode}
              className="h-9"
            />
          </div>
        </div>
        <BlocksTable
          arrivals={arrivals}
          blocks={blocks}
          order={order}
          onOrderChange={(next) =>
            void navigate({
              search: {
                page: 1,
                limit,
                superblock,
                view: mode,
                order: next,
                height,
                hash,
              },
              resetScroll: false,
            })
          }
          busy={query.isPending || isFetching}
          skeletonRows={lookup !== undefined ? 1 : isInfinite ? 25 : limit}
          emptyMessage={
            query.isPending
              ? "Loading blocks…"
              : query.isError
                ? "Blocks unavailable"
                : "No blocks found."
          }
        />
        {lookup === undefined &&
          (isInfinite ? (
            infiniteQuery.hasNextPage && (
              <LoadMore
                loading={
                  infiniteQuery.isFetching || infiniteQuery.isPlaceholderData
                }
                failed={infiniteQuery.isError}
                onLoad={infiniteQuery.fetchNextPage}
              />
            )
          ) : (
            <div className="mt-4 overflow-x-auto">
              <Pagination
                align="end"
                page={page}
                hasNextPage={hasNextPage}
                disabled={
                  isFetching ||
                  pagedQuery.isPlaceholderData ||
                  pagedQuery.isError ||
                  !pagedQuery.data
                }
                onPageChange={(next) =>
                  void navigate({
                    search: {
                      page: next,
                      limit,
                      superblock,
                      order,
                      view: mode,
                    },
                    resetScroll: false,
                  })
                }
                pageSize={limit}
                onPageSizeChange={(size) =>
                  void navigate({
                    search: {
                      page: 1,
                      limit: size,
                      superblock,
                      order,
                      view: mode,
                    },
                    resetScroll: false,
                  })
                }
              />
            </div>
          ))}
      </section>
    </main>
  );
}
