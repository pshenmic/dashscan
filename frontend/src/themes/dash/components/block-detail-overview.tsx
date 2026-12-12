import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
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
import { Hint } from "@/components/ui/tooltip";
import { blockRewardQueryOptions } from "@/lib/api/blocks";
import {
  blockTransactionsQueryOptions,
  transactionsQueryOptions,
} from "@/lib/api/transactions";
import type { ApiBlock } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { PageHeading } from "@/themes/dash/components/page-heading";
import {
  metricDuffs,
  metricDuffsCompact,
  metricNumber,
} from "@/themes/dash/lib/home-metrics";
import { CopyButton } from "./copy-button";
import { InfoPopover } from "./info-popover";
import { SkeletonBar } from "./skeleton";

function RewardDistribution({
  shares,
}: {
  shares: { label: string; amount: number; fill: string }[];
}) {
  const treasury = shares.find((share) => share.label === "Treasury");
  const orderedShares = treasury
    ? [treasury, ...shares.filter((share) => share !== treasury)]
    : shares;
  return (
    <ul
      aria-label="Block reward distribution"
      className="flex w-full min-w-0 flex-col justify-between gap-2 self-stretch"
    >
      {!treasury && (
        <li aria-hidden="true" className="dash-heading-scrim w-full">
          <div className="flex h-7 gap-px overflow-hidden rounded-2xl border border-border">
            {shares.map(({ label, amount, fill }) => (
              <span
                key={label}
                style={{ flex: amount, backgroundColor: fill }}
              />
            ))}
          </div>
        </li>
      )}
      {orderedShares.map(({ label, amount, fill }) => (
        <li key={label} className="dash-heading-scrim w-full">
          <div
            className="flex min-h-7 w-full items-center justify-between gap-2 rounded-2xl border border-border py-0.5 pl-0.5 pr-2.5 text-sm"
            style={{
              backgroundColor: `color-mix(in srgb, ${fill} 22%, var(--card))`,
            }}
          >
            <span className="px-2 py-0.5 text-xs font-medium text-foreground">
              {label}
            </span>
            <span className="shrink-0 whitespace-nowrap text-right font-medium tabular-nums">
              {formatNumber(amount / 100_000_000, {
                minimumFractionDigits: 8,
                maximumFractionDigits: 8,
              })}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                DASH
              </span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function RewardAmount({ amount }: { amount: number }) {
  const exact = `${metricDuffs(amount)} DASH`;
  return (
    <InfoPopover label={exact} trigger={`${metricDuffsCompact(amount)} DASH`}>
      {exact}
    </InfoPopover>
  );
}

function HashValue({ value, label }: { value: string; label: string }) {
  return (
    <div className="dash-heading-scrim flex min-w-0 items-center gap-1">
      <Hint content={value}>
        <span className="dash-data-mono min-w-0 flex-1 truncate text-sm">
          {value}
        </span>
      </Hint>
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
  page,
  limit,
  navigation,
}: {
  block: ApiBlock;
  network: Network;
  page: number;
  limit: number;
  navigation: ReactNode;
}) {
  const reward = useQuery(
    blockRewardQueryOptions({ network, height: block.height }),
  );
  const pageStatus = useInfiniteQuery({
    ...blockTransactionsQueryOptions(network, block, page, limit),
    select: (data) =>
      data.pages[0]?.resultSet.find(
        (row) => row.blockHash === block.hash && row.chainLocked != null,
      )?.chainLocked ?? null,
  });
  const confirmedByTable = pageStatus.data === true;
  const status = useQuery({
    ...transactionsQueryOptions({
      network,
      blockHeight: block.height,
      page: 1,
      limit: 1,
      order: "asc",
    }),
    enabled: !pageStatus.isPending && !confirmedByTable,
    refetchInterval: confirmedByTable ? false : 30_000,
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
            fill: "var(--chart-2)",
          },
        ].filter(({ amount }) => amount > 0)
      : null;
  const chainLocked =
    confirmedByTable ||
    (firstTransaction?.blockHash === block.hash
      ? firstTransaction.chainLocked
      : pageStatus.data);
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
      icon: chainLocked === true ? ShieldCheck : Shield,
      label: (
        <InfoPopover label="ChainLock" trigger="ChainLock" side="right">
          A ChainLock is a masternode quorum signature for a block. Dash Core
          nodes reject competing blocks at the locked height.
        </InfoPopover>
      ),
      value:
        chainLocked == null && status.isPending ? (
          <SkeletonBar className="w-16" />
        ) : !confirmedByTable && status.isError ? (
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
            <div className="isolate">
              <h3 className="relative z-10 text-sm font-semibold">
                <InfoPopover label="Reward" trigger="Reward" side="right">
                  Includes transaction fees. The Platform credit pool is part of
                  the masternode reward. Treasury payouts fund approved
                  proposals in superblocks only.
                </InfoPopover>
              </h3>
              <p className="dash-heading-scrim mt-1 min-h-8 sm:min-h-9 break-words text-2xl font-bold tabular-nums text-accent sm:text-3xl">
                {reward.isPending ? (
                  <SkeletonBar className="w-24" />
                ) : reward.isError ? (
                  <Retry onClick={() => void reward.refetch()} />
                ) : totalReward != null ? (
                  <RewardAmount amount={totalReward} />
                ) : (
                  "—"
                )}
              </p>
            </div>
            <dl className="min-w-0 max-w-full justify-self-end space-y-1 text-sm">
              <dt className="dash-heading-scrim text-muted-foreground">
                <InfoPopover
                  label="Transaction fees"
                  side="right"
                  trigger="Transaction fees"
                >
                  Total fees paid by transactions in this block. Already
                  included in the block reward.
                </InfoPopover>
              </dt>
              <dd className="dash-heading-scrim text-xl font-bold tabular-nums text-accent sm:text-2xl">
                {reward.isPending ? (
                  <SkeletonBar className="w-24" />
                ) : payout?.fees != null ? (
                  <RewardAmount amount={payout.fees} />
                ) : (
                  "—"
                )}
              </dd>
            </dl>
          </div>
          <div className="mt-3 grid min-h-[7.25rem] flex-1 items-center border-t border-border pt-3">
            {reward.isPending ? (
              <SkeletonBar className="h-20 w-full rounded-2xl" />
            ) : shares?.length && totalReward != null && totalReward > 0 ? (
              <RewardDistribution shares={shares} />
            ) : (
              <p className="dash-heading-scrim text-sm text-muted-foreground">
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
