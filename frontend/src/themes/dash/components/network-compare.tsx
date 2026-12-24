import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeftRight,
  Boxes,
  Cpu,
  Database,
  Info,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Scan,
  Shuffle,
  X,
} from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Hint } from "@/components/ui/tooltip";
import { chainHistoryQueryOptions } from "@/lib/api/stats";
import { comparisonPair, comparisons, type Pair } from "@/lib/dashboard";
import type { Network } from "@/lib/store";
import {
  comparisonRange,
  comparisonRows,
  intervalLabel,
  zoomRange,
} from "../lib/comparison";
import { type ChartControls, ComparisonChart } from "./comparison-chart";
import { ComparisonTable } from "./comparison-table";
import { MetricPicker } from "./metric-picker";

interface Props {
  network: Network;
  start: number;
  end: number;
  from?: number;
  to?: number;
  compare: string;
  onChange: (value: string) => void;
  onWindow: (from?: number, to?: number) => void;
}

const presetIcons = {
  mining: Cpu,
  activity: Activity,
  masternodes: Boxes,
  platform: Layers,
  privacy: Shuffle,
  utxo: Database,
};
const button =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground enabled:hover:bg-action-subtle enabled:hover:text-accent aria-pressed:bg-action-subtle aria-pressed:text-accent disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-ring";

