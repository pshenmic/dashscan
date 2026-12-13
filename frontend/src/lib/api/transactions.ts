import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { nextPageByHash } from "@/lib/pagination";
import type { Network } from "@/lib/store";
import type {
  TransactionTypeFilter,
  TypeSelection,
} from "@/lib/transaction-types";
import { apiFetch, CLIENT_API_TIMEOUT_MS, getBaseUrl } from "./client";
import type {
  ApiTransaction,
  PaginatedResponse,
  PaginationParams,
} from "./types";

export {
  TRANSACTION_TYPE_VALUES,
  type TransactionTypeFilter,
} from "@/lib/transaction-types";

interface TransactionsFilterParams {
  unconfirmed?: boolean;
  transactionType?: TypeSelection;
  coinjoin?: boolean;
  multisig?: boolean;
  blockHeight?: number;
}

interface FetchTransactionsInput
  extends PaginationParams,
    TransactionsFilterParams {
  network: Network;
}

function applyTxFilters(url: URL, params: TransactionsFilterParams) {
  if (typeof params.transactionType === "string") {
    url.searchParams.set("transaction_type", params.transactionType);
  }
  if (params.coinjoin !== undefined) {
    url.searchParams.set("coinjoin", String(params.coinjoin));
  }
  if (params.multisig !== undefined) {
    url.searchParams.set("multisig", String(params.multisig));
  }
  if (params.blockHeight !== undefined) {
    url.searchParams.set("block_height", String(params.blockHeight));
  }
}

interface TypeStream {
  type: TransactionTypeFilter;
  page: number;
  rows: ApiTransaction[];
  total: number;
}

interface TransactionsPage extends PaginatedResponse<ApiTransaction> {
  streams?: TypeStream[];
}

async function mergeTransactionTypes(
  params: FetchTransactionsInput,
  streams: TypeStream[],
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<TransactionsPage> {
  const limit = params.limit ?? 25;
  const batches = streams.map((stream) => ({
    ...stream,
    rows: [...stream.rows],
  }));
  async function refill(stream: TypeStream) {
    if (
      stream.rows.length ||
      (stream.page > 0 && stream.page * limit >= stream.total)
    )
      return;
    const page = stream.page + 1;
    const batch = await getTransactions(
      { ...params, page, limit, transactionType: stream.type },
      signal,
      timeoutMs,
    );
    stream.page = page;
    stream.rows = batch.resultSet;
    stream.total = Math.max(0, batch.pagination.total);
  }
  const pending = batches.filter((batch) => !batch.rows.length);
  const concurrency = 4;
  for (let index = 0; index < pending.length; index += concurrency) {
    await Promise.all(pending.slice(index, index + concurrency).map(refill));
  }
  const direction = params.order === "asc" ? 1 : -1;
  const resultSet: ApiTransaction[] = [];
  while (resultSet.length < limit) {
    let first: TypeStream | undefined;
    for (const batch of batches) {
      if (!batch.rows.length) continue;
      const height = batch.rows[0].blockHeight;
      const current = first?.rows[0].blockHeight;
      if (
        !first ||
        direction * ((height ?? 0) - (current ?? 0)) < 0 ||
        (height === current && batch.type === "COINBASE")
      )
        first = batch;
    }
    if (!first) break;
    resultSet.push(first.rows[0]);
    first.rows.shift();
    if (resultSet.length < limit && !first.rows.length) await refill(first);
  }
  const total = batches.reduce((sum, batch) => sum + batch.total, 0);
  return {
    resultSet,
    pagination: { page: params.page ?? 1, limit, total },
    streams: batches,
  };
}

async function getTransactions(
  params: FetchTransactionsInput,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<TransactionsPage> {
  if (!params.unconfirmed && Array.isArray(params.transactionType)) {
    return mergeTransactionTypes(
      params,
      params.transactionType.map((type) => ({
        type,
        page: 0,
        rows: [],
        total: 0,
      })),
      signal,
      timeoutMs,
    );
  }
  const url = new URL(
    params.unconfirmed ? "/transactions/mempool" : "/transactions",
    getBaseUrl(params.network),
  );
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);
  if (!params.unconfirmed) applyTxFilters(url, params);

  const response = await apiFetch(url, { signal, timeoutMs });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  const data: PaginatedResponse<ApiTransaction> = await response.json();
  if (!params.unconfirmed) return data;
  const { page, limit, total } = data.pagination;
  return {
    resultSet: data.resultSet,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: Math.max(0, Number(total)),
    },
  };
}

export function transactionsQueryOptions(params: FetchTransactionsInput) {
  return queryOptions({
    queryKey: [
      params.unconfirmed ? "mempool" : "transactions",
      params.network,
      params.page,
      params.limit,
      params.order,
      params.transactionType ?? null,
      params.coinjoin ?? null,
      params.multisig ?? null,
      params.blockHeight ?? null,
    ],
    queryFn: ({ signal }) => getTransactions(params, signal),
  });
}

