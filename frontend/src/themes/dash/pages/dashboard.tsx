import { useHydrated, useNavigate, useSearch } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { lazy, Suspense } from "react";
import { useClockValue } from "@/components/render-clock";
import { DASH_LAUNCH_DAY } from "@/lib/dashboard";
import { appStore } from "@/lib/store";
import { DAY_MS, utcDayStart } from "@/lib/time";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { ChartDateRange } from "../components/chart-date-range";

const NetworkCompare = lazy(() => import("../components/network-compare"));

export default function DashboardPage() {
  const network = useStore(appStore, (state) => state.network);
  const today = useClockValue(utcDayStart);
  const search = useSearch({ from: "/statistics" });
  const navigate = useNavigate({ from: "/statistics" });
  const days = search.days ?? 30;
  const hour = useClockValue((now) => Math.floor(now / 3600000) * 3600000);
  const end = search.end ?? (days === 1 ? hour : today);
  const all = search.range === "all";
  const start = all ? DASH_LAUNCH_DAY : end - days * DAY_MS;
  const windowed =
    search.from != null &&
    search.to != null &&
    search.from >= start &&
    search.to <= end;
  const from = windowed ? search.from : undefined;
  const to = windowed ? search.to : undefined;
  const displayStart = from ?? start;
  const hydrated = useHydrated();
  const { compare = "mining" } = search;
  const metrics = search.compare ? { compare } : {};
  const fallback = (
    <output className="block h-[55vh] rounded-3xl bg-secondary motion-safe:animate-pulse">
      <span className="sr-only">Loading comparison…</span>
    </output>
  );
  return (
    <main className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-8">
      <header className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="dash-list-inset flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <PageHeading label="Network">Stats</PageHeading>
          <span className="text-xl font-medium tracking-normal sm:text-2xl">
            {new Intl.DateTimeFormat("en-US", {
              month: "short",
              day: "numeric",
              year:
                displayStart < Date.UTC(new Date(today).getUTCFullYear(), 0)
                  ? "numeric"
                  : undefined,
              timeZone: "UTC",
            })
              .formatRange(displayStart, (to ?? end) - 1)
              .replace(/\s*–\s*/u, " – ")}
          </span>
        </div>
        <ChartDateRange
          className="dash-stats-period bg-card shadow-sm [&_button]:min-h-8 [&_button]:rounded-lg [&_button]:px-2 sm:[&_button]:px-3 [&_button]:text-[13px] [&_button[aria-pressed=true]]:bg-action-subtle"
          include24h
          includeYear
          segmented
          allSelected={all}
          onSelectAll={() =>
            void navigate({
              search: { ...metrics, range: "all" },
              resetScroll: false,
            })
          }
          value={{ days, end: search.end }}
          today={today}
          onChange={(period) =>
            void navigate({
              search:
                period.days === 30 && !period.end
                  ? metrics
                  : { ...metrics, ...period },
              resetScroll: false,
            })
          }
        />
      </header>
      <Suspense fallback={fallback}>
        {hydrated ? (
          <NetworkCompare
            key={`${network}:${start}:${end}`}
            network={network}
            start={start}
            end={end}
            from={from}
            to={to}
            onWindow={(from, to) =>
              void navigate({
                search: { ...search, from, to },
                replace: true,
                resetScroll: false,
              })
            }
            compare={compare}
            onChange={(compare) =>
              void navigate({
                search: { ...search, compare },
                resetScroll: false,
              })
            }
          />
        ) : (
          fallback
        )}
      </Suspense>
    </main>
  );
}
