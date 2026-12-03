import { useQuery } from "@tanstack/react-query";
import { Gauge, Layers, Shuffle, Signature } from "lucide-react";
import { useId } from "react";
import { transactionsBreakdown24hQueryOptions } from "@/lib/api/stats";
import { homeChainQueryOptions } from "@/lib/home";
import type { Network } from "@/lib/store";
import { PageHeading } from "@/themes/dash/components/page-heading";
import {
  metricDuffs,
  metricDuffsCompact,
  metricNumber,
} from "@/themes/dash/lib/home-metrics";
import { InfoPopover } from "./info-popover";
import { SkeletonBar } from "./skeleton";
import { TransactionActivityPanel } from "./transaction-activity-panel";
import { TransactionTypeCatalog } from "./transaction-type-catalog";

export function TransactionsOverview({ network }: { network: Network }) {
  const titleId = useId();
  const chain = useQuery(homeChainQueryOptions(network));
  const breakdown = useQuery({
    ...transactionsBreakdown24hQueryOptions({ network }),
    refetchInterval: 60_000,
  });
  return (
    <section
      aria-labelledby={titleId}
      className="dash-stats-overview grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
    >
      <div className="flex min-w-0 flex-col gap-2 xl:self-stretch xl:pb-5">
        <div>
          <PageHeading id={titleId} label="Transactions">
            Stats{" "}
            <span className="inline-block whitespace-nowrap text-base font-medium text-muted-foreground">
              &amp; Types
            </span>
          </PageHeading>
        </div>
        <TransactionTypeCatalog />
        <dl className="mt-auto flex flex-wrap gap-2 pt-2">
          {[
            {
              label: "Mempool",
              icon: Layers,
              value: metricNumber(chain.data?.mempoolSize, 0),
              loading: chain.isPending,
              description:
                "Transactions in this node’s mempool, not yet included in a block.",
            },
            {
              label: "CoinJoin · 24H",
              icon: Shuffle,
              value: metricNumber(breakdown.data?.coinjoin, 0),
              loading: breakdown.isPending,
              description:
                "Confirmed transactions identified as CoinJoin in the last 24 hours.",
            },
            {
              label: "Multisig · 24H",
              icon: Signature,
              value: metricNumber(breakdown.data?.multisig, 0),
              loading: breakdown.isPending,
              description:
                "Confirmed transactions identified as multisig in the last 24 hours.",
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="flex min-h-8 flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-full border border-border bg-card px-3"
            >
              <dt className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                <metric.icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                />
                <InfoPopover label={metric.label} trigger={metric.label}>
                  {metric.description}
                </InfoPopover>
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
          <dl className="flex flex-wrap items-center justify-between gap-2">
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
      {(chain.isError || breakdown.isError) && (
        <p role="alert" className="col-span-full text-sm text-destructive">
          Could not refresh transaction statistics.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              void chain.refetch();
              void breakdown.refetch();
            }}
          >
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
