import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import type { Network } from "@/lib/store";
import type { TransactionTypeFilter } from "@/lib/transaction-types";
import { apiFetch, getBaseUrl } from "./client";
import type {
  ApiAddress,
  ApiAddressActivityEntry,
  ApiAddressBalancePoint,
  ApiAddressDetail,
  ApiRichListResponse,
  ApiTransaction,
  ApiUtxoEntry,
  PaginatedResponse,
  PaginationParams,
} from "./types";

interface FetchAddressesInput extends PaginationParams {
  network: Network;
}

export async function getAddresses(
  params: FetchAddressesInput,
  signal?: AbortSignal,
) {
  const url = new URL("/addresses", getBaseUrl(params.network));
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);

  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<PaginatedResponse<ApiAddress>>;
}

export const fetchAddresses = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressesInput) => input)
  .handler(({ data }) => getAddresses(data));

export function addressesQueryOptions(params: FetchAddressesInput) {
  return queryOptions({
    queryKey: [
      "addresses",
      params.network,
      params.page,
      params.limit,
      params.order,
    ],
    queryFn: () => getAddresses(params),
  });
}

interface FetchAddressInput {
  network: Network;
  address: string;
}

export function addressesInfoQueryOptions(params: {
  network: Network;
  addresses: string[];
}) {
  return queryOptions({
    queryKey: ["addresses-info", params.network, params.addresses],
    enabled: params.addresses.length > 0,
    queryFn: ({ signal }) => getAddressesInfo(params, signal),
  });
}

export class AddressNotFoundError extends Error {
  constructor() {
    super("Address not found");
  }
}

export async function getAddressesInfo(
  params: {
    network: Network;
    addresses: string[];
  },
  signal?: AbortSignal,
) {
  const url = new URL("/addresses/info", getBaseUrl(params.network));
  url.searchParams.set("addresses", params.addresses.join(","));
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<
    {
      address: string | null;
      balance: string | null;
      txCount: number | null;
    }[]
  >;
}

export async function lookupAddress(
  params: FetchAddressInput,
  signal?: AbortSignal,
) {
  const url = new URL(`/address/${params.address}`, getBaseUrl(params.network));
  const response = await apiFetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiAddressDetail>;
}

export function addressLookupQueryOptions(network: Network, address?: string) {
  return queryOptions({
    queryKey: ["address-lookup", network, address],
    queryFn: ({ signal }) =>
      address ? lookupAddress({ network, address }, signal) : null,
    enabled: !!address,
  });
}

async function getAddress(params: FetchAddressInput, signal?: AbortSignal) {
  const result = await lookupAddress(params, signal);
  if (!result) throw new AddressNotFoundError();
  return result;
}

export const fetchAddress = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressInput) => input)
  .handler(({ data }) => getAddress(data));

export function addressQueryOptions(params: FetchAddressInput) {
  return queryOptions({
    queryKey: ["address", params.network, params.address],
    queryFn: ({ signal }) => getAddress(params, signal),
  });
}

interface FetchAddressTransactionsInput
  extends PaginationParams,
    FetchAddressInput {
  transactionType?: TransactionTypeFilter;
}

async function getAddressTransactions(
  params: FetchAddressTransactionsInput,
  signal?: AbortSignal,
) {
  const url = new URL(
    `/address/${params.address}/transactions`,
    getBaseUrl(params.network),
  );
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);
  if (params.transactionType)
    url.searchParams.set("transaction_type", params.transactionType);

  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<PaginatedResponse<ApiTransaction>>;
}

export const fetchAddressTransactions = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressTransactionsInput) => input)
  .handler(({ data }) => getAddressTransactions(data));

export function addressTransactionsQueryOptions(
  params: FetchAddressTransactionsInput,
) {
  return queryOptions({
    queryKey: [
      "address-transactions",
      params.network,
      params.address,
      params.page,
      params.limit,
      params.order,
      params.transactionType,
    ],
    queryFn: ({ signal }) => getAddressTransactions(params, signal),
  });
}

interface InfiniteAddressTransactionsInput extends FetchAddressInput {
  limit?: number;
  order?: "asc" | "desc";
  transactionType?: TransactionTypeFilter;
}

export function addressTransactionsInfiniteQueryOptions(
  params: InfiniteAddressTransactionsInput,
) {
  const limit = params.limit ?? 25;
  const order = params.order ?? "desc";
  return infiniteQueryOptions({
    queryKey: [
      "address-transactions-infinite",
      params.network,
      params.address,
      limit,
      order,
      params.transactionType,
    ],
    queryFn: ({ pageParam, signal }) =>
      getAddressTransactions(
        {
          network: params.network,
          address: params.address,
          page: pageParam,
          limit,
          order,
          transactionType: params.transactionType,
        },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages, lastPageParam) => {
      const { page, limit: pageLimit, total } = lastPage.pagination;
      if (
        page !== lastPageParam ||
        pageLimit !== limit ||
        !Number.isSafeInteger(total) ||
        total < 0 ||
        lastPage.resultSet.length !== limit
      )
        return undefined;
      const previousHashes = new Set(
        pages
          .slice(0, -1)
          .flatMap((batch) =>
            batch.resultSet.map((transaction) => transaction.hash),
          ),
      );
      if (
        lastPage.resultSet.every((transaction) =>
          previousHashes.has(transaction.hash),
        )
      )
        return undefined;
      return page * pageLimit < total ? page + 1 : undefined;
    },
  });
}

interface FetchAddressBalanceChartInput extends FetchAddressInput {
  timestampStart: string;
  timestampEnd: string;
  intervalsCount?: number;
}

