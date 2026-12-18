import type { ApiChainHistoryEntry } from "@/lib/api/types";
import type { MetricKey, Pair } from "@/lib/dashboard";
import { DUFFS_PER_DASH, formatHashRate, formatNumber } from "@/lib/format";
import { DAY_MS } from "@/lib/time";
import { chainMetricValue } from "./home-history";

const hour = DAY_MS / 24;
export interface ComparisonRow {
  time: number;
  until: number;
  values: (number | null)[];
}

export function comparisonRows(
  entries: ApiChainHistoryEntry[],
  pair: Pair,
  end: number,
): ComparisonRow[] {
  const sorted = [...entries].sort(
    (first, second) =>
      Date.parse(first.timestamp) - Date.parse(second.timestamp),
  );
  return sorted.map((entry, index) => ({
    time: Date.parse(entry.timestamp),
    until: sorted[index + 1] ? Date.parse(sorted[index + 1].timestamp) : end,
    values: pair.map((key) => comparisonValue(entry, key)),
  }));
}

export function intervalLabel(row: ComparisonRow) {
  const duration = row.until - row.time;
  const date = duration < DAY_MS ? shortDate : fullDate;
  return duration > DAY_MS
    ? date.formatRange(row.time, row.until - 1)
    : date.format(row.time);
}
const fullDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const shortDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function axisLabels(values: number[], key: MetricKey) {
  const delta = Math.max(...values) - Math.min(...values);
  const max = Math.max(...values);
  const precision =
    delta > 0 ? Math.ceil(Math.log10(Math.max(1, max / delta))) + 3 : 12;
  const formatter = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumSignificantDigits: Math.min(12, Math.max(5, precision)),
  });
  return (value: number) => {
    if (Math.abs(value) < 1e-9) return "0";
    if (key === "hashRate" && value > 0 && precision <= 5)
      return formatHashRate(value * 1e9);
    return formatter.format(Number(value.toFixed(8)));
  };
}
const duffs = new Set<MetricKey>([
  "fees",
  "feesPerBlock",
  "coinjoinAmount",
  "utxoAmount",
]);

export function comparisonRange(start: number, end: number) {
  const hours = Math.round((end - start) / hour);
  const step =
    hours > 192 && hours <= 2160 && hours % 24 === 0
      ? 24
      : [1, 2, 3, 4, 6, 12, 24, 120].find(
          (width) => hours % width === 0 && hours / width <= 96,
        );
  const intervalsCount = step ? hours / step : 90;
  return {
    timestampStart: new Date(start).toISOString(),
    timestampEnd: new Date(end).toISOString(),
    intervalsCount,
  };
}

export function zoomRange(
  start: number,
  end: number,
  from: number,
  to: number,
) {
  const unit = to - from <= 4 * DAY_MS ? hour : DAY_MS;
  const left = Math.max(start, Math.floor(from / unit) * unit);
  const right = Math.min(end, Math.ceil(to / unit) * unit);
  if (right - left < 2 * hour || right - left > (end - start) * 0.45) return;
  const steps = comparisonRange(start, end).intervalsCount;
  if (
    (right - left) / comparisonRange(left, right).intervalsCount >=
    (end - start) / steps
  )
    return;
  return { start: left, end: right };
}

export function comparisonValue(entry: ApiChainHistoryEntry, key: MetricKey) {
  const value = chainMetricValue(entry, key);
  return value !== null && duffs.has(key) ? value / DUFFS_PER_DASH : value;
}

export function comparisonUnit(key: MetricKey) {
  if (key === "hashRate") return "H/s";
  if (key === "transactionsPerSecond") return "TPS";
  return duffs.has(key) || key === "creditPoolBalance" ? "DASH" : "";
}

export function formatComparison(key: MetricKey, value: number | null) {
  if (value === null) return "—";
  if (key === "hashRate") return value === 0 ? "0 H/s" : formatHashRate(value);
  if (key === "transactionsPerSecond") return `${formatNumber(value)} TPS`;
  if (comparisonUnit(key) === "DASH")
    return `${formatNumber(value, { maximumFractionDigits: 8 })} DASH`;
  return formatNumber(value, { maximumFractionDigits: 2 });
}
