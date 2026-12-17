import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Gauge, Layers, Shuffle, Signature } from "lucide-react";
import { useId } from "react";
import { Hint } from "@/components/ui/tooltip";
import { transactionsBreakdown24hQueryOptions } from "@/lib/api/stats";
import { homeChainQueryOptions } from "@/lib/home";
import type { Network } from "@/lib/store";
import { cn } from "@/lib/utils";
import { PageHeading } from "@/themes/dash/components/page-heading";
import {
  metricDuffs,
  metricDuffsCompact,
  metricNumber,
} from "@/themes/dash/lib/home-metrics";
import { mempoolSearch } from "@/themes/dash/lib/transaction-metrics";
import { InfoPopover } from "./info-popover";
import { SkeletonBar } from "./skeleton";
import { TransactionActivityPanel } from "./transaction-activity-panel";
import { TransactionTypeCatalog } from "./transaction-type-catalog";

export function TransactionsOverview({ network }: { network: Network }) {
  const titleId = useId();
  const navigate = useNavigate({ from: "/transactions/" });
  const search = useSearch({ from: "/transactions/" });
  const unconfirmed = search.confirmations === "unconfirmed";
  const toggleAttribute = (key: "coinjoin" | "multisig") =>
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        confirmations:
          previous.confirmations === "unconfirmed"
            ? undefined
            : previous.confirmations,
        [key]: previous[key] ? undefined : true,
      }),
      resetScroll: false,
    });
  const chain = useQuery(homeChainQueryOptions(network));
  const breakdown = useQuery({
    ...transactionsBreakdown24hQueryOptions({ network }),
    refetchInterval: 60_000,
  });
  return (
    <section
      aria-labelledby={titleId}
      className="dash-list-overview dash-stats-overview grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-6"
    >
      <div className="flex min-w-0 flex-col gap-2 px-4 sm:px-6 lg:pr-0 xl:self-stretch xl:pb-5">
        <PageHeading
          id={titleId}
          label="Transactions"
          className="dash-heading-scrim"
        >
          Stats{" "}
          <span className="inline-block whitespace-nowrap text-base font-medium text-muted-foreground">
            &amp; Types
          </span>
        </PageHeading>
        <TransactionTypeCatalog />
        <dl className="mt-auto flex flex-wrap gap-2 pt-2">
          {[
            {
              label: "Mempool",
              active: unconfirmed,
              onClick: () =>
                void navigate({
                  search: (previous) =>
                    unconfirmed
                      ? { ...previous, page: 1, confirmations: undefined }
                      : mempoolSearch(previous),
                  resetScroll: false,
                }),
              icon: Layers,
              value: metricNumber(chain.data?.mempoolSize, 0),
              loading: chain.isPending,
              description: unconfirmed
                ? "Show all transactions"
                : "Show unconfirmed transactions",
            },
            {
              label: "CoinJoin · 24H",
              active: search.coinjoin === true,
              onClick: () => toggleAttribute("coinjoin"),
              icon: Shuffle,
              value: metricNumber(breakdown.data?.coinjoin, 0),
              loading: breakdown.isPending,
              description: "24h count. Filter by CoinJoin across all dates.",
            },
            {
              label: "Multisig · 24H",
              active: search.multisig === true,
              onClick: () => toggleAttribute("multisig"),
              icon: Signature,
              value: metricNumber(breakdown.data?.multisig, 0),
              loading: breakdown.isPending,
              description: "24h count. Filter by Multisig across all dates.",
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className={cn(
                "relative flex min-h-8 flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-full border border-border bg-card px-3 xl:gap-1.5 xl:px-2 2xl:gap-3 2xl:px-3",
                "hover:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                metric.active && "border-accent bg-action-subtle",
              )}
            >
              <dt className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                <metric.icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                />
                <Hint content={metric.description}>
                  <button
                    type="button"
                    aria-pressed={metric.active}
                    className="cursor-pointer outline-none after:absolute after:inset-0 after:rounded-full aria-pressed:text-accent"
                    onClick={metric.onClick}
                  >
                    {metric.label}
                  </button>
                </Hint>
              </dt>
              <dd className="min-w-[2ch] text-right text-base font-semibold tabular-nums">
                {metric.loading ? (
                  <SkeletonBar className="w-6" />
                ) : (
                  metric.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <TransactionActivityPanel
        network={network}
        currentRateBadge={
          <div className="ml-auto inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-2 text-xs">
            <Gauge
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
            />
            <InfoPopover label="Current TPS" trigger="Current TPS">
              Average transaction rate over the latest 20 blocks.
            </InfoPopover>
            {chain.isPending ? (
              <SkeletonBar className="w-12" />
            ) : (
              <span className="font-semibold tabular-nums">
                {metricNumber(chain.data?.transactionsPerSecond)}
                {chain.data?.transactionsPerSecond != null && " Tx/s"}
              </span>
            )}
          </div>
        }
        feeSummary={
          <dl className="flex flex-col items-start gap-2 [&>:last-child]:self-end @sm:flex-row @sm:flex-wrap @sm:items-center @sm:justify-between">
            {[
              {
                label: "Total fees · 24H",
                value: metricDuffsCompact(breakdown.data?.fees),
                exact: metricDuffs(breakdown.data?.fees),
                description:
                  "Total known transaction fees in the last 24 hours, excluding coinbase.",
              },
              {
                label: "Avg/tx · 24H",
                value: metricDuffsCompact(breakdown.data?.averageFee),
                exact: metricDuffs(breakdown.data?.averageFee),
                description:
                  "Average across transactions with a known fee in the last 24 hours, excluding coinbase.",
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-2"
              >
                <dt className="text-xs font-medium text-muted-foreground">
                  <InfoPopover label={metric.label} trigger={metric.label}>
                    {metric.description}
                    {metric.exact !== "—" && (
                      <p className="mt-2 font-medium tabular-nums">
                        {metric.exact} DASH
                      </p>
                    )}
                  </InfoPopover>
                </dt>
                <dd className="whitespace-nowrap text-xs font-semibold tabular-nums">
                  {breakdown.isPending ? (
                    <SkeletonBar className="w-24" />
                  ) : (
                    <span className="inline-flex items-baseline gap-x-1 whitespace-nowrap">
                      {metric.value}{" "}
                      {metric.value !== "—" && (
                        <span className="text-xs font-medium text-muted-foreground">
                          DASH
                        </span>
                      )}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        }
      />
    </section>
  );
}
