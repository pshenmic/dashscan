import { chainHistoryQueryOptions } from "@/lib/api/stats";
import type { Network } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";

export const DASH_LAUNCH_DAY = Date.UTC(2014, 0, 18);

export function statisticsSearch(raw: Record<string, unknown>): {
  days?: number;
  end?: number;
  range?: "all";
} {
  if (raw.range === "all") return { range: "all" };
  const days = Number(raw.days ?? 30);
  const end = Number(raw.end);
  if (!Number.isInteger(days) || days < 1 || days > 90) return {};
  if (
    Number.isSafeInteger(end) &&
    end >= days * DAY_MS &&
    end <= utcDayStart(Date.now()) &&
    end % DAY_MS === 0
  )
    return { days, end };
  return days === 7 || days === 90 ? { days } : {};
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
