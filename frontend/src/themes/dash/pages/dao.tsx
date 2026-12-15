import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import {
  ChartNoAxesColumn,
  Clock3,
  Coins,
  type LucideIcon,
  Search,
  Vote,
  Wallet,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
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
import { SkeletonBar } from "@/themes/dash/components/skeleton";
import { TableRefresh } from "@/themes/dash/components/table-refresh";
import { forecastFunding, nextPayoutTime } from "@/themes/dash/lib/dao-metrics";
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

function BudgetBadge({
  icon: Icon,
  label,
  amount,
  hint,
}: {
  icon: LucideIcon;
  label: ReactNode;
  amount: number | null | undefined;
  hint: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          asChild
          variant="outline"
          className="group min-h-12 w-full flex-wrap justify-between gap-x-3 rounded-xl bg-card px-2.5 text-sm hover:border-accent/50 active:border-accent motion-reduce:transition-none lg:min-h-9"
        >
          <button type="button">
            <span className="inline-flex items-center gap-1.5">
              <Icon
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-4 text-muted-foreground group-hover:text-accent group-focus-visible:text-accent"
              />
              {label}
            </span>
            <Badge
              variant="soft"
              className="px-1.5 py-0 text-sm font-semibold tabular-nums"
            >
              {funds(amount)}
            </Badge>
          </button>
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-60 px-2 py-1">{hint}</TooltipContent>
    </Tooltip>
  );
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
          className="ms-auto rounded-sm text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-accent focus-visible:text-accent focus-visible:outline-2 focus-visible:outline-ring"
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
  const [period, setPeriod] = useState("all");
  const budget = useQuery({
    ...budgetQueryOptions({ network }),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
  const chain = useQuery(homeChainQueryOptions(network));
  const data = budget.data;
  const cutoff = Date.parse(data?.votingDeadline ?? "");
  const pastEstimate = useClockValue((now) => Number(now >= cutoff)) === 1;
  const projectedCount = data?.enoughVotesAndFundsCount;
  const start = chain.data?.latestSuperblockHeight;
  const historyOptions = blocksQueryOptions({
    network,
    superblock: true,
    limit: 6,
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
  const pastBlocks =
    history.data?.resultSet
      .filter((block) => start != null && block.height < start)
      .slice(0, 5) ?? [];
  const previousBlock = pastBlocks[0];
  const historyPending =
    chain.isPending || (start != null && history.isPending);
  const pastRewards = useQueries({
    queries: pastBlocks.map(({ height }) => ({
      ...blockRewardQueryOptions({ network, height }),
      refetchInterval: false as const,
    })),
  });
  const lastBlock = history.data?.resultSet.find(
    (block) => block.height === start,
  );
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
    ...pastRewards,
  ];
  const nextTime = nextPayoutTime(lastBlock, previousBlock);
  const funding = useMemo(
    () => forecastFunding(proposals.rows, data, nextTime),
    [proposals.rows, data, nextTime],
  );
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8 sm:pt-8">
      <div className="dash-list-overview relative flex flex-col justify-between">
        <div className="flex min-w-0 flex-1 flex-col items-start px-4 sm:px-6">
          <div className="flex w-full flex-wrap items-center gap-2">
            <PageHeading
              className="dash-heading-scrim flex flex-wrap items-baseline gap-x-[0.25em]"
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
                        className="inline-flex items-baseline gap-1.5 rounded-sm hover:underline decoration-dotted decoration-1 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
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
            <div className="flex max-w-full flex-wrap items-center gap-2 [anchor-name:--budget-summary] sm:ms-auto sm:justify-end">
              <div className="max-w-full">
                <BudgetBadge
                  icon={ChartNoAxesColumn}
                  label={
                    <>
                      Passing
                      <span className="font-semibold tabular-nums">
                        {data ? formatNumber(data.enoughVotesCount) : "—"}
                      </span>
                      · Projected
                    </>
                  }
                  amount={data?.enoughVotesAndFundsTotal}
                  hint={
                    data && projectedCount != null
                      ? `${formatNumber(data.enoughVotesCount)} meet the vote threshold. Projected payouts cover ${formatNumber(projectedCount)}.`
                      : "Proposals meeting the vote threshold and projected payouts within budget."
                  }
                />
              </div>
              {Number.isFinite(cutoff) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge
                      asChild
                      variant="outline"
                      className="h-12 rounded-xl bg-card px-2.5 text-sm hover:border-accent/50 active:border-accent motion-reduce:transition-none lg:h-9"
                    >
                      <button type="button" className="group">
                        <Clock3
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className="size-4! text-muted-foreground group-hover:text-accent group-focus-visible:text-accent"
                        />
                        {pastEstimate ? "Next payout" : "Voting deadline"}{" "}
                        <Badge
                          variant="soft"
                          className="ms-auto px-1.5 py-0 text-sm tabular-nums"
                        >
                          <EstimatedCountdown
                            timestamp={pastEstimate ? nextTime : cutoff}
                            elapsed="Awaiting block"
                            showApproximation={pastEstimate}
                          />
                        </Badge>
                      </button>
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="whitespace-nowrap px-2 py-1">
                    Estimated voting cutoff:{" "}
                    <time dateTime={new Date(cutoff).toISOString()}>
                      {formatDateTime(cutoff, estimateDateOptions)}
                    </time>
                    {pastEstimate && (
                      <span className="block">
                        Awaiting the next superblock.
                      </span>
                    )}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
          <div className="flex w-full flex-1 items-center xl:grid xl:grid-cols-7 xl:gap-4">
            <div className="flex w-full flex-wrap items-center gap-2 pt-4 xl:col-span-4">
              <div className="grid max-w-full grid-cols-1 gap-2 lg:gap-1.5">
                {[
                  {
                    label: "Requested",
                    icon: Coins,
                    amount: data?.totalRequested,
                    hint: (
                      <>
                        {data &&
                          `${formatNumber(data.totalProposals)} proposals this cycle. `}
                        {data && data.totalRequested > data.totalBudget
                          ? `Over budget by ${funds(data.totalRequested - data.totalBudget)}.`
                          : "Total requested for the next superblock."}
                      </>
                    ),
                  },
                  {
                    label: "Remaining",
                    icon: Wallet,
                    amount: data?.remainingEnoughVotesAndFunds,
                    hint: "Cycle budget left after projected payouts.",
                  },
                ].map((metric) => (
                  <BudgetBadge key={metric.label} {...metric} />
                ))}
              </div>
              <div className="grid gap-2 lg:gap-1.5 [&>button]:h-12 lg:[&>button]:h-9 [&>button]:w-full [&>button]:justify-start [&>button]:rounded-xl [&>button]:px-2.5 [&>button]:text-sm [&>button:hover]:border-accent/50 [&>button:active]:border-accent [&>button]:motion-reduce:transition-none">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge asChild variant="outline" className="bg-card">
                      <button type="button" className="group">
                        <Vote
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className="size-4! text-muted-foreground group-hover:text-accent group-focus-visible:text-accent"
                        />
                        Needs{" "}
                        <Badge
                          variant="soft"
                          className={`ms-auto px-1.5 py-0 text-sm font-semibold tabular-nums ${data?.requiredVotes != null ? "bg-positive-brand/12 text-success" : "text-muted-foreground"}`}
                        >
                          {data?.requiredVotes == null
                            ? "—"
                            : formatNumber(data.requiredVotes)}
                        </Badge>{" "}
                        {data?.requiredVotes === 1 ? "vote" : "votes"}
                      </button>
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-56 px-2 py-1">
                    Required net votes: Yes − No.
                  </TooltipContent>
                </Tooltip>
              </div>
              <div
                className={`min-w-0 basis-full sm:ms-auto sm:max-w-md sm:flex-[1_1_12rem] ${
                  !history.data || pastBlocks.length === 5
                    ? "xl:absolute xl:end-6 xl:bottom-0 xl:w-[calc(42.857%_-_2rem)] xl:max-w-none xl:[position-anchor:--budget-summary] xl:supports-[width:anchor-size(width)]:w-[anchor-size(width)]"
                    : ""
                }`}
              >
                <label className="block font-semibold">
                  <span className="sr-only">
                    {period === "History"
                      ? "Search loaded proposals by name, author or hash"
                      : "Find a proposal by name, author, hash or payment address"}
                  </span>
                  <span className="group flex h-12 items-center gap-2 rounded-xl border border-border bg-card px-2.5 text-sm hover:border-muted-foreground/50 focus-within:outline-2 focus-within:outline-ring motion-safe:transition-colors motion-safe:duration-150 lg:h-9">
                    <Search
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground group-focus-within:text-accent"
                    />
                    <input
                      type="search"
                      placeholder={
                        period === "History"
                          ? "Search loaded proposals"
                          : proposals.query.data
                            ? `Search ${formatNumber(proposals.rows.length)} ${proposals.rows.length === 1 ? "proposal" : "proposals"}`
                            : "Search proposals"
                      }
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className="w-full min-w-0 bg-transparent text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground"
                    />
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>
        <header className="grid items-center [--payout-step:0.4rem] lg:[--payout-step:0.3125rem] min-[70rem]:[--payout-step:0.625rem] xl:pointer-events-none xl:-mt-20 xl:[--payout-step:1.25rem]">
          <ol
            className="relative -my-3 grid min-w-0 grid-flow-col auto-cols-[minmax(10rem,1fr)] items-start gap-4 overflow-x-auto scrollbar-hidden px-4 pt-6 pb-3 sm:px-6 lg:pt-5 xl:auto-cols-fr xl:overflow-visible"
            aria-label="Budget cycle"
          >
            {[
              {
                label: "Next payout",
                height: end,
                upcoming: true,
                heightPending: chain.isPending,
                amountPending: budget.isPending,
              },
              {
                label: "Last payout",
                height: start,
                treasury: lastReward.data?.treasury,
                timestamp: lastBlock?.timestamp,
                heightPending: chain.isPending,
                amountPending:
                  chain.isPending || (start != null && lastReward.isPending),
              },
              ...Array.from(
                { length: history.data ? pastBlocks.length : 5 },
                (_, slot) => {
                  const block = pastBlocks[slot];
                  return {
                    label: "Previous payout",
                    height: block?.height,
                    timestamp: block?.timestamp,
                    treasury: pastRewards[slot]?.data?.treasury,
                    heightPending: historyPending,
                    amountPending:
                      historyPending || pastRewards[slot]?.isPending,
                    upcoming: false,
                  };
                },
              ),
            ].map(
              (
                {
                  label,
                  height,
                  treasury,
                  timestamp,
                  upcoming,
                  heightPending,
                  amountPending,
                },
                index,
                steps,
              ) => (
                <li
                  key={height ?? `${label}-${steps.length - index}`}
                  className="min-w-0 xl:pointer-events-auto"
                  style={{
                    marginTop: `calc(${steps.length - 1 - index} * var(--payout-step))`,
                  }}
                >
                  <div
                    aria-busy={heightPending || amountPending}
                    className="flex flex-col justify-between gap-2 rounded-xl bg-card px-2 py-3 tabular-nums text-foreground shadow-[0_2px_10px_rgb(12_28_51/8%)] lg:gap-1 lg:py-1 min-[1360px]:px-3"
                  >
                    <span className="grid min-h-9 grid-cols-[auto_1fr] auto-rows-fr items-center gap-x-2 gap-y-1 text-xs font-medium">
                      <span
                        aria-hidden="true"
                        className="h-[11px] w-[10px] bg-current [mask:url('/icons/home/timeline-block.svg')_center/contain_no-repeat]"
                      />
                      {label === "Previous payout" && historyPending ? (
                        <SkeletonBar className="h-3 w-16" />
                      ) : label === "Previous payout" && timestamp ? (
                        <time dateTime={timestamp}>
                          {formatDateTime(timestamp, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </time>
                      ) : (
                        label
                      )}
                      <span className="col-span-2 flex items-center justify-between gap-1">
                        {upcoming && projectedCount != null && (
                          <span className="whitespace-nowrap text-[11px] font-normal text-muted-foreground">
                            {formatNumber(projectedCount)}{" "}
                            {projectedCount === 1 ? "proposal" : "proposals"}
                          </span>
                        )}
                        {!upcoming && height != null ? (
                          <Link
                            to="/blocks/$hashOrHeight"
                            params={{ hashOrHeight: String(height) }}
                            aria-label={`View block #${formatNumber(height)}`}
                            className="ms-auto rounded-sm text-accent underline-offset-4 hover:underline active:bg-action-subtle focus-visible:underline focus-visible:outline-2 focus-visible:outline-current"
                          >
                            #{formatNumber(height)}
                          </Link>
                        ) : upcoming && height != null ? (
                          <NextPayoutHeight
                            height={height}
                            timestamp={nextTime}
                          />
                        ) : heightPending ? (
                          <SkeletonBar className="ms-auto h-3 w-16" />
                        ) : (
                          <span className="ms-auto text-muted-foreground">
                            —
                          </span>
                        )}
                      </span>
                    </span>
                    {amountPending ? (
                      <div className="flex h-5 items-center">
                        <SkeletonBar className="h-3 w-20" />
                      </div>
                    ) : (
                      <strong className="text-sm font-semibold">
                        {upcoming && (
                          <span className="sr-only">Projected payout: </span>
                        )}
                        {upcoming
                          ? funds(data?.enoughVotesAndFundsTotal)
                          : funds(
                              treasury == null
                                ? null
                                : treasury / DUFFS_PER_DASH,
                              8,
                            )}
                      </strong>
                    )}
                  </div>
                  <div
                    data-upcoming={upcoming || undefined}
                    className="dash-timeline-track relative mt-1 pt-2.5 text-center text-[10px] text-muted-foreground before:right-0! after:absolute after:left-1/2 after:top-0 after:size-2 after:-translate-x-1/2 after:rounded-full after:bg-brand/70 [&_button]:text-center"
                  >
                    {index < steps.length - 1 && (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 32"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute bottom-[calc(100%-4px)] left-full h-(--payout-step) w-4 overflow-visible text-brand/45"
                      >
                        <path
                          d="M0 32H12V0H24"
                          fill="none"
                          stroke="currentColor"
                          strokeDasharray={upcoming ? "3 3" : undefined}
                        />
                      </svg>
                    )}
                    {historyPending && !timestamp ? (
                      <span className="grid h-[1lh] place-items-center">
                        <SkeletonBar className="h-2.5 w-10" />
                      </span>
                    ) : upcoming ? (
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
              ),
            )}
          </ol>
        </header>
      </div>
      <ProposalsSection
        {...proposals}
        period={period}
        setPeriod={setPeriod}
        clearSearch={() => setSearch("")}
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
        funding={funding}
      />
    </main>
  );
}
