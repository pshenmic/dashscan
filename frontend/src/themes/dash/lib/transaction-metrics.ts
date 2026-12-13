import { transactionsQueryOptions } from "@/lib/api/transactions";
import type { ApiTransactionsStatsEntry } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import type { TransactionsListSearch } from "../pages/transactions-list";

export function mempoolSearch(
  search: TransactionsListSearch,
): TransactionsListSearch {
  return {
    confirmations: "unconfirmed",
    transaction_type: undefined,
    block_height: undefined,
    coinjoin: undefined,
    multisig: undefined,
    hash: undefined,
    page: 1,
    order: "desc",
    limit: search.limit,
    view: search.view,
  };
}

export function pendingPreviewOptions(
  network: Network,
  search: TransactionsListSearch,
) {
  return {
    ...transactionsQueryOptions({
      network,
      unconfirmed: true,
      page: 1,
      limit: 5,
      order: "desc",
    }),
    enabled:
      search.view !== "pagination" &&
      !search.confirmations &&
      search.page === 1 &&
      search.order === "desc" &&
      !search.hash &&
      search.block_height === undefined &&
      search.transaction_type === undefined &&
      search.coinjoin === undefined &&
      search.multisig === undefined,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  };
}

export function transactionHistoryRange(now: number, days = 30) {
  const end = utcDayStart(now);
  return {
    timestampStart: new Date(end - 2 * days * DAY_MS).toISOString(),
    timestampEnd: new Date(end).toISOString(),
    intervalsCount: 2 * days,
  };
}

export function transactionHistorySummary(
  entries: ApiTransactionsStatsEntry[] | undefined,
  end: string,
  days = 30,
) {
  const endTime = Date.parse(end);
  const midpoint = endTime - days * DAY_MS;
  const startTime = endTime - 2 * days * DAY_MS;
  const valid = (entries ?? [])
    .filter((entry) => {
      const time = Date.parse(entry.timestamp);
      return (
        Number.isFinite(entry.data?.count) &&
        entry.data.count >= 0 &&
        time >= startTime &&
        time < endTime
      );
    })
    .sort(
      (first, second) =>
        Date.parse(first.timestamp) - Date.parse(second.timestamp),
    );
  const current = valid.filter(
    (entry) => Date.parse(entry.timestamp) >= midpoint,
  );
  const previous = valid.filter(
    (entry) => Date.parse(entry.timestamp) < midpoint,
  );
  const complete = (period: ApiTransactionsStatsEntry[], start: number) =>
    period.length === days &&
    period.every(
      (entry, index) => Date.parse(entry.timestamp) === start + index * DAY_MS,
    );
  const currentComplete = complete(current, midpoint);
  const previousComplete = complete(previous, startTime);
  const currentTotal = currentComplete
    ? current.reduce((total, entry) => total + entry.data.count, 0)
    : null;
  const previousTotal = previousComplete
    ? previous.reduce((total, entry) => total + entry.data.count, 0)
    : null;
  const change =
    currentTotal !== null && previousTotal !== null && previousTotal > 0
      ? ((currentTotal - previousTotal) / previousTotal) * 100
      : null;
  return {
    current,
    currentTotal,
    previousTotal,
    change,
    currentComplete,
    previousComplete,
  };
}

export function transactionAmount(amount: string | null | undefined) {
  if (amount == null || !/^\d+$/.test(amount)) return "—";
  const duffs = BigInt(amount);
  const whole = duffs / 100_000_000n;
  const fraction = (duffs % 100_000_000n)
    .toString()
    .padStart(8, "0")
    .replace(/0+$/, "");
  return `${formatNumber(whole)}${fraction ? `.${fraction}` : ""} DASH`;
}
