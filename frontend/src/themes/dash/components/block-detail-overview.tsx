import { useQuery } from "@tanstack/react-query";
import {
  Box,
  Gauge,
  Hash,
  Layers,
  Shield,
  ShieldCheck,
  Tag,
} from "lucide-react";
import type { ReactNode } from "react";
import { RelativeTime } from "@/components/relative-time";
import { blockRewardQueryOptions } from "@/lib/api/blocks";
import { transactionsQueryOptions } from "@/lib/api/transactions";
import type { ApiBlock } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { metricDuffs, metricNumber } from "@/themes/dash/lib/home-metrics";
import { CopyButton } from "./copy-button";
import { InfoPopover } from "./info-popover";
import { SkeletonBar } from "./skeleton";

function HashValue({ value, label }: { value: string; label: string }) {
  return (
    <div className="dash-heading-scrim flex min-w-0 items-center gap-1">
      <span
        title={value}
        className="dash-data-mono min-w-0 flex-1 truncate text-sm"
      >
        {value}
      </span>
      <CopyButton value={value} label={`Copy ${label}`} />
    </div>
  );
}

function Retry({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-sm text-accent underline"
    >
      Retry
    </button>
  );
}

export function BlockDetailOverview({
  block,
  network,
  navigation,
}: {
  block: ApiBlock;
  network: Network;
  navigation: ReactNode;
}) {
  const reward = useQuery(
    blockRewardQueryOptions({ network, height: block.height }),
  );
  const status = useQuery({
    ...transactionsQueryOptions({
      network,
      blockHeight: block.height,
      page: 1,
      limit: 1,
      order: "asc",
    }),
    refetchInterval: 30_000,
  });
  const firstTransaction = status.data?.resultSet[0];
  const payout = reward.data;
  const totalReward =
    payout?.miner != null &&
    payout.masternode != null &&
    payout.treasury != null
      ? payout.miner + payout.masternode + payout.treasury
      : null;
  const shares =
    payout?.miner != null &&
    payout.masternode != null &&
    payout.platform != null &&
    payout.treasury != null &&
    payout.platform <= payout.masternode
      ? [
          { label: "Miner", amount: payout.miner, fill: "var(--chart-1)" },
          {
            label: "Masternode",
            amount: payout.masternode - payout.platform,
            fill: "var(--chart-5)",
          },
          {
            label: "Platform credit pool",
            amount: payout.platform,
            fill: "var(--chart-4)",
          },
          {
            label: "Treasury",
            amount: payout.treasury,
            fill: "var(--muted-foreground)",
          },
        ].filter(({ amount }) => amount > 0)
      : null;
  const chainLocked =
    firstTransaction?.blockHash === block.hash
      ? firstTransaction.chainLocked
      : null;
  const metrics = [
    {
      key: "version",
      label: "Block version",
      icon: Tag,
      value: metricNumber(block.version, 0),
    },
    {
      key: "confirmations",
      icon: Layers,
      label: (
        <InfoPopover label="Confirmations" trigger="Confirmations" side="right">
          Starts at 1 for the latest block. Each new block added after it
          increases the count by 1.
        </InfoPopover>
      ),
      value: metricNumber(block.confirmations, 0),
    },
    {
      key: "size",
      icon: Box,
      label: "Size",
      value: (
        <>
          {metricNumber(block.size, 0)}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            bytes
          </span>
        </>
      ),
    },
    {
      key: "nonce",
      label: "Nonce",
      icon: Hash,
      value: metricNumber(Number(block.nonce), 0),
    },
    {
      key: "difficulty",
      label: "Difficulty",
      icon: Gauge,
      value: Number.isFinite(block.difficulty) ? (
        <InfoPopover
          label="Mining difficulty, show full value"
          trigger={formatNumber(block.difficulty, {
            notation: "compact",
            maximumSignificantDigits: 4,
          })}
        >
          {formatNumber(block.difficulty, { maximumSignificantDigits: 17 })} ·
          Mining difficulty relative to difficulty 1.
        </InfoPopover>
      ) : (
        "—"
      ),
    },
    {
      key: "chainlock",
      icon: chainLocked === true && !status.isError ? ShieldCheck : Shield,
      label: (
        <InfoPopover label="ChainLock" trigger="ChainLock" side="right">
          A ChainLock is a masternode quorum signature for a block. Dash Core
          nodes reject competing blocks at the locked height.
        </InfoPopover>
      ),
      value: status.isPending ? (
        <SkeletonBar className="w-16" />
      ) : status.isError ? (
        <Retry onClick={() => void status.refetch()} />
      ) : chainLocked == null ? (
        "—"
      ) : chainLocked ? (
        <span className="text-success">Locked</span>
      ) : (
        "Not locked"
      ),
    },
  ];

  return (
    <div className="dash-list-overview dash-block-layout items-stretch gap-x-6 gap-y-3 lg:gap-x-10">
      <section
        aria-label="Block metadata"
        className="flex min-w-0 flex-col gap-2"
      >
        <PageHeading label={block.superblock === true ? "Superblock" : "Block"}>
          <span className="whitespace-nowrap">
            #{metricNumber(block.height, 0)}
          </span>
        </PageHeading>
        <div className="flex flex-1 flex-col px-4 py-3 lg:py-2">
          <div className="flex flex-1 flex-col justify-between gap-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1">
              <div className="min-w-0 text-sm tabular-nums">
                <InfoPopover
                  triggerClassName="inline-flex min-h-10 max-w-full items-center rounded-xl border border-border bg-card px-2 text-accent shadow-[var(--card-shadow)] hover:text-primary sm:px-3 pointer-coarse:min-h-11"
                  label={`Block timestamp: ${formatDateTime(block.timestamp)}`}
                  trigger={
                    <time dateTime={block.timestamp}>
                      {formatDateTime(block.timestamp, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  }
                >
                  {formatDateTime(block.timestamp, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hourCycle: "h23",
                    timeZoneName: "short",
                  })}
                  {" · "}
                  <RelativeTime timestamp={block.timestamp} />
                </InfoPopover>
              </div>
              <div className="col-start-2 row-start-1 justify-self-end">
                {navigation}
              </div>
            </div>
            <dl className="dash-block-metrics [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-1 [&>div]:whitespace-nowrap [&>div]:rounded-xl [&>div]:border [&>div]:border-border [&>div]:bg-card [&>div]:px-2 [&>div]:py-1">
              {metrics.map(({ key, label, icon: Icon, value }) => (
                <div key={key}>
                  <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Icon
                      aria-hidden="true"
                      className={`size-3.5 shrink-0 ${key === "chainlock" && Icon === ShieldCheck ? "text-success" : ""}`}
                    />
                    {label}
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <dl className="grid gap-y-1 border-t border-border pt-2">
              {[
                { label: "Block hash", value: block.hash },
                {
                  label: "Merkle root",
                  value: block.merkleRoot,
                  description:
                    "A single hash derived from all transaction IDs in this block. It can be used to verify that a transaction is included.",
                },
              ].map(({ label, value, description }) => (
                <div
                  key={label}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-2"
                >
                  <dt className="dash-heading-scrim text-xs font-medium text-muted-foreground">
                    {description ? (
                      <InfoPopover label={label} trigger={label} side="right">
                        {description}
                      </InfoPopover>
                    ) : (
                      label
                    )}
                  </dt>
                  <dd className="min-w-0">
                    <HashValue value={value} label={label} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
      <section aria-label="Block summary" className="flex min-w-0 flex-col">
        <div className="flex flex-1 flex-col px-4 py-3 lg:py-2">
          <div className="grid grid-cols-1 items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <h3 className="text-sm font-semibold">
                <InfoPopover
                  label="Block Reward"
                  trigger="Block Reward"
                  side="right"
                >
                  Includes transaction fees. The Platform credit pool is part of
                  the masternode reward. Treasury payouts fund approved
                  proposals in superblocks only.
                </InfoPopover>
              </h3>
              <p className="mt-1 min-h-8 sm:min-h-9 break-words text-2xl font-bold tabular-nums text-accent sm:text-3xl">
                {reward.isPending ? (
                  <SkeletonBar className="w-24" />
                ) : reward.isError ? (
                  <Retry onClick={() => void reward.refetch()} />
                ) : totalReward != null ? (
                  `${metricDuffs(totalReward)} DASH`
                ) : (
                  "—"
                )}
              </p>
            </div>
            <dl className="relative w-max min-w-0 max-w-full -translate-y-1 justify-self-end space-y-1 rounded-3xl border border-border bg-card px-5 py-3 text-sm sm:-translate-y-2 sm:px-6">
              <dt className="text-muted-foreground">
                <InfoPopover
                  label="Transaction fees"
                  side="right"
                  trigger="Transaction fees"
                >
                  Total fees paid by transactions in this block. Already
                  included in the block reward.
                </InfoPopover>
              </dt>
              <dd
                className="truncate text-lg font-semibold tabular-nums text-foreground"
                title={
                  payout?.fees != null
                    ? `${metricDuffs(payout.fees)} DASH`
                    : undefined
                }
              >
                {reward.isPending ? (
                  <SkeletonBar className="w-24" />
                ) : payout?.fees != null ? (
                  `${metricDuffs(payout.fees)} DASH`
                ) : (
                  "—"
                )}
              </dd>
            </dl>
          </div>
          <div className="mt-3 grid min-h-[7.25rem] flex-1 items-center border-t border-border pt-3">
            {reward.isPending ? (
              <SkeletonBar className="h-20 w-full rounded-2xl" />
            ) : shares && totalReward != null && totalReward > 0 ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                {shares.map(({ label, amount, fill }) => (
                  <div key={label} className="grid min-w-0 gap-y-0.5 text-sm">
                    <dt className="text-xs font-medium text-foreground">
                      {label}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {metricDuffs(amount)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        DASH
                      </span>
                    </dd>
                    <div
                      aria-hidden="true"
                      className="col-span-full h-1.5 overflow-hidden rounded-full bg-secondary"
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(amount / totalReward) * 100}%`,
                          backgroundColor: fill,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                {totalReward === 0
                  ? "No payouts in this block."
                  : "Reward breakdown unavailable."}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
