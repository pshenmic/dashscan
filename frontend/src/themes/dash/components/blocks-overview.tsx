import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Coins, Database, Gauge, ReceiptText } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Hint } from "@/components/ui/tooltip";
import { blockRewardQueryOptions } from "@/lib/api/blocks";
import { homeBlocksQueryOptions, homeChainQueryOptions } from "@/lib/home";
import type { Network } from "@/lib/store";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { useNewBlocks } from "@/themes/dash/hooks/use-new-blocks";
import {
  metricBytes,
  metricDuffs,
  metricNumber,
} from "@/themes/dash/lib/home-metrics";
import { BlocksTimeline } from "./blocks-timeline";
import { InfoPopover } from "./info-popover";
import { MetricCard } from "./metric-card";
import { SkeletonBar } from "./skeleton";
import { TransactionHistoryPanel } from "./transaction-history-panel";

function MetricValue({ value, unit }: { value: string; unit?: string }) {
  const number = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  useEffect(() => {
    const changed = previous.current !== value && previous.current !== "—";
    previous.current = value;
    if (
      !changed ||
      value === "—" ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    )
      return;
    const motion = number.current?.animate(
      [{ transform: "translateY(0.12em)" }, { transform: "translateY(0)" }],
      { duration: 180, easing: "ease-out" },
    );
    return () => motion?.cancel();
  }, [value]);
  return (
    <span>
      <span ref={number} className="inline-block tabular-nums">
        {value}
      </span>
      {unit && value !== "—" && (
        <span className="font-medium text-muted-foreground"> {unit}</span>
      )}
    </span>
  );
}

function Height({
  value,
  className = "",
}: {
  value: number | null | undefined;
  className?: string;
}) {
  return value == null ? (
    "—"
  ) : (
    <Link
      to="/blocks/$hashOrHeight"
      params={{ hashOrHeight: String(value) }}
      className={`underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-ring ${className}`}
    >
      #{metricNumber(value, 0)}
    </Link>
  );
}