async function getAddressBalanceChart(
  params: FetchAddressBalanceChartInput,
  signal?: AbortSignal,
) {
  const base = getBaseUrl(params.network);
  const buildUrl = (path: string) => {
    const url = new URL(path, base);
    url.searchParams.set("timestamp_start", params.timestampStart);
    url.searchParams.set("timestamp_end", params.timestampEnd);
    if (params.intervalsCount !== undefined) {
      url.searchParams.set("intervals_count", String(params.intervalsCount));
    }
    return url;
  };

  let response = await apiFetch(
    buildUrl(`/address/${params.address}/balance/chart`),
    { signal },
  );
  if (response.status === 404) {
    response = await apiFetch(
      buildUrl(`/address/${params.address}/balance/history`),
      { signal },
    );
  }
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiAddressBalancePoint[]>;
}

export const fetchAddressBalanceChart = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressBalanceChartInput) => input)
  .handler(({ data }) => getAddressBalanceChart(data));

export function addressBalanceChartQueryOptions(
  params: FetchAddressBalanceChartInput,
) {
  return queryOptions({
    queryKey: [
      "address-balance-chart",
      params.network,
      params.address,
      params.timestampStart,
      params.timestampEnd,
      params.intervalsCount,
    ],
    queryFn: ({ signal }) => getAddressBalanceChart(params, signal),
  });
}

interface FetchAddressUtxosInput extends PaginationParams {
  network: Network;
  address: string;
}

async function getAddressUtxos(params: FetchAddressUtxosInput) {
  const url = new URL(
    `/address/${params.address}/utxo`,
    getBaseUrl(params.network),
  );
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);

  const response = await apiFetch(url);
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<PaginatedResponse<ApiUtxoEntry>>;
}

export const fetchAddressUtxos = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressUtxosInput) => input)
  .handler(({ data }) => getAddressUtxos(data));

export function addressUtxosQueryOptions(params: FetchAddressUtxosInput) {
  return queryOptions({
    queryKey: [
      "address-utxos",
      params.network,
      params.address,
      params.page,
      params.limit,
      params.order,
    ],
    queryFn: () => getAddressUtxos(params),
  });
}

interface FetchRichListInput extends PaginationParams {
  network: Network;
}

export async function getRichList(
  params: FetchRichListInput,
  signal?: AbortSignal,
) {
  const url = new URL("/addresses/rich-list", getBaseUrl(params.network));
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);

  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiRichListResponse>;
}

export const fetchRichList = createServerFn({ method: "POST" })
  .inputValidator((input: FetchRichListInput) => input)
  .handler(({ data }) => getRichList(data));

interface FetchAddressesActivityInput extends PaginationParams {
  network: Network;
  timestampStart?: string;
  timestampEnd?: string;
}

export async function getAddressesActivity(
  params: FetchAddressesActivityInput,
  signal?: AbortSignal,
) {
  const url = new URL("/addresses/activity", getBaseUrl(params.network));
  if (params.page !== undefined)
    url.searchParams.set("page", String(params.page));
  if (params.limit !== undefined)
    url.searchParams.set("limit", String(params.limit));
  if (params.order !== undefined) url.searchParams.set("order", params.order);
  if (params.timestampStart !== undefined)
    url.searchParams.set("timestamp_start", params.timestampStart);
  if (params.timestampEnd !== undefined)
    url.searchParams.set("timestamp_end", params.timestampEnd);

  const response = await apiFetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<PaginatedResponse<ApiAddressActivityEntry>>;
}

export const fetchAddressesActivity = createServerFn({ method: "POST" })
  .inputValidator((input: FetchAddressesActivityInput) => input)
  .handler(({ data }) => getAddressesActivity(data));

export function addressesActivityQueryOptions(
  params: FetchAddressesActivityInput,
) {
  return queryOptions({
    queryKey: [
      "addresses-activity",
      params.network,
      params.page,
      params.limit,
      params.order,
      params.timestampStart,
      params.timestampEnd,
    ],
    queryFn: () => getAddressesActivity(params),
  });
}

export function richListQueryOptions(params: FetchRichListInput) {
  return queryOptions({
    queryKey: [
      "rich-list",
      params.network,
      params.page,
      params.limit,
      params.order,
    ],
    queryFn: () => getRichList(params),
  });
}

interface InfiniteAddressesActivityInput {
  network: Network;
  limit?: number;
  order?: "asc" | "desc";
  timestampStart?: string;
  timestampEnd?: string;
}

export function addressesActivityInfiniteQueryOptions(
  params: InfiniteAddressesActivityInput,
) {
  const limit = params.limit ?? 25;
  const order = params.order ?? "desc";
  return infiniteQueryOptions({
    queryKey: [
      "addresses-activity-infinite",
      params.network,
      limit,
      order,
      params.timestampStart,
      params.timestampEnd,
    ],
    queryFn: ({ pageParam }) =>
      getAddressesActivity({
        network: params.network,
        page: pageParam,
        limit,
        order,
        timestampStart: params.timestampStart,
        timestampEnd: params.timestampEnd,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (!lastPage) return undefined;
      const { page, limit: pageLimit, total } = lastPage.pagination;
      return page * pageLimit < total ? page + 1 : undefined;
    },
  });
}

interface InfiniteRichListInput {
  network: Network;
  limit?: number;
  order?: "asc" | "desc";
}

export function richListInfiniteQueryOptions(params: InfiniteRichListInput) {
  const limit = params.limit ?? 25;
  const order = params.order ?? "desc";
  return infiniteQueryOptions({
    queryKey: ["rich-list-infinite", params.network, limit, order],
    queryFn: ({ pageParam }) =>
      getRichList({
        network: params.network,
        page: pageParam,
        limit,
        order,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, limit: pageLimit, total } = lastPage.pagination;
      return page * pageLimit < total ? page + 1 : undefined;
    },
  });
}
