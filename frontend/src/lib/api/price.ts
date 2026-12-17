import { queryOptions } from "@tanstack/react-query";
import type { Network } from "@/lib/store";
import { apiFetch, getBaseUrl } from "./client";
import type { ApiHistoricalEntry } from "./types";

type Currency = "usd" | "btc";

interface FetchPriceInput {
  network: Network;
  currency: Currency;
}

async function getPrice(params: FetchPriceInput, signal: AbortSignal) {
  const url = new URL(`/price/${params.currency}`, getBaseUrl(params.network));
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<Record<string, number>>;
}

export function priceQueryOptions(params: FetchPriceInput) {
  return queryOptions({
    queryKey: ["price", params.network, params.currency],
    queryFn: ({ signal }) => getPrice(params, signal),
  });
}

async function getPriceHistorical(
  params: FetchPriceInput,
  signal: AbortSignal,
) {
  const url = new URL(
    `/price/${params.currency}/chart`,
    getBaseUrl(params.network),
  );
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiHistoricalEntry[]>;
}

export function priceHistoricalQueryOptions(params: FetchPriceInput) {
  return queryOptions({
    queryKey: ["priceHistorical", params.network, params.currency],
    queryFn: ({ signal }) => getPriceHistorical(params, signal),
  });
}
