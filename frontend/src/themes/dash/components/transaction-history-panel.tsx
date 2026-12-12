import { useQuery } from "@tanstack/react-query";
import { useClockValue } from "@/components/render-clock";
import { Hint } from "@/components/ui/tooltip";
import { transactionsStatsQueryOptions } from "@/lib/api/stats";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import { metricNumber } from "@/themes/dash/lib/home-metrics";
import {
  transactionHistoryRange,
  transactionHistorySummary,
} from "@/themes/dash/lib/transaction-metrics";
import { AreaChart } from "./area-chart";
import { SkeletonBar } from "./skeleton";

const plotHeight = 120;

export function TransactionHistoryPanel({
  network,
  title,
}: {
  network: Network;
  title: string;
}) {
  const day = useClockValue(utcDayStart);
  const days = 7;
  const range = transactionHistoryRange(day, days);
  const midpoint = new Date(
    Date.parse(range.timestampEnd) - days * DAY_MS,
  ).toISOString();
  const history = useQuery(
    transactionsStatsQueryOptions({
      network,
      timestampStart: midpoint,
      timestampEnd: range.timestampEnd,
      intervalsCount: days,
    }),
  );
  const previousHistory = useQuery(
    transactionsStatsQueryOptions({
      network,
      timestampStart: range.timestampStart,
      timestampEnd: midpoint,
      intervalsCount: days,
    }),
  );
  const summary = transactionHistorySummary(
    [...(previousHistory.data ?? []), ...(history.data ?? [])],
    range.timestampEnd,
    days,
  );
  return (
    <div className="grid min-w-0 gap-1 rounded-3xl dash-home-panel px-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <h2 className="dash-heading-scrim text-base font-medium text-muted-foreground">
            {title}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-secondary px-3 py-1 text-foreground">
              {history.isPending ? (
                <SkeletonBar className="h-4 w-12" />
              ) : (
                metricNumber(summary.currentTotal, 0)
              )}
              <span className="font-medium">Txs</span>
            </span>
            {summary.change != null && (
              <Hint
                content={`Compared with the preceding ${days} complete UTC days`}
              >
                <span className="whitespace-nowrap rounded-full bg-action-subtle px-2 py-1 text-xs text-accent">
                  {summary.change > 0 ? "↑" : summary.change < 0 ? "↓" : ""}{" "}
                  {metricNumber(Math.abs(summary.change))}%
                </span>
              </Hint>
            )}
          </p>
        </div>
        <span className="text-xs text-muted-foreground">7D</span>
      </div>
      <div
        className="grid min-w-0 place-items-center"
        style={{ height: plotHeight }}
      >
        {history.isPending ? (
          <section
            aria-busy="true"
            aria-label="Loading transaction history"
            className="w-full space-y-3"
          >
            <SkeletonBar className="h-20 w-full" />
            <div className="flex justify-between gap-6">
              <SkeletonBar className="w-16" />
              <SkeletonBar className="w-16" />
              <SkeletonBar className="w-16" />
            </div>
          </section>
        ) : summary.currentComplete ? (
          <AreaChart
            data={summary.current}
            height={plotHeight}
            tightAxes
            minimumMax={3}
            tooltipPlacement="point"
            getValue={(entry) => entry.data.count}
            getKey={(entry) => entry.timestamp}
            getXLabel={(entry) =>
              formatDateTime(entry.timestamp, {
                month: "short",
                day: "numeric",
              })
            }
            renderTooltip={(entry) => (
              <>
                <p className="text-xs font-extrabold tabular-nums">
                  {metricNumber(entry.data.count, 0)} Txs
                </p>
                <p className="text-[10px] font-medium text-foreground/64">
                  {formatDateTime(entry.timestamp, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}{" "}
                  UTC
                </p>
              </>
            )}
            ariaLabel="Daily confirmed transactions"
            formatYLabel={(value) =>
              formatNumber(value, { notation: "compact" })
            }
          />
        ) : history.isError ? (
          <p className="text-sm text-muted-foreground">History unavailable.</p>
        ) : (
          <div className="text-center text-sm text-muted-foreground">
            <p>No history for this period.</p>
          </div>
        )}
      </div>
    </div>
  );
}
