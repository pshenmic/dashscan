import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { Search } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/explorer/ui/badge";
import { useClockValue } from "@/components/render-clock";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { blockRewardQueryOptions, blocksQueryOptions } from "@/lib/api/blocks";
import { budgetQueryOptions } from "@/lib/api/governance";
import {
  DUFFS_PER_DASH,
  formatDateTime,
  formatDuration,
  formatNumber,
} from "@/lib/format";
import { homeChainQueryOptions } from "@/lib/home";
import { appStore } from "@/lib/store";
import { BlockAge } from "@/themes/dash/components/block-age";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { TableRefresh } from "@/themes/dash/components/table-refresh";
import { ProposalsSection, useListedProposals } from "./proposals";

const estimateDateOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
} satisfies Intl.DateTimeFormatOptions;

function funds(value: number | null | undefined, maximumFractionDigits = 2) {
  return value == null
    ? "—"
    : `${formatNumber(value, { maximumFractionDigits })} DASH`;
}

function EstimatedCountdown({
  timestamp,
  elapsed,
  showApproximation = true,
}: {
  timestamp: number;
  elapsed: string;
  showApproximation?: boolean;
}) {
  const minute = useClockValue((now) => Math.floor((timestamp - now) / 60_000));
  if (!Number.isFinite(timestamp)) return "—";
  const remaining =
    minute < 0
      ? elapsed
      : minute === 0
        ? "<1m"
        : `${showApproximation ? "~" : ""}${formatDuration(minute * 60_000)}`;
  return <span className="font-medium tabular-nums">{remaining}</span>;
}

function NextPayoutHeight({
  height,
  timestamp,
}: {
  height: number;
  timestamp: number;
}) {
  if (!Number.isFinite(timestamp))
    return (
      <span className="ms-auto text-muted-foreground">
        #{formatNumber(height)}
      </span>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Estimated date for superblock #${formatNumber(height)}`}
          className="ms-auto rounded-sm text-muted-foreground underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
        >
          #{formatNumber(height)}
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <time dateTime={new Date(timestamp).toISOString()}>
          Estimated · {formatDateTime(timestamp, estimateDateOptions)}
        </time>
      </TooltipContent>
    </Tooltip>
  );
}