export default function NetworkCompare({
  network,
  start,
  end,
  compare,
  from,
  to,
  onChange,
  onWindow,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  const scale = useRef<ChartControls>(null);
  const [hover, setHover] = useState<number>();
  const [pinned, setPinned] = useState<number>();
  const [swapped, setSwapped] = useState(false);
  const pair = useMemo(
    () => comparisonPair(compare) ?? comparisons.mining,
    [compare],
  );
  const detail =
    from != null && to != null ? zoomRange(start, end, from, to) : undefined;
  const left = detail?.start ?? start;
  const right = detail?.end ?? end;
  const history = useQuery(
    chainHistoryQueryOptions({ network, ...comparisonRange(left, right) }),
  );
  const rows = useMemo(
    () => comparisonRows(history.data ?? [], pair, right),
    [history.data, pair, right],
  );
  const visible = useMemo(
    () =>
      rows.filter(
        (row) => row.until > (from ?? start) && row.time < (to ?? end),
      ),
    [rows, from, to, start, end],
  );
  const available = useMemo(
    () => visible.filter((row) => row.values.some((value) => value !== null)),
    [visible],
  );
  const current = visible.find((row) => row.time === (pinned ?? hover));
  const zoomed = from != null && to != null;
  const busy = history.isPending;
  useEffect(() => {
    if (pinned == null) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPinned(undefined);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [pinned]);
  function resetZoom() {
    setPinned(undefined);
    setHover(undefined);
    scale.current?.fit();
    onWindow();
  }
  function select(keys: Pair) {
    onChange(
      Object.entries(comparisons).find(
        ([, candidate]) => candidate.join() === keys.join(),
      )?.[0] ?? keys.join(),
    );
  }
  function windowChange(min?: number, max?: number) {
    if (busy || min == null || max == null) return;
    setPinned(undefined);
    setHover(undefined);
    if (!detail && min === rows[0]?.time && max === end) onWindow();
    else onWindow(min, max);
  }
  function move(direction: number) {
    const index = current ? visible.indexOf(current) : visible.length - 1;
    setPinned(
      visible[Math.max(0, Math.min(index + direction, visible.length - 1))]
        ?.time,
    );
  }
  const last = available.at(-1);
  return (
    <section
      ref={panel}
      aria-label="Compare network metrics"
      className="dash-comparison min-w-0 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 sm:px-2">
        <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:w-auto lg:flex-wrap">
          {(Object.keys(comparisons) as (keyof typeof comparisons)[]).map(
            (name) => {
              const Icon = presetIcons[name];
              return (
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center justify-start gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-brand/50 hover:text-accent focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-brand/50 aria-pressed:bg-action-subtle aria-pressed:text-accent"
                  key={name}
                  aria-pressed={name === compare}
                  onClick={() => onChange(name)}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {name === "utxo"
                    ? "UTXO"
                    : name[0].toUpperCase() + name.slice(1)}
                </button>
              );
            },
          )}
        </div>
        <div className="flex items-center rounded-xl bg-card p-1">
          <Hint content="Zoom out">
            <button
              type="button"
              className={button}
              aria-label="Zoom out"
              disabled={!zoomed || busy}
              onClick={() => (detail ? resetZoom() : scale.current?.zoom(2))}
            >
              <Minus className="size-4" />
            </button>
          </Hint>
          <Hint content="Zoom in">
            <button
              type="button"
              className={button}
              aria-label="Zoom in"
              disabled={available.length < 3 || busy}
              onClick={() => scale.current?.zoom(0.5)}
            >
              <Plus className="size-4" />
            </button>
          </Hint>
          <Hint content="Reset zoom">
            <button
              aria-label="Reset zoom"
              type="button"
              className={button}
              disabled={!zoomed}
              onClick={resetZoom}
            >
              <Scan className="size-4" />
              Fit
            </button>
          </Hint>
          {document.fullscreenEnabled && (
            <Hint content="Toggle fullscreen">
              <button
                aria-label="Toggle fullscreen"
                type="button"
                className={button}
                onClick={() =>
                  void (document.fullscreenElement
                    ? document.exitFullscreen()
                    : panel.current?.requestFullscreen())
                }
              >
                <Maximize2 className="size-4" />
              </button>
            </Hint>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <div className="px-1 sm:px-2" aria-busy={history.isFetching}>
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[15rem_auto_15rem] lg:grid-cols-[15rem_auto_15rem_1fr]">
            <MetricPicker
              pair={pair}
              index={0}
              container={panel.current}
              onChange={select}
            />
            <Hint content="Swap metrics">
              <button
                type="button"
                className={`${button} row-span-2 rotate-90 sm:row-span-1 sm:rotate-0`}
                aria-label="Swap metrics"
                onClick={() => {
                  setSwapped((previous) => !previous);
                  select([pair[1], pair[0]]);
                }}
              >
                <ArrowLeftRight
                  className={`size-4 motion-safe:transition-transform motion-safe:duration-[220ms] ${swapped ? "rotate-180" : ""}`}
                />
              </button>
            </Hint>
            <MetricPicker
              pair={pair}
              index={1}
              container={panel.current}
              onChange={select}
            />
            <div className="col-span-full flex min-h-9 items-center justify-end gap-2 text-sm font-medium text-muted-foreground tabular-nums lg:col-span-1">
              <button
                type="button"
                className="rounded-lg p-1 hover:text-accent disabled:opacity-70"
                disabled={!last}
                aria-label="Inspect interval with left and right arrow keys"
                onClick={() => setPinned(current?.time ?? last?.time)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    move(event.key === "ArrowLeft" ? -1 : 1);
                  }
                }}
              >
                {last && `${intervalLabel(current ?? last)} UTC`}
              </button>
              {pinned != null && (
                <button
                  type="button"
                  className={button}
                  onClick={() => setPinned(undefined)}
                >
                  <X className="size-3" />
                  Unpin
                </button>
              )}
            </div>
          </div>
          {history.isError ? (
            <p
              role="alert"
              className="grid h-[clamp(26rem,57vh,50rem)] place-content-center"
            >
              Network history unavailable.
              <button
                type="button"
                className="text-accent"
                onClick={() => void history.refetch()}
              >
                Retry
              </button>
            </p>
          ) : busy ? (
            <div className="h-[clamp(26rem,57vh,50rem)] rounded-xl bg-secondary motion-safe:animate-pulse" />
          ) : rows.length && available.length ? (
            <ComparisonChart
              ref={scale}
              data={rows}
              pair={pair}
              from={from}
              to={to}
              active={current?.time}
              pinned={pinned}
              onHover={setHover}
              onPin={setPinned}
              onWindow={windowChange}
              onFit={resetZoom}
            />
          ) : (
            <div className="grid h-[clamp(26rem,57vh,50rem)] place-content-center text-center text-muted-foreground">
              No readings for this period.
              <button
                type="button"
                className={button}
                onClick={() => (zoomed ? resetZoom() : onChange("mining"))}
              >
                {zoomed ? "Reset zoom" : "View mining history"}
              </button>
            </div>
          )}
          <div className="mt-1 flex items-center text-xs text-muted-foreground">
            <Popover.Root>
              <Popover.Trigger
                aria-label="Chart info"
                className="grid size-8 place-items-center rounded-lg hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Info className="size-4" />
              </Popover.Trigger>
              <Popover.Portal container={panel.current}>
                <Popover.Content
                  align="start"
                  side="top"
                  sideOffset={6}
                  collisionPadding={12}
                  aria-label="Chart info"
                  className="z-50 w-64 space-y-3 rounded-xl border border-border bg-popover p-4 text-sm text-popover-foreground shadow-md"
                >
                  <p>
                    Click a point to pin it. Press Escape to unpin. Double-click
                    to reset zoom.
                  </p>
                  <a
                    href="https://www.tradingview.com/"
                    className="block border-t border-border pt-3 text-xs text-muted-foreground hover:text-accent hover:underline"
                  >
                    TradingView Lightweight Charts™
                    <br />
                    Copyright (с) 2025 TradingView, Inc.
                  </a>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>
      </div>
      {last && !busy && (
        <ComparisonTable
          pair={pair}
          rows={visible}
          network={network}
          active={current?.time}
          pinned={pinned}
          onHover={setHover}
          onPin={setPinned}
        />
      )}
    </section>
  );
}