export function BlocksOverview({ network }: { network: Network }) {
  const titleId = useId();
  const chain = useQuery(homeChainQueryOptions(network));
  const blocksQuery = useQuery(homeBlocksQueryOptions(network));
  const newHashes = useNewBlocks(blocksQuery.data?.resultSet, network);
  const blocks = [...(blocksQuery.data?.resultSet ?? [])].sort(
    (first, second) => second.height - first.height,
  );
  const latest = blocks[0]?.height ?? chain.data?.latestHeight;
  const averageSize = blocks.length
    ? blocks.reduce((total, block) => total + block.size, 0) / blocks.length
    : null;
  const averageDifficulty = blocks.length
    ? blocks.reduce((total, block) => total + block.difficulty, 0) /
      blocks.length
    : null;
  const feeTotal = blocks.reduce(
    (total, block) => total + (block.fees ?? 0),
    0,
  );
  const averageFees =
    blocks.length > 0 &&
    blocks.every(
      (block) =>
        block.fees != null &&
        Number.isSafeInteger(block.fees) &&
        block.fees >= 0,
    ) &&
    Number.isSafeInteger(feeTotal)
      ? Math.round(feeTotal / blocks.length)
      : null;
  const [chainSize, chainSizeUnit] = metricBytes(chain.data?.sizeOnDisk).split(
    " ",
  );
  const sampleDescription = `Average over the latest ${blocks.length} loaded blocks.`;
  const reward = useQuery({
    ...blockRewardQueryOptions({
      network,
      height: latest,
    }),
    placeholderData: (previous, query) =>
      latest != null &&
      query?.queryKey[1] === network &&
      previous?.height != null &&
      previous.height === query.queryKey[2]
        ? previous
        : undefined,
  });
  const rewardHeight = reward.isPlaceholderData ? reward.data?.height : latest;
  return (
    <section
      aria-labelledby={titleId}
      className="dash-list-overview dash-stats-overview grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
    >
      <div className="flex min-w-0 flex-col gap-3 pl-1 sm:pl-3 xl:gap-2">
        <PageHeading
          id={titleId}
          label="Blocks"
          className="dash-heading-scrim ml-3"
        >
          Stats{" "}
          <span className="inline-block whitespace-nowrap text-base font-medium text-muted-foreground">
            &amp; Timeline
          </span>
        </PageHeading>
        <div className="grid min-w-0 auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2">
          <MetricCard
            compact
            label="Blockchain Size"
            icon={Database}
            description="Disk space used by this node’s block and undo files, not the total storage used by the network."
            detail={
              <InfoPopover
                label="About average block size"
                trigger={
                  <>
                    <span className="rounded-lg bg-secondary px-2 py-1 text-muted-foreground">
                      Avg block
                    </span>{" "}
                    <span className="font-medium text-foreground">
                      {metricBytes(averageSize)}
                    </span>
                  </>
                }
              >
                {sampleDescription}
              </InfoPopover>
            }
          >
            <MetricValue value={chainSize} unit={chainSizeUnit} />
          </MetricCard>
          <MetricCard
            compact
            label="Difficulty"
            icon={Gauge}
            description="Current mining difficulty reported by Dash Core. Difficulty has no unit."
            detail={
              <InfoPopover
                label="About average difficulty"
                trigger={
                  <>
                    <span className="rounded-lg bg-secondary px-2 py-1 text-muted-foreground">
                      Avg · {blocks.length || "—"} blocks
                    </span>{" "}
                    <span className="font-medium text-foreground">
                      {metricNumber(averageDifficulty, 4)}
                    </span>
                  </>
                }
              >
                {sampleDescription}
              </InfoPopover>
            }
          >
            <MetricValue value={metricNumber(chain.data?.difficulty, 4)} />
          </MetricCard>
          {(
            [
              ["Block Reward", "subsidy", Coins],
              ["Block Fees", "fees", ReceiptText],
            ] as const
          ).map(([label, field, icon]) => (
            <MetricCard
              compact
              key={field}
              label={label}
              icon={icon}
              description={
                field === "subsidy"
                  ? `Block #${metricNumber(rewardHeight, 0)} reward, excluding transaction fees and treasury payouts.`
                  : `Transaction fees for block #${metricNumber(rewardHeight, 0)}, excluding the block reward.`
              }
              detail={
                field === "subsidy" ? (
                  <>
                    <span className="rounded-lg bg-secondary px-2 py-1 text-muted-foreground">
                      Block
                    </span>
                    <Height value={rewardHeight} />
                  </>
                ) : (
                  <InfoPopover
                    label="About average block fees"
                    trigger={
                      <>
                        <span className="rounded-lg bg-secondary px-2 py-1 text-muted-foreground">
                          Avg/block
                        </span>{" "}
                        <span className="font-medium text-foreground">
                          <MetricValue
                            value={metricDuffs(averageFees)}
                            unit="DASH"
                          />
                        </span>
                      </>
                    }
                  >
                    {averageFees == null
                      ? "A complete fee sample is not available."
                      : `${sampleDescription} Rounded to the nearest duff.`}
                  </InfoPopover>
                )
              }
            >
              {reward.data == null &&
              (reward.isLoading || (latest == null && chain.isPending)) ? (
                <SkeletonBar className="h-7 w-28" />
              ) : reward.data != null &&
                reward.data.height === rewardHeight &&
                reward.data[field] != null ? (
                <Hint
                  content={`${metricDuffs(reward.data[field])} DASH · Block #${rewardHeight}`}
                >
                  <span>
                    <MetricValue
                      value={metricDuffs(
                        reward.data[field],
                        field === "subsidy" ? 2 : 8,
                      )}
                      unit="DASH"
                    />
                  </span>
                </Hint>
              ) : (
                <Hint content="Not available">
                  <span className="text-muted-foreground">—</span>
                </Hint>
              )}
            </MetricCard>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3 sm:px-2 lg:pl-0 xl:gap-2">
        <div className="dash-heading-scrim ml-4 flex flex-wrap items-baseline gap-2 text-base font-medium text-muted-foreground">
          <InfoPopover label="Latest Superblock" trigger="Latest Superblock">
            A Dash block that pays funded proposals.
          </InfoPopover>
          <Height
            value={chain.data?.latestSuperblockHeight}
            className="whitespace-nowrap rounded-xl bg-positive-brand/12 px-3 py-1 text-xs font-semibold tabular-nums text-success"
          />
        </div>
        <BlocksTimeline
          compact
          blocks={blocks}
          blockTime={chain.data?.blockTime}
          newHashes={newHashes}
          loading={blocksQuery.isPending}
          error={blocksQuery.isError}
        />
        <TransactionHistoryPanel network={network} title="Block Transactions" />
      </div>
    </section>
  );
}
