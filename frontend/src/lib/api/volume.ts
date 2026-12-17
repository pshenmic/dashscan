import { queryOptions } from "@tanstack/react-query";
import type { Network } from "@/lib/store";
import { apiFetch, getBaseUrl } from "./client";

interface FetchVolumeInput {
  network: Network;
  currency: "usd" | "btc";
}

async function getVolume(params: FetchVolumeInput, signal: AbortSignal) {
  const url = new URL(`/volume/${params.currency}`, getBaseUrl(params.network));
  const response = await apiFetch(url, { signal });
  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<Record<string, number>>;
}

export function volumeQueryOptions(params: FetchVolumeInput) {
  return queryOptions({
    queryKey: ["volume", params.network, params.currency],
    queryFn: ({ signal }) => getVolume(params, signal),
  });
}