interface InfiniteTransactionsInput extends TransactionsFilterParams {
  network: Network;
  limit?: number;
  order?: "asc" | "desc";
}

export function transactionsInfiniteQueryOptions(
  params: InfiniteTransactionsInput,
) {
  const limit = params.limit ?? 25;
  const order = params.order ?? "desc";
  return infiniteQueryOptions({
    queryKey: [
      params.unconfirmed ? "mempool-infinite" : "transactions-infinite",
      params.network,
      limit,
      order,
      params.transactionType ?? null,
      params.coinjoin ?? null,
      params.multisig ?? null,
      params.blockHeight ?? null,
    ],
    queryFn: ({ pageParam, signal }) =>
      typeof pageParam === "number"
        ? getTransactions({ ...params, page: pageParam, limit, order }, signal)
        : mergeTransactionTypes(
            { ...params, limit, order, page: pageParam.page },
            pageParam.streams,
            signal,
          ),
    initialPageParam: 1 as number | { page: number; streams: TypeStream[] },
    getNextPageParam: (last, pages, cursor) => {
      const { page, total } = last.pagination;
      if (last.streams)
        return last.resultSet.length &&
          last.streams.some(
            (stream) =>
              stream.rows.length || stream.page * limit < stream.total,
          )
          ? { page: page + 1, streams: last.streams }
          : undefined;
      return typeof cursor !== "number" ||
        (params.unconfirmed && page * limit >= total)
        ? undefined
        : nextPageByHash(limit)(last, pages, cursor);
    },
  });
}

interface FetchTransactionInput {
  network: Network;
  hash: string;
}

export function blockTransactionsQueryOptions(
  network: Network,
  block: { height: number; hash: string },
  page: number,
  limit: number,
) {
  return infiniteQueryOptions({
    queryKey: ["block-transactions", network, block.hash, page, limit],
    initialPageParam: page,
    queryFn: ({ pageParam, signal }) =>
      getTransactions(
        {
          network,
          blockHeight: block.height,
          page: pageParam,
          limit,
          order: "asc",
        },
        signal,
        CLIENT_API_TIMEOUT_MS,
      ),
    getNextPageParam: nextPageByHash(limit),
  });
}

export class TransactionNotFoundError extends Error {
  constructor() {
    super("Transaction not found");
  }
}

async function getTransaction(
  params: FetchTransactionInput,
  signal?: AbortSignal,
) {
  const url = new URL(
    `/transaction/${params.hash}`,
    getBaseUrl(params.network),
  );
  const response = await apiFetch(url, { signal });
  if (response.status === 404) throw new TransactionNotFoundError();
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiTransaction>;
}

export function transactionQueryOptions(params: FetchTransactionInput) {
  return queryOptions({
    queryKey: ["transaction", params.network, params.hash],
    queryFn: ({ signal }) => getTransaction(params, signal),
  });
}

export function transactionLookupOptions(params: FetchTransactionInput) {
  return queryOptions({
    queryKey: ["transactionLookup", params.network, params.hash],
    queryFn: async ({ signal }) => {
      try {
        return await getTransaction(params, signal);
      } catch (error) {
        if (error instanceof TransactionNotFoundError) return null;
        throw error;
      }
    },
  });
}

interface FetchTransactionsByHeightInput extends PaginationParams {
  network: Network;
  height: number;
}

async function getTransactionsByHeight(
  params: FetchTransactionsByHeightInput,
): Promise<PaginatedResponse<ApiTransaction>> {
  const emptyResult: PaginatedResponse<ApiTransaction> = {
    resultSet: [],
    pagination: { page: params.page ?? 1, limit: params.limit ?? 10, total: 0 },
  };
  try {
    const url = new URL(
      `/transactions/height/${params.height}`,
      getBaseUrl(params.network),
    );
    if (params.page !== undefined)
      url.searchParams.set("page", String(params.page));
    if (params.limit !== undefined)
      url.searchParams.set("limit", String(params.limit));
    if (params.order !== undefined) url.searchParams.set("order", params.order);

    const response = await apiFetch(url);
    if (!response.ok) return emptyResult;
    return response.json() as Promise<PaginatedResponse<ApiTransaction>>;
  } catch {
    return emptyResult;
  }
}

export function transactionsByHeightQueryOptions(
  params: FetchTransactionsByHeightInput,
) {
  return queryOptions({
    queryKey: [
      "transactionsByHeight",
      params.network,
      params.height,
      params.page,
      params.limit,
      params.order,
    ],
    queryFn: () => getTransactionsByHeight(params),
  });
}
