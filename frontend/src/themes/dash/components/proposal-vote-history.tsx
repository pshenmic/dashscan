import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { useClockValue } from "@/components/render-clock";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { proposalVotesChartQueryOptions } from "@/lib/api/governance";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import { fundingVoteSeries as series } from "@/themes/dash/lib/funding-vote-series";
import { ChartDateRange, type ChartPeriod } from "./chart-date-range";
import { DaoHint } from "./dao-hint";

const outcomes = ["yes", "no", "abstain"] as const;
type Outcome = (typeof outcomes)[number];
const tooltipDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const tooltipTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

export function ProposalVoteHistory({
  hash,
  network,
  createdAt,
}: {
  hash: string;
  network: Network;
  createdAt: string | null;
}) {
  const now = useClockValue((time) => Math.floor(time / 60000) * 60000);
  const today = utcDayStart(now);
  const [selection, setSelection] = useState<ChartPeriod | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  function selectPeriod(next: ChartPeriod | null) {
    setSelection(next);
    setOutcome(null);
  }
  const created = Date.parse(createdAt ?? "");
  const hasStart = Number.isFinite(created) && created <= now;
  const all = selection == null && hasStart;
  const period = selection ?? { days: 30 };
  const end = all ? now : (period.end ?? (period.days === 1 ? now : today));
  const duration = all
    ? Math.max(1000, end - created + 1000)
    : period.days * DAY_MS;
  const step = all
    ? Math.max(1000, Math.ceil(duration / 90 / 1000) * 1000)
    : period.days === 1
      ? DAY_MS / 96
      : DAY_MS;
  const intervals = Math.max(2, Math.ceil(duration / step));
  const intraday = duration <= DAY_MS;
  const spansYears =
    new Date(end - intervals * step).getUTCFullYear() !==
    new Date(end - 1).getUTCFullYear();
  const query = useQuery(
    proposalVotesChartQueryOptions({
      network,
      hash,
      timestampStart: new Date(end - intervals * step).toISOString(),
      timestampEnd: new Date(end).toISOString(),
      intervalsCount: intervals,
      runningTotal: false,
    }),
  );
  const data = query.data?.map(({ timestamp, data: votes }) => ({
    ...votes,
    total: votes.yes + votes.no + votes.abstain,
    timestamp: Date.parse(timestamp),
  }));
  const tickCount = Math.min(data?.length ?? 0, 5);
  const ticks =
    data &&
    Array.from(
      { length: tickCount },
      (_, index) =>
        data[
          Math.round((index * (data.length - 1)) / Math.max(1, tickCount - 1))
        ].timestamp,
    );
  const totals = data?.reduce(
    (sum, votes) => ({
      yes: sum.yes + votes.yes,
      no: sum.no + votes.no,
      abstain: sum.abstain + votes.abstain,
    }),
    { yes: 0, no: 0, abstain: 0 },
  );
  const total =
    totals &&
    (outcome ? totals[outcome] : totals.yes + totals.no + totals.abstain);
  return (
    <section
      aria-label="Voting activity"
      className="dash-heading-scrim flex w-full min-w-0 flex-col rounded-3xl px-3 pt-2 pb-1 sm:px-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-border bg-card px-3 py-1 text-xs tabular-nums">
          <h2 className="font-medium text-muted-foreground">
            <DaoHint description="Weighted funding votes per interval. Select a count to isolate an outcome; select it again to see all votes.">
              Voting activity
            </DaoHint>
          </h2>
          {totals &&
            outcomes.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={outcome === key}
                onClick={() => setOutcome(outcome === key ? null : key)}
                className="min-h-6 rounded-full px-1.5 font-semibold hover:bg-action-subtle aria-pressed:bg-action-subtle aria-pressed:text-accent aria-pressed:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                {formatNumber(totals[key])} {series[key].label}
              </button>
            ))}
        </div>
        <ChartDateRange
          className="rounded-2xl border border-border bg-card [&_button[aria-pressed=true]]:bg-action-subtle"
          segmented
          include24h
          value={period}
          today={today}
          onChange={selectPeriod}
          allSelected={all}
          onSelectAll={hasStart ? () => selectPeriod(null) : undefined}
        />
      </header>
      {data && total != null && total > 0 ? (
        <ChartContainer
          config={series}
          className="mt-2 h-36 w-full flex-1 aspect-auto min-h-32"
        >
          <BarChart
            maxBarSize={28}
            accessibilityLayer
            aria-label={`Weighted funding votes per interval: ${outcome ? series[outcome].label : "all outcomes"}`}
            data={data}
            margin={{ top: 8, left: 0, right: 4, bottom: 8 }}
          >
            <CartesianGrid
              strokeDasharray="2 3"
              vertical={false}
              stroke="var(--border)"
              strokeOpacity={0.65}
            />
            <XAxis
              dataKey="timestamp"
              axisLine={false}
              tickLine={false}
              ticks={ticks}
              interval="preserveStartEnd"
              height={30}
              minTickGap={46}
              tickMargin={3}
              tickFormatter={(value) =>
                formatDateTime(
                  value,
                  intraday
                    ? { hour: "2-digit", hourCycle: "h23", minute: "2-digit" }
                    : {
                        month: "short",
                        day: "numeric",
                        year: spansYears ? "numeric" : undefined,
                      },
                )
              }
            />
            <YAxis
              domain={[0, "auto"]}
              allowDecimals={false}
              tickCount={3}
              axisLine={false}
              tickLine={false}
              width="auto"
            />
            <ChartTooltip
              cursor={{ fill: "var(--action-subtle)" }}
              content={({ active, label }) => {
                const row =
                  active &&
                  data.find((entry) => entry.timestamp === Number(label));
                if (!row) return null;
                const from = row.timestamp;
                const to = from + step;
                return (
                  <div className="grid max-w-48 gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs tabular-nums shadow-sm">
                    <strong>
                      {all || intraday
                        ? tooltipDate.formatRange(from, to)
                        : tooltipDate.format(from)}
                    </strong>
                    {(all || intraday) && (
                      <span className="text-muted-foreground">
                        {tooltipTime.format(from)}–{tooltipTime.format(to)} UTC
                      </span>
                    )}
                    {(outcome ? [outcome] : outcomes).map((key) => (
                      <div
                        key={key}
                        className="flex items-baseline justify-between gap-4"
                      >
                        <span className="text-muted-foreground">
                          {series[key].label}
                        </span>
                        <span className="font-medium">
                          {formatNumber(row[key])}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            <Bar
              dataKey={outcome ?? "total"}
              fill={outcome ? series[outcome].color : "var(--chart-1)"}
              fillOpacity={0.75}
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      ) : (
        <output className="mt-2 grid min-h-32 flex-1 place-content-center text-sm text-muted-foreground">
          {query.isError ? (
            <button
              type="button"
              className="underline"
              onClick={() => void query.refetch()}
            >
              Could not load history. Retry
            </button>
          ) : query.isPending ? (
            "Loading history…"
          ) : data == null ? (
            "History unavailable."
          ) : outcome ? (
            `0 ${series[outcome].label} votes in this range.`
          ) : (
            "No funding votes in this range."
          )}
        </output>
      )}
    </section>
  );
}