export default function BudgetPage() {
  const network = useStore(appStore, (state) => state.network);
  const proposals = useListedProposals();
  const [search, setSearch] = useState("");
  const budget = useQuery({
    ...budgetQueryOptions({ network }),
    refetchInterval: 30_000,
  });
  const chain = useQuery(homeChainQueryOptions(network));
  const data = budget.data;
  const cutoff = Date.parse(data?.votingDeadline ?? "");
  const projectedCount = data?.enoughVotesAndFundsCount;
  const start = chain.data?.latestSuperblockHeight;
  const historyOptions = blocksQueryOptions({
    network,
    superblock: true,
    limit: 2,
    order: "desc",
  });
  const history = useQuery({
    ...historyOptions,
    queryKey: [...historyOptions.queryKey, start],
    enabled: start != null,
    staleTime: Infinity,
    refetchInterval: (query) =>
      query.state.data?.resultSet[0]?.height === start ? false : 30_000,
  });
  const previousBlock = history.data?.resultSet.find(
    (block) => start != null && block.height < start,
  );
  const previous = previousBlock?.height;
  const lastBlock = history.data?.resultSet.find(
    (block) => block.height === start,
  );
  const previousReward = useQuery({
    ...blockRewardQueryOptions({ network, height: previous }),
    refetchInterval: false,
  });
  const lastReward = useQuery({
    ...blockRewardQueryOptions({ network, height: start }),
    refetchInterval: false,
  });
  const end = chain.data?.nextSuperblockHeight;
  const pageQueries = [
    budget,
    proposals.query,
    chain,
    ...(start != null ? [history, lastReward] : []),
    ...(previous != null ? [previousReward] : []),
  ];
  const lastTime = Date.parse(lastBlock?.timestamp ?? "");
  const previousTime = Date.parse(previousBlock?.timestamp ?? "");
  const nextTime =
    end != null &&
    start != null &&
    previous != null &&
    end > start &&
    lastTime > previousTime
      ? lastTime +
        ((lastTime - previousTime) * (end - start)) / (start - previous)
      : Number.NaN;
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeading
        className="flex flex-wrap items-baseline gap-x-[0.25em]"
        label="Budget"
      >
        <span className="tabular-nums">
          {data?.totalBudget == null ? (
            "—"
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`Total cycle budget: ${funds(data.totalBudget, 8)}`}
                  className="inline-flex items-baseline gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {formatNumber(data.totalBudget, {
                    maximumFractionDigits: 2,
                  })}
                  <span className="text-sm font-medium text-muted-foreground">
                    DASH
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                Total cycle budget: {funds(data.totalBudget, 8)}
              </TooltipContent>
            </Tooltip>
          )}
        </span>
      </PageHeading>
      <header className="grid items-center gap-4 sm:px-3 lg:grid-cols-[minmax(0,2fr)_minmax(25rem,1fr)] lg:grid-rows-[auto_auto] lg:gap-y-0 lg:px-5 lg:py-2">
        <ol
          className="relative flex min-w-0 gap-6 overflow-x-auto scrollbar-hidden px-1 py-2 lg:row-span-2 lg:grid lg:grid-cols-3 lg:grid-rows-subgrid lg:gap-y-0 lg:py-0"
          aria-label="Budget cycle"
        >
          {[
            {
              label: "Previous payout",
              height: previous,
              treasury: previousReward.data?.treasury,
              timestamp: previousBlock?.timestamp,
            },
            {
              label: "Last payout",
              height: start,
              treasury: lastReward.data?.treasury,
              timestamp: lastBlock?.timestamp,
            },
            { label: "Next payout", height: end, upcoming: true },
          ].map(({ label, height, treasury, timestamp, upcoming }) => (
            <li
              key={label}
              className="min-w-max flex-1 lg:row-span-2 lg:grid lg:grid-rows-subgrid"
            >
              <div className="flex min-h-[74px] flex-col justify-between gap-2 rounded-xl bg-card p-3 tabular-nums text-foreground shadow-card">
                <span className="flex items-center gap-2 whitespace-nowrap text-xs font-medium">
                  <span
                    aria-hidden="true"
                    className="h-[11px] w-[10px] bg-current [mask:url('/icons/home/timeline-block.svg')_center/contain_no-repeat]"
                  />
                  {label}
                  {!upcoming && height != null ? (
                    <Link
                      to="/blocks/$hashOrHeight"
                      params={{ hashOrHeight: String(height) }}
                      aria-label={`View block #${formatNumber(height)}`}
                      className="ms-auto rounded-sm text-accent no-underline focus-visible:outline-2 focus-visible:outline-current"
                    >
                      #{formatNumber(height)}
                    </Link>
                  ) : upcoming && height != null ? (
                    <NextPayoutHeight height={height} timestamp={nextTime} />
                  ) : (
                    <span className="ms-auto text-muted-foreground">
                      {height == null ? "—" : `#${formatNumber(height)}`}
                    </span>
                  )}
                </span>
                {!upcoming ? (
                  <p className="flex items-baseline justify-between gap-2 text-xs">
                    <strong className="text-sm font-semibold">
                      {funds(
                        treasury == null ? null : treasury / DUFFS_PER_DASH,
                        8,
                      )}
                    </strong>
                  </p>
                ) : (
                  <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <strong className="text-sm font-semibold text-foreground">
                      <span className="sr-only">Projected payout: </span>
                      {funds(data?.enoughVotesAndFundsTotal)}
                    </strong>
                    {projectedCount != null && (
                      <span>
                        {formatNumber(projectedCount)}{" "}
                        {projectedCount === 1 ? "proposal" : "proposals"}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div
                data-upcoming={upcoming || undefined}
                className="dash-timeline-track relative mt-2 pt-3 text-center text-[10px] text-muted-foreground after:absolute after:left-1/2 after:top-0 after:size-2 after:-translate-x-1/2 after:rounded-full after:bg-brand/70 [&_button]:text-center"
              >
                {upcoming ? (
                  <EstimatedCountdown
                    timestamp={nextTime}
                    elapsed="Awaiting block"
                  />
                ) : timestamp ? (
                  <BlockAge timestamp={timestamp} />
                ) : (
                  "—"
                )}
              </div>
            </li>
          ))}
        </ol>
        <div className="mx-1 min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-start">
          <label className="block font-semibold">
            <span className="sr-only">
              Find a proposal by name, hash or payment address
            </span>
            <span className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-card px-4 focus-within:outline-2 focus-within:outline-ring">
              <Search
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <input
                type="search"
                placeholder={
                  proposals.query.data
                    ? `Search ${formatNumber(proposals.rows.length)} ${proposals.rows.length === 1 ? "proposal" : "proposals"}`
                    : "Search proposals"
                }
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full min-w-0 bg-transparent text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground"
              />
            </span>
          </label>
          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto scrollbar-hidden py-1">
            <Badge variant="soft-accent" className="bg-card">
              Requested{" "}
              <strong className="tabular-nums">
                {funds(data?.totalRequested)}
              </strong>
            </Badge>
            <Badge
              variant="outline"
              className="bg-card"
              title="Required net yes votes (Yes minus No)"
            >
              Needs{" "}
              <Badge
                variant="soft"
                className={`px-1.5 py-0 font-semibold tabular-nums ${data?.requiredVotes != null ? "bg-positive-brand/12 text-success" : "text-muted-foreground"}`}
              >
                {data?.requiredVotes == null
                  ? "—"
                  : formatNumber(data.requiredVotes)}
              </Badge>{" "}
              {data?.requiredVotes === 1 ? "vote" : "votes"}
            </Badge>
            {Number.isFinite(cutoff) && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge asChild variant="outline" className="bg-card">
                    <button type="button">
                      Deadline{" "}
                      <Badge variant="soft" className="px-1.5 py-0">
                        <EstimatedCountdown
                          timestamp={cutoff}
                          elapsed="Estimate elapsed"
                          showApproximation={false}
                        />
                      </Badge>
                    </button>
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="whitespace-nowrap px-2 py-1">
                  Est.{" "}
                  <time dateTime={new Date(cutoff).toISOString()}>
                    {formatDateTime(cutoff, estimateDateOptions)}
                  </time>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </header>
      <ProposalsSection
        {...proposals}
        refresh={
          <TableRefresh
            key={network}
            live={false}
            label="Refresh DAO page"
            busy={pageQueries.some((query) => query.isFetching)}
            failedQuery={pageQueries.some((query) => query.isError)}
            onRefresh={async () => {
              const results = await Promise.allSettled(
                pageQueries.map((query) =>
                  query.refetch({ throwOnError: true, cancelRefetch: false }),
                ),
              );
              for (const result of results) {
                if (result.status === "rejected") throw result.reason;
              }
            }}
          />
        }
        search={search}
        threshold={data?.requiredVotes}
      />
    </main>
  );
}
