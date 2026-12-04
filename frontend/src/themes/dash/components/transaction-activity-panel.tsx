import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useId } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  ReferenceArea,
  XAxis,
  YAxis,
} from "recharts";
import { useClockValue } from "@/components/render-clock";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import {
  chainHistoryQueryOptions,
  transactionsStatsQueryOptions,
} from "@/lib/api/stats";
import { DUFFS_PER_DASH, formatDateTime, formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import { chainMetricValue } from "@/themes/dash/lib/home-history";
import { metricDuffs, metricNumber } from "@/themes/dash/lib/home-metrics";
import { transactionHistorySummary } from "@/themes/dash/lib/transaction-metrics";
import { SkeletonBar } from "./skeleton";

export function TransactionActivityPanel({
  network,
  currentRateBadge,
  feeSummary,
}: {
  network: Network;
  currentRateBadge: ReactNode;
  feeSummary: ReactNode;
}) {
  const syncId = useId();
  const end = useClockValue(utcDayStart);
  const intervalsCount = 7;
  const duration = intervalsCount * DAY_MS;
  const start = end - duration;
  const range = {
    network,
    timestampStart: new Date(start).toISOString(),
    timestampEnd: new Date(end).toISOString(),
    intervalsCount,
  };
  const counts = useQuery(transactionsStatsQueryOptions(range));
  const fees = useQuery(chainHistoryQueryOptions(range));
  const previous = useQuery(
    transactionsStatsQueryOptions({
      ...range,
      timestampStart: new Date(start - duration).toISOString(),
      timestampEnd: range.timestampStart,
    }),
  );
  const {
    current,
    currentTotal: total,
    change,
  } = transactionHistorySummary(
    [...(previous.data ?? []), ...(counts.data ?? [])],
    range.timestampEnd,
    intervalsCount,
  );
  const countIndex = new Map(
    current.map((entry) => [Date.parse(entry.timestamp), entry.data.count]),
  );
  const feeIndex = new Map(
    fees.data?.map((entry) => [
      Date.parse(entry.timestamp),
      chainMetricValue(entry, "fees"),
    ]),
  );
  const data = Array.from({ length: intervalsCount }, (_, index) => {
    const time = start + index * DAY_MS;
    const duffs = feeIndex.get(time);
    return {
      time,
      confirmed: countIndex.get(time) ?? null,
      fees: duffs == null ? null : duffs / DUFFS_PER_DASH,
      duffs,
    };
  });
  const hasFees = data.some((row) => row.fees != null);
  const peakFee = Math.max(...data.map((row) => row.fees ?? 0));
  const peakIndex = data.findIndex((row) => row.fees === peakFee);
  const feeBands: { start: number; end: number; label: string }[] = [];
  for (const [index, row] of data.entries()) {
    const label =
      row.duffs == null
        ? "No data"
        : row.duffs === 0
          ? "No fees recorded"
          : null;
    if (!label) continue;
    const last = feeBands.at(-1);
    if (last?.label === label && last.end === data[index - 1]?.time) {
      last.end = row.time;
    } else {
      feeBands.push({ start: row.time, end: row.time, label });
    }
  }
  const tickDate = (time: number) =>
    formatDateTime(time, { month: "short", day: "numeric" });
  return (
    <section
      aria-label="Transaction activity"
      className="grid min-w-0 gap-2 rounded-3xl dash-home-panel p-4 sm:p-5 xl:content-between xl:self-stretch"
    >
      {(["confirmed", "fees"] as const).map((key) => {
        const confirmed = key === "confirmed";
        const query = confirmed ? counts : fees;
        const label = confirmed ? "Confirmed per day" : "Fees per day · DASH";
        const color = confirmed ? "var(--chart-1)" : "var(--chart-2)";
        return (
          <div key={key} className="@container min-w-0">
            {confirmed ? (
              <div className="flex flex-col items-start gap-2 @sm:flex-row @sm:flex-wrap @sm:items-center">
                <div className="inline-flex min-h-6 max-w-full flex-wrap items-center gap-x-1.5 rounded-full border border-border bg-card px-2 text-xs">
                  <h2 className="font-medium text-muted-foreground">
                    Confirmed &amp; fees
                  </h2>
                  {total != null && (
                    <span className="whitespace-nowrap font-semibold tabular-nums">
                      {metricNumber(total, 0)} TX
                    </span>
                  )}
                  {change != null && (
                    <span
                      className="font-medium tabular-nums text-accent"
                      title="Confirmed transactions compared with the previous 7 days"
                    >
                      {change > 0 ? "+" : ""}
                      {metricNumber(change)}%
                    </span>
                  )}
                </div>
                {currentRateBadge}
              </div>
            ) : (
              feeSummary
            )}
            <div className={confirmed ? "h-24" : "h-[116px]"}>
              {query.isPending ? (
                <SkeletonBar className="h-full w-full" />
              ) : !(confirmed ? countIndex.size > 0 : hasFees) ? (
                <p className="grid h-full place-items-center text-xs text-muted-foreground">
                  {query.isError
                    ? "Chart unavailable."
                    : "No data for this period."}
                </p>
              ) : (
                <ChartContainer
                  config={{}}
                  className={`h-full w-full aspect-auto [&_:focus:not(:focus-visible)]:outline-none [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-cartesian-axis-tick_text]:fill-foreground/80 [&_.recharts-cartesian-axis-tick_text]:tabular-nums [&:not(:hover):not(:focus-within)_.recharts-tooltip-wrapper]:invisible`}
                >
                  <ComposedChart
                    data={data}
                    syncId={syncId}
                    accessibilityLayer
                    aria-label={label}
                    margin={{
                      top: 20,
                      right: 12,
                      bottom: confirmed ? 8 : 0,
                      left: 0,
                    }}
                  >
                    {!confirmed && feeBands.length > 0 && (
                      <defs>
                        <pattern
                          id={`${syncId}-fee-missing`}
                          width="6"
                          height="6"
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d="M-1 1L1 -1M0 6L6 0M5 7L7 5"
                            stroke="var(--muted-foreground)"
                            opacity={0.4}
                          />
                        </pattern>
                        <pattern
                          id={`${syncId}-fee-zero`}
                          width="4"
                          height="4"
                          patternUnits="userSpaceOnUse"
                        >
                          <circle
                            cx="2"
                            cy="2"
                            r="0.85"
                            fill="var(--muted-foreground)"
                            opacity={0.45}
                          />
                        </pattern>
                      </defs>
                    )}
                    {!confirmed &&
                      feeBands.map((band) => (
                        <ReferenceArea
                          key={band.start}
                          x1={band.start}
                          x2={band.end}
                          fill={`url(#${syncId}-fee-${band.label === "No data" ? "missing" : "zero"})`}
                          fillOpacity={1}
                          stroke="none"
                          pointerEvents="none"
                          label={{
                            content: ({ viewBox }) => {
                              if (!viewBox || !("width" in viewBox))
                                return null;
                              const { x, y, width, height } = viewBox;
                              if (
                                x == null ||
                                y == null ||
                                height == null ||
                                width == null ||
                                width < band.label.length * 7 + 12
                              )
                                return null;
                              return (
                                <text
                                  x={x + width / 2}
                                  y={y + height / 2}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  className="pointer-events-none fill-muted-foreground text-xs"
                                >
                                  {band.label}
                                </text>
                              );
                            },
                          }}
                        />
                      ))}
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="time"
                      scale="band"
                      hide={confirmed && hasFees}
                      tickFormatter={tickDate}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={12}
                      height={20}
                    />
                    <YAxis
                      width={48}
                      interval="preserveStartEnd"
                      tickCount={3}
                      allowDecimals={!confirmed}
                      tickFormatter={(value) =>
                        formatNumber(value, {
                          notation: "compact",
                          maximumSignificantDigits: 2,
                        })
                      }
                      tickLine={false}
                      axisLine={false}
                    />
                    <ChartTooltip
                      filterNull={false}
                      content={({ active, label: time }) => {
                        const row = active
                          ? data.find((entry) => entry.time === Number(time))
                          : undefined;
                        return row ? (
                          <div className="grid gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm">
                            <strong>
                              {formatDateTime(row.time, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}{" "}
                              UTC
                            </strong>
                            {confirmed ? (
                              <span>
                                Confirmed: {metricNumber(row.confirmed, 0)} TX
                              </span>
                            ) : (
                              <span>Fees: {metricDuffs(row.duffs)} DASH</span>
                            )}
                          </div>
                        ) : null;
                      }}
                    />
                    {confirmed ? (
                      <Area
                        type="linear"
                        dataKey={key}
                        stroke={color}
                        fill={color}
                        fillOpacity={0.12}
                        isAnimationActive={false}
                        connectNulls={false}
                      />
                    ) : (
                      <Bar
                        dataKey="fees"
                        fill={color}
                        fillOpacity={0.65}
                        maxBarSize={18}
                        radius={[2, 2, 0, 0]}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey="fees"
                          content={({ index, viewBox }) => {
                            const value =
                              index == null ? null : data[index]?.fees;
                            if (
                              value == null ||
                              !viewBox ||
                              !("width" in viewBox)
                            )
                              return null;
                            const { x, y, width } = viewBox;
                            if (x == null || y == null || width == null)
                              return null;
                            return (
                              <text
                                x={x + width / 2}
                                y={y - 4}
                                textAnchor="middle"
                                className={`pointer-events-none fill-foreground text-[11px] tabular-nums ${index === peakIndex ? "font-semibold" : "hidden @sm:block"}`}
                              >
                                {value === 0
                                  ? "0"
                                  : value < 0.01
                                    ? "<0.01"
                                    : formatNumber(value, {
                                        notation:
                                          value >= 1000
                                            ? "compact"
                                            : "standard",
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                              </text>
                            );
                          }}
                        />
                      </Bar>
                    )}
                  </ComposedChart>
                </ChartContainer>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
