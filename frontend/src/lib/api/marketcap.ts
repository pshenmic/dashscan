import { queryOptions } from "@tanstack/react-query";
import type { Network } from "@/lib/store";
import { apiFetch, getBaseUrl } from "./client";
import type { ApiHistoricalEntry } from "./types";

interface FetchMarketCapInput {
  network: Network;
  currency: "usd" | "btc";
}

async function getMarketCap(params: FetchMarketCapInput, signal: AbortSignal) {
  const url = new URL(
    `/marketcap/${params.currency}`,
    getBaseUrl(params.network),
  );
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<Record<string, number>>;
}

export function marketCapQueryOptions(params: FetchMarketCapInput) {
  return queryOptions({
    queryKey: ["marketcap", params.network, params.currency],
    queryFn: ({ signal }) => getMarketCap(params, signal),
  });
}

async function getMarketCapHistorical(
  params: FetchMarketCapInput,
  signal: AbortSignal,
) {
  const url = new URL(
    `/marketcap/${params.currency}/chart`,
    getBaseUrl(params.network),
  );
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<ApiHistoricalEntry[]>;
}

export function marketCapHistoricalQueryOptions(params: FetchMarketCapInput) {
  return queryOptions({
    queryKey: ["marketcapHistorical", params.network, params.currency],
    queryFn: ({ signal }) => getMarketCapHistorical(params, signal),
  });
}
