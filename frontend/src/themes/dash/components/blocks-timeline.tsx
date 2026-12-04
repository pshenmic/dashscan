import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ApiBlock } from "@/lib/api/types";
import { metricBytes, metricNumber } from "@/themes/dash/lib/home-metrics";
import { BlockAge } from "./block-age";
import { SkeletonBar } from "./skeleton";

function formatInterval(seconds: number) {
  return `${metricNumber(Math.floor(seconds / 60), 0)}m ${String(seconds % 60).padStart(2, "0")}s`;
}

export function BlocksTimeline({
  blocks,
  blockTime,
  newHashes = [],
  highlightLatest = false,
  loading,
  error,
  onRetry,
}: {
  blocks: ApiBlock[];
  blockTime?: number | null;
  newHashes?: string[];
  highlightLatest?: boolean;
  loading: boolean;
  error: boolean;
  onRetry?: () => void;
}) {
  const latest = blocks[0];
  const timeline = blocks.slice(0, 3).reverse();
  const averageSeconds =
    blockTime != null && Number.isFinite(blockTime) && blockTime > 0
      ? Math.round(blockTime / 1000)
      : null;
  const averageInterval =
    averageSeconds == null ? "—" : formatInterval(averageSeconds);
  const upcoming = latest
    ? ["Next block", "Following block"].map((label, index) => ({
        height: latest.height + index + 1,
        label,
        estimate:
          averageSeconds == null
            ? null
            : formatInterval(averageSeconds * (index + 1)),
      }))
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-[2rem] font-medium leading-[1.1]">Timeline</h3>
            {onRetry && error && blocks.length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Retry timeline"
                    onClick={onRetry}
                    className="rounded p-1 text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  Showing last blocks. Click to retry.
                </TooltipContent>
              </Tooltip>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="dash-label-small rounded-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                Avg interval · {averageInterval}
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              Average interval over the latest 20 indexed blocks, used for the
              upcoming estimates. Mining times are random, not scheduled.
            </TooltipContent>
          </Tooltip>
        </div>
        <p className="mt-2 text-base font-medium leading-[1.1] text-muted-foreground">
          Recently mined blocks and estimated waiting times.
        </p>
      </div>
      <div className="flex min-h-[110px] flex-col justify-center">
        {loading && !blocks.length ? (
          <output className="flex gap-6 overflow-hidden px-4 pb-9">
            <span className="sr-only">Loading blocks…</span>
            {["first", "second", "latest", "next", "following"].map((slot) => (
              <SkeletonBar
                key={slot}
                className="h-[74px] min-w-40 flex-1 rounded-xl"
              />
            ))}
          </output>
        ) : error && !blocks.length ? (
          <p role="alert" className="dash-body-compact text-destructive">
            Blocks are unavailable.{" "}
            {onRetry && (
              <button type="button" className="underline" onClick={onRetry}>
                Try again
              </button>
            )}
          </p>
        ) : !blocks.length ? (
          <p className="dash-body-compact text-muted-foreground">
            No blocks found.
          </p>
        ) : (
          <ol
            aria-label="Recent blocks and upcoming heights"
            className="-my-6 flex gap-6 overflow-x-auto scrollbar-hidden scroll-px-4 px-4 py-6 [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%_-_12px),transparent)] forced-colors:[mask-image:none]"
          >
            {timeline.map((block) => (
              <li key={block.hash} className="min-w-max flex-1 rounded-xl">
                <Link
                  to="/blocks/$hashOrHeight"
                  params={{ hashOrHeight: block.hash }}
                  data-new-block={newHashes.includes(block.hash) || undefined}
                  className={`dash-timeline-block relative flex h-[74px] min-w-40 flex-col justify-between gap-3 rounded-xl p-3 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${!highlightLatest || block.hash === latest.hash ? "bg-action-solid text-primary-foreground" : "bg-card text-foreground inset-ring inset-ring-border hover:inset-ring-accent"}`}
                >
                  <span className="flex items-center justify-between gap-2 whitespace-nowrap text-xs font-medium">
                    <span
                      aria-hidden="true"
                      className="h-[11px] w-[10px] shrink-0 bg-current [mask:url('/icons/home/timeline-block.svg')_center/contain_no-repeat]"
                    />
                    <span data-timeline-height>
                      #{metricNumber(block.height, 0)}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-2 whitespace-nowrap text-xs">
                    <span className="shrink-0 text-sm">
                      <strong>{metricNumber(block.txCount, 0)}</strong> Txs
                    </span>
                    <span className="shrink-0">{metricBytes(block.size)}</span>
                  </span>
                </Link>
                <div className="dash-timeline-track relative mt-2 pt-3 text-center text-[10px] text-muted-foreground after:absolute after:left-1/2 after:top-0 after:size-2 after:-translate-x-1/2 after:rounded-full after:bg-brand/70">
                  {highlightLatest && block.hash === latest.hash && "Latest · "}
                  <BlockAge timestamp={block.timestamp} />
                </div>
              </li>
            ))}
            {upcoming.map((block) => (
              <li key={block.height} className="min-w-max flex-1">
                <div className="flex h-[74px] min-w-40 flex-col justify-between gap-3 rounded-xl bg-card p-3 tabular-nums text-accent shadow-[0_2px_10px_rgb(12_28_51/8%)]">
                  <span className="flex items-center justify-between gap-2 whitespace-nowrap text-xs font-medium">
                    <span
                      aria-hidden="true"
                      className="h-[11px] w-[10px] shrink-0 bg-current [mask:url('/icons/home/timeline-block.svg')_center/contain_no-repeat]"
                    />
                    #{metricNumber(block.height, 0)}
                  </span>
                  {block.estimate ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="w-fit whitespace-nowrap rounded-sm text-xs font-extrabold leading-[1.3] focus-visible:outline-2 focus-visible:outline-ring"
                          aria-label={`${block.label}: approximately ${block.estimate}`}
                        >
                          ~{block.estimate}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-64">
                        Estimated waiting time based on the recent average block
                        interval. Not a countdown or a guaranteed mining time.
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <span className="whitespace-nowrap text-xs font-extrabold leading-[1.3]">
                      {block.label}
                    </span>
                  )}
                </div>
                <div
                  data-upcoming
                  className="dash-timeline-track relative mt-2 min-h-[26px] pt-3 text-center text-[10px] text-muted-foreground after:absolute after:left-1/2 after:top-0 after:size-2 after:-translate-x-1/2 after:rounded-full after:bg-brand/70"
                >
                  {block.estimate ? (
                    <span>{block.label}</span>
                  ) : (
                    <span className="sr-only">Not yet mined</span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
