import {
  type QueryFilters,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  transactionLookupOptions,
  transactionsInfiniteQueryOptions,
  transactionsQueryOptions,
} from "@/lib/api/transactions";
import type { ApiTransaction } from "@/lib/api/types";
import { getPageCount } from "@/lib/pagination";
import type { Network } from "@/lib/store";
import { selectedTypes } from "@/lib/transaction-types";
import {
  type TableViewMode,
  useTableViewMode,
} from "@/lib/use-table-view-mode";
import { newRowHashes, refreshListHead } from "../components/table-refresh";
import { refreshMempool } from "../lib/refresh-mempool";
import { isPendingTransaction } from "../lib/transaction-detail";
import { pendingPreviewOptions } from "../lib/transaction-metrics";
import type { TransactionsListSearch } from "../pages/transactions-list";

export type TransactionRow = ApiTransaction & { mempoolFirstSeenAt?: string };

export function useTransactionsList(
  network: Network,
  search: TransactionsListSearch,
) {
  const hydrated = useHydrated();
  const navigate = useNavigate({ from: "/transactions/" });
  const [arrivals, setArrivals] = useState<Set<string>>(new Set());
  const [pendingArrivals, setPendingArrivals] = useState<Set<string>>(
    new Set(),
  );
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
  const unconfirmed = search.confirmations === "unconfirmed";
  const streamMode = isInfinite || (unconfirmed && search.page === 1);
  const params = {
    network,
    unconfirmed,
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
    enabled: !searching && !streamMode,
    ...(unconfirmed && { staleTime: 0 }),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[0] === pagedOptions.queryKey[0] &&
      previousQuery?.queryKey[1] === network &&
      JSON.stringify(previousQuery.queryKey.slice(3)) ===
        JSON.stringify(pagedOptions.queryKey.slice(3))
        ? previous
        : undefined,
  });
  const infinite = useInfiniteQuery({
    ...infiniteOptions,
    enabled: !searching && streamMode,
    staleTime: unconfirmed ? 30_000 : Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const resultPage = streamMode ? infinite.data?.pages[0] : paged.data;
  useEffect(() => {
    if (!unconfirmed || streamMode || searching || !paged.dataUpdatedAt) return;
    void queryClient.invalidateQueries({
      queryKey: transactionsInfiniteQueryOptions({
        network,
        limit: search.limit,
        order: search.order,
        unconfirmed: true,
      }).queryKey,
      exact: true,
      refetchType: "none",
    });
  }, [
    network,
    paged.dataUpdatedAt,
    queryClient,
    search.limit,
    search.order,
    searching,
    streamMode,
    unconfirmed,
  ]);
  const lookup = useQuery({
    ...transactionLookupOptions({ network, hash: search.hash ?? "" }),
    enabled: searching,
  });
  const preview = pendingPreviewOptions(network, { ...search, view: mode });
  const mempool = useQuery(preview);
  const firstSeen = useRef(new Map<string, string>());
  useEffect(() => {
    if (!mempool.data) return;
    const observedAt = new Date(mempool.dataUpdatedAt).toISOString();
    firstSeen.current = new Map(
      mempool.data.resultSet.map(({ hash }) => [
        hash,
        firstSeen.current.get(hash) ?? observedAt,
      ]),
    );
  }, [mempool.data, mempool.dataUpdatedAt]);
  const pendingRows =
    preview.enabled && !mempool.isError ? mempool.data?.resultSet : undefined;
  const rows = useMemo<TransactionRow[]>(() => {
    if (searching) {
      const found = lookup.data;
      return found &&
        (!search.confirmations ||
          isPendingTransaction(found) === unconfirmed) &&
        (search.transaction_type === undefined ||
          selectedTypes(search.transaction_type).some(
            (type) => found.type === type,
          )) &&
        (search.coinjoin === undefined || found.coinjoin === search.coinjoin) &&
        (search.multisig === undefined || found.multisig === search.multisig) &&
        (search.block_height === undefined ||
          found.blockHeight === search.block_height)
        ? [found]
        : [];
    }
    const seen = new Set<string>();
    const unique = (transaction: ApiTransaction) => {
      if (seen.has(transaction.hash)) return false;
      seen.add(transaction.hash);
      return true;
    };
    const records = (
      isInfinite
        ? (infinite.data?.pages.flatMap((batch) => batch.resultSet) ?? [])
        : (resultPage?.resultSet ?? [])
    ).filter(unique);
    if (!pendingRows?.length || !records.length) return records;
    const updatedAt = new Date(mempool.dataUpdatedAt).toISOString();
    const pending = pendingRows.filter(unique).map((transaction) => ({
      ...transaction,
      mempoolFirstSeenAt: firstSeen.current.get(transaction.hash) ?? updatedAt,
    }));
    pending.sort((left, right) =>
      right.mempoolFirstSeenAt.localeCompare(left.mempoolFirstSeenAt),
    );
    return [...pending, ...records];
  }, [
    searching,
    search.confirmations,
    unconfirmed,
    lookup.data,
    search.transaction_type,
    search.coinjoin,
    search.multisig,
    search.block_height,
    isInfinite,
    resultPage,
    infinite.data,
    pendingRows,
    mempool.dataUpdatedAt,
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
  const query = searching ? lookup : streamMode ? infinite : paged;
  const tableFailed =
    query.isError &&
    !(streamMode && !searching && infinite.isFetchNextPageError);
  const isFetching = hydrated && query.isFetching;
  const changeMode = (next: TableViewMode) => {
    if (
      !unconfirmed &&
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
      !unconfirmed &&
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
  const resultCount = searching
    ? lookup.isSuccess
      ? rows.length
      : undefined
    : unconfirmed && search.page > 1 && !rows.length
      ? undefined
      : resultPage?.pagination.total;

  const refresh = async (canApply: () => boolean, manual: boolean) => {
    const refreshTable = async () => {
      if (searching || tableFailed) {
        await query.refetch({ throwOnError: true });
        return;
      }
      const before = resultPage?.resultSet;
      const updated = !streamMode
        ? (await paged.refetch({ throwOnError: true })).data?.resultSet
        : unconfirmed
          ? await refreshMempool(
              queryClient,
              infiniteOptions.queryKey,
              params,
              canApply,
            )
          : await refreshListHead(
              queryClient,
              infiniteOptions.queryKey,
              () =>
                queryClient.fetchQuery({
                  ...transactionsQueryOptions({ ...params, page: 1 }),
                  staleTime: 0,
                }),
              canApply,
            );
      if (before && updated && canApply()) {
        setArrivals(newRowHashes(before, updated));
      }
    };
    const requests: Promise<unknown>[] = [refreshTable()];
    if (preview.enabled) {
      requests.push(
        mempool.refetch({ throwOnError: true }).then(({ data }) => {
          if (pendingRows && data && canApply()) {
            setPendingArrivals(newRowHashes(pendingRows, data.resultSet));
          }
        }),
      );
    }
    if (manual)
      requests.push(
        queryClient.refetchQueries(statsFilters, {
          throwOnError: true,
          cancelRefetch: false,
        }),
      );
    const results = await Promise.allSettled(requests);
    for (const result of results) {
      if (result.status === "rejected") throw result.reason;
    }
  };

  return {
    rows,
    arrivals,
    pendingArrivals: unconfirmed ? arrivals : pendingArrivals,
    update,
    view: { value: mode, onChange: changeMode },
    isPending: query.isPending,
    isError: query.isError,
    isFetching: query.isPending || isFetching,
    loadMore:
      !searching && isInfinite && infinite.hasNextPage
        ? {
            loading: infinite.isFetching || infinite.isPlaceholderData,
            failed: infinite.isFetchNextPageError,
            onLoad: infinite.fetchNextPage,
          }
        : undefined,
    pagination:
      !searching && !isInfinite
        ? {
            pageCount:
              unconfirmed && resultPage
                ? Math.max(1, getPageCount(resultPage.pagination))
                : undefined,
            hasNextPage: unconfirmed
              ? undefined
              : paged.data?.resultSet.length === search.limit,
            disabled:
              isFetching ||
              query.isPlaceholderData ||
              query.isError ||
              !resultPage,
          }
        : undefined,
    resultCount: query.isPlaceholderData ? undefined : resultCount,
    refreshKey: JSON.stringify([
      infiniteOptions.queryKey,
      mode,
      search.page,
      search.hash,
    ]),
    refreshProps: {
      failedQuery:
        tableFailed || statsFailed || (preview.enabled && mempool.isError),
      live: searching
        ? !!lookup.data && isPendingTransaction(lookup.data)
        : search.order === "desc" &&
          search.block_height === undefined &&
          (isInfinite || search.page === 1),
      busy:
        query.isFetching ||
        query.isPlaceholderData ||
        (preview.enabled && mempool.isFetching),
      onRefresh: refresh,
    },
  };
}
