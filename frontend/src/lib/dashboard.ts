import { chainHistoryQueryOptions } from "@/lib/api/stats";
import type { Network } from "@/lib/store";
import type { ApiChainHistoryEntry } from "@/lib/api/types";
import { DAY_MS, utcDayStart } from "@/lib/time";

export const DASH_LAUNCH_DAY = Date.UTC(2014, 0, 18);

export const metricNames = {
  hashRate: "Hashrate",
  difficulty: "Difficulty",
  transactionsPerSecond: "Transaction rate",
  feesPerBlock: "Fees per block",
  fees: "Total fees",
  masternodes: "Registered masternodes",
  masternodesEnabled: "Enabled masternodes",
  evonodes: "Registered Evonodes",
  evonodesEnabled: "Enabled Evonodes",
  creditPoolBalance: "Platform credit pool",
  coinjoinAmount: "CoinJoin volume",
  peers: "Reachable peers",
  utxoCount: "Unspent outputs",
  utxoAmount: "UTXO value",
} satisfies Record<keyof ApiChainHistoryEntry["data"], string>;

export type MetricKey = keyof typeof metricNames;
export type Pair = readonly [MetricKey, MetricKey];
export const comparisons = {
  mining: ["hashRate", "difficulty"],
  activity: ["transactionsPerSecond", "feesPerBlock"],
  masternodes: ["masternodes", "masternodesEnabled"],
  platform: ["evonodes", "creditPoolBalance"],
  privacy: ["coinjoinAmount", "transactionsPerSecond"],
  utxo: ["utxoCount", "utxoAmount"],
} as const satisfies Record<string, Pair>;

export function comparisonPair(value: string): Pair | undefined {
  if (Object.hasOwn(comparisons, value))
    return comparisons[value as keyof typeof comparisons];
  const keys = value.split(",");
  if (
    keys.length === 2 &&
    keys[0] !== keys[1] &&
    keys.every((key) => Object.hasOwn(metricNames, key))
  ) {
    return [keys[0] as MetricKey, keys[1] as MetricKey];
  }
}

export function statisticsSearch(raw: Record<string, unknown>): {
  compare?: string;
  from?: number;
  to?: number;
  days?: number;
  end?: number;
  range?: "all";
} {
  const from = Number(raw.from);
  const to = Number(raw.to);
  const validWindow =
    Number.isSafeInteger(from) &&
    Number.isSafeInteger(to) &&
    from >= DASH_LAUNCH_DAY &&
    to <= Date.now() &&
    to - from >= DAY_MS / 24;
  const mode = {
    ...(typeof raw.compare === "string" && comparisonPair(raw.compare)
      ? { compare: raw.compare }
      : {}),
    ...(validWindow ? { from, to } : {}),
  };
  if (raw.range === "all") return { ...mode, range: "all" };
  const days = Number(raw.days ?? 30);
  if (days === 365) return { ...mode, days };
  const end = Number(raw.end);
  if (!Number.isInteger(days) || days < 1 || days > 90) return mode;
  if (
    Number.isSafeInteger(end) &&
    end >= days * DAY_MS &&
    end <= utcDayStart(Date.now()) &&
    end % DAY_MS === 0
  )
    return { ...mode, days, end };
  return days === 7 || days === 90 || days === 1
    ? { ...mode, days }
    : mode;
}

export function networkStatisticsQuery(
  network: Network,
  end: number,
  days = 30,
  all = false,
) {
  return chainHistoryQueryOptions({
    network,
    timestampStart: new Date(
      all ? DASH_LAUNCH_DAY : end - days * DAY_MS,
    ).toISOString(),
    timestampEnd: new Date(end).toISOString(),
    intervalsCount: all ? 90 : days === 1 ? 24 : Math.min(days, 90),
  });
}
