import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { useClockValue } from "@/components/render-clock";
import { DASH_LAUNCH_DAY, networkStatisticsQuery } from "@/lib/dashboard";
import { appStore } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { ChartDateRange } from "../components/chart-date-range";
import { HistoryPanel, metrics } from "../components/network-history-panel";

export default function DashboardPage() {
  const network = useStore(appStore, (state) => state.network);
  const today = useClockValue(utcDayStart);
  const search = useSearch({ from: "/statistics" });
  const navigate = useNavigate({ from: "/statistics" });
  const days = search.days ?? 30;
  const end = search.end ?? today;
  const all = search.range === "all";
  const start = all ? DASH_LAUNCH_DAY : end - days * DAY_MS;
  const hourly = days === 1;
  const step = hourly ? DAY_MS / 24 : DAY_MS;
  const history = useQuery(networkStatisticsQuery(network, end, days, all));
  const entries = new Map(
    history.data?.map((entry) => [Date.parse(entry.timestamp), entry]),
  );
  const buckets = all
    ? Array.from(entries, ([time, entry]) => ({ time, entry })).sort(
        (first, second) => first.time - second.time,
      )
    : Array.from({ length: hourly ? 24 : days }, (_, index) => {
        const time = start + index * step;
        return { time, entry: entries.get(time) };
      });
  const firstSnapshot = all
    ? buckets.find(
        ({ entry }) =>
          entry &&
          ((entry.data.feesPerBlock ?? 0) > 0 ||
            entry.data.peers != null ||
            entry.data.utxoCount != null),
      )
    : undefined;
  const snapshotDays = firstSnapshot
    ? (end - utcDayStart(firstSnapshot.time)) / DAY_MS
    : 0;
  const refine = snapshotDays > 0 && snapshotDays * DAY_MS < end - start;
  const snapshots = useQuery({
    ...networkStatisticsQuery(network, end, refine ? snapshotDays : days),
    enabled: refine,
  });
  const detailed =
    refine && snapshots.data?.length
      ? snapshots.data
          .map((entry) => ({ time: Date.parse(entry.timestamp), entry }))
          .sort((first, second) => first.time - second.time)
      : [];
  return (
    <main className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-8">
      <header className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="dash-list-inset flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <PageHeading label="Network">Stats</PageHeading>
          <span className="whitespace-nowrap text-xl font-medium tracking-normal sm:text-2xl">
            {new Intl.DateTimeFormat("en-US", {
              month: "short",
              day: "numeric",
              year:
                start < Date.UTC(new Date(today).getUTCFullYear(), 0)
                  ? "numeric"
                  : undefined,
              timeZone: "UTC",
            })
              .formatRange(start, end - 1)
              .replace(/\s*–\s*/u, " – ")}
          </span>
        </div>
        <ChartDateRange
          segmented
          allSelected={all}
          onSelectAll={() =>
            void navigate({ search: { range: "all" }, resetScroll: false })
          }
          value={{ days, end: search.end }}
          today={today}
          onChange={(period) =>
            void navigate({
              search: period.days === 30 && !period.end ? {} : period,
              resetScroll: false,
            })
          }
        />
      </header>
      {history.isError && (
        <p role="alert">
          Could not refresh network history.{" "}
          <button
            type="button"
            className="text-accent underline"
            onClick={() => void history.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      <div className="dash-stats-overview grid gap-4 lg:grid-cols-2">
        {metrics.map((metric) => {
          const useDetail =
            refine &&
            ["feesPerBlock", "peers", "utxoCount"].includes(metric.keys[0]);
          return (
            <HistoryPanel
              key={metric.title}
              metric={metric}
              rangeEnd={end}
              buckets={useDetail ? detailed : buckets}
              hourly={hourly}
              all={all}
              loading={history.isPending || (useDetail && snapshots.isPending)}
              failed={history.isError || (useDetail && snapshots.isError)}
            />
          );
        })}
      </div>
    </main>
  );
}
