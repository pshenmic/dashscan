import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  createChart,
  HistogramSeries,
  type IChartApi,
  PriceScaleMode,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { type MetricKey, metricNames, type Pair } from "@/lib/dashboard";
import { DAY_MS } from "@/lib/time";
import { useColorMode } from "@/themes/color-mode";
import {
  axisLabels,
  type ComparisonRow,
  formatComparison,
} from "../lib/comparison";

export interface ChartControls {
  zoom: (factor: number) => void;
  fit: () => void;
}
interface ChartProps {
  ref: Ref<ChartControls>;
  pair: Pair;
  data: ComparisonRow[];
  from?: number;
  to?: number;
  active?: number;
  pinned?: number;
  onHover: (time?: number) => void;
  onPin: (time?: number) => void;
  onWindow: (from?: number, to?: number) => void;
  onFit: () => void;
}

const timestamp = (time: number) => Math.floor(time / 1000) as UTCTimestamp;
function logarithmic(key: MetricKey, values: number[]) {
  const min = Math.min(...values);
  return (
    (key === "hashRate" || key === "difficulty") &&
    min > 0 &&
    Math.max(...values) / min >= 100
  );
}
export function ComparisonChart({
  ref,
  pair,
  data,
  from,
  to,
  active,
  pinned,
  onHover,
  onPin,
  onWindow,
  onFit,
}: ChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const coordinates = useRef<((time: number) => number | null)[]>([]);
  const instance = useRef<IChartApi | null>(null);
  const mode = useColorMode();
  const callbacks = useRef({
    onWindow,
    onPin,
    onFit,
    onHover,
    pinned,
    from,
    to,
    active,
  });
  useEffect(() => {
    callbacks.current = {
      onWindow,
      onPin,
      onFit,
      onHover,
      pinned,
      from,
      to,
      active,
    };
  }, [onWindow, onPin, onFit, onHover, pinned, from, to, active]);
  const positionMarker = useCallback((time = callbacks.current.active) => {
    const x =
      time == null
        ? null
        : instance.current?.timeScale().timeToCoordinate(timestamp(time));
    const line = marker.current;
    if (!line) return;
    line.hidden = x == null;
    if (x == null || time == null) return;
    line.style.transform = `translateX(${x}px)`;
    coordinates.current.forEach((coordinate, index) => {
      const dot = line.children[index] as HTMLElement;
      const top = coordinate(time);
      dot.hidden = top == null;
      if (top != null) dot.style.top = `${top}px`;
    });
  }, []);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const style = getComputedStyle(element);
    const color = (token: string) => style.getPropertyValue(token).trim();
    const grid =
      mode === "dark" ? "rgba(255,255,255,0.07)" : "rgba(12,28,51,0.055)";
    const chart = createChart(element, {
      autoSize: true,
      localization: { locale: "en-GB" },
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: color("--foreground"),
        fontFamily: style.fontFamily,
        attributionLogo: false,
        panes: { enableResize: false, separatorColor: grid },
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderVisible: false, entireTextOnly: true },
      timeScale: {
        lockVisibleTimeRangeOnResize: true,
        borderVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
        timeVisible: data[0].until - data[0].time < DAY_MS,
        secondsVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        horzLine: { visible: false, labelVisible: false },
        vertLine: { visible: false, labelVisible: false },
      },
      handleScroll: { vertTouchDrag: false, mouseWheel: false },
      handleScale: { axisPressedMouseMove: false },
    });
    instance.current = chart;
    if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches)
      element.animate([{ opacity: 0.45 }, { opacity: 1 }], {
        duration: 180,
        easing: "ease-out",
      });
    pair.forEach((key, index) => {
      const points = data.map((row) => ({
        time: timestamp(row.time),
        value:
          key === "hashRate" && row.values[index] !== null
            ? row.values[index] / 1e9
            : row.values[index],
      }));
      const values = points.flatMap((point) =>
        point.value === null ? [] : [point.value],
      );
      const ink = color(index === 0 ? "--chart-1" : "--comparison-secondary");
      const bars =
        key === "fees" || key === "feesPerBlock" || key === "coinjoinAmount";
      const options = {
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        priceFormat: {
          type: "custom" as const,
          minMove: 0.00000001,
          formatter: axisLabels(values, key),
        },
      };
      const area = {
        ...options,
        lineColor: ink,
        lineWidth: 2 as const,
        topColor: `${ink}30`,
        bottomColor: `${ink}00`,
      };
      const pane = bars
        ? chart.addSeries(
            HistogramSeries,
            { ...options, color: `${ink}BC` },
            index,
          )
        : chart.addSeries(AreaSeries, area, index);
      pane.priceScale().applyOptions({
        mode: logarithmic(key, values)
          ? PriceScaleMode.Logarithmic
          : PriceScaleMode.Normal,
        scaleMargins: { top: 0.26, bottom: 0.08 },
        ticksVisible: false,
      });
      coordinates.current[index] = (time) => {
        const value = points.find(
          (point) => point.time === timestamp(time),
        )?.value;
        if (value == null) return null;
        const offset = pane.priceToCoordinate(value);
        if (offset == null) return null;
        return index === 0 ? offset : chart.panes()[0].getHeight() + 1 + offset;
      };
      if (bars) {
        pane.setData(
          points.map(({ time, value }) =>
            value === null ? { time } : { time, value },
          ),
        );
      } else {
        const segments: { time: UTCTimestamp; value: number }[][] = [];
        for (const [offset, point] of points.entries()) {
          if (point.value === null) continue;
          if (points[offset - 1]?.value == null) segments.push([]);
          segments[segments.length - 1].push({
            time: point.time,
            value: point.value,
          });
        }
        segments.forEach((segment, order) => {
          const line = order ? chart.addSeries(AreaSeries, area, index) : pane;
          line.applyOptions({
            pointMarkersVisible: segment.length <= 4,
            pointMarkersRadius: 4,
          });
          line.setData(segment);
        });
        if (values.length !== points.length)
          chart
            .addSeries(AreaSeries, { visible: false }, index)
            .setData(points.map(({ time }) => ({ time })));
      }
    });
    for (const pane of chart.panes()) pane.setStretchFactor(1);

    chart.subscribeCrosshairMove((event) =>
      callbacks.current.onHover(
        event.time == null ? undefined : Number(event.time) * 1000,
      ),
    );
    chart.subscribeClick((event) => {
      if (event.time != null) {
        const time = Number(event.time) * 1000;
        callbacks.current.onPin(
          time === callbacks.current.pinned ? undefined : time,
        );
      }
    });
    chart.subscribeDblClick(() => callbacks.current.onFit());
    const scale = chart.timeScale();
    const { from: initialFrom, to: initialTo } = callbacks.current;
    if (initialFrom != null && initialTo != null) {
      scale.setVisibleRange({
        from: timestamp(initialFrom),
        to: timestamp(
          data.filter((row) => row.time < initialTo).at(-1)?.time ?? initialTo,
        ),
      });
    } else scale.fitContent();
    let timer: number | undefined;
    scale.subscribeVisibleTimeRangeChange((visible) => {
      window.clearTimeout(timer);
      positionMarker();
      if (!visible) return;
      const left = Number(visible.from) * 1000;
      const right = data.find(
        (row) => row.time === Number(visible.to) * 1000,
      )?.until;
      if (right)
        timer = window.setTimeout(() => {
          const state = callbacks.current;
          if (
            left !== (state.from ?? data[0].time) ||
            right !== (state.to ?? data[data.length - 1].until)
          )
            state.onWindow(left, right);
        }, 400);
    });
    const refreshMarker = () => positionMarker();
    scale.subscribeSizeChange(refreshMarker);
    const frame = requestAnimationFrame(refreshMarker);
    return () => {
      cancelAnimationFrame(frame);
      coordinates.current = [];
      window.clearTimeout(timer);
      chart.remove();
      instance.current = null;
    };
  }, [mode, pair, data, positionMarker]);
  useEffect(() => {
    const scale = instance.current?.timeScale();
    if (!scale) return;
    if (from != null && to != null) {
      const range = scale.getVisibleRange();
      if (
        Number(range?.from) !== timestamp(from) ||
        Number(range?.to) !==
          timestamp(data.filter((row) => row.time < to).at(-1)?.time ?? to)
      )
        scale.setVisibleRange({
          from: timestamp(from),
          to: timestamp(data.filter((row) => row.time < to).at(-1)?.time ?? to),
        });
    } else scale.fitContent();
  }, [from, to, data]);
  useEffect(() => {
    positionMarker(active);
  }, [active, positionMarker]);
  useImperativeHandle(
    ref,
    () => ({
      fit: () => instance.current?.timeScale().fitContent(),
      zoom(factor) {
        const scale = instance.current?.timeScale();
        const visible = scale?.getVisibleLogicalRange();
        if (!scale || !visible) return;
        const center = (visible.from + visible.to) / 2;
        const half = Math.max(1, ((visible.to - visible.from) * factor) / 2);
        scale.setVisibleLogicalRange({
          from: center - half,
          to: center + half,
        });
      },
    }),
    [],
  );
  const current =
    data.find((row) => row.time === active) ??
    data.filter((row) => !to || row.time < to).at(-1) ??
    data[data.length - 1];
  return (
    <div className="relative isolate">
      <div
        ref={host}
        aria-hidden="true"
        className="h-[clamp(26rem,57vh,50rem)] w-full"
      />
      <div
        ref={marker}
        hidden
        className={`pointer-events-none absolute top-0 bottom-7 left-0 z-10 border-l border-accent ${pinned == null ? "border-dashed" : "border-solid"}`}
      >
        {["bg-chart-1", "bg-[var(--comparison-secondary)]"].map((color) => (
          <span
            key={color}
            hidden
            className={`absolute -left-px size-2.5 -translate-1/2 rounded-full ring-2 ring-background ${color}`}
          />
        ))}
      </div>
      {pair.map((key, index) => {
        const values = data.flatMap((row) =>
          row.values[index] === null ? [] : [row.values[index]],
        );
        return (
          <div
            key={key}
            className={`pointer-events-none absolute left-1 z-10 flex max-w-[90%] flex-wrap items-baseline gap-x-2 rounded-lg px-2 py-1 text-xs tabular-nums motion-safe:transition-colors sm:text-sm ${pinned == null ? "bg-background/90" : "bg-card ring-1 ring-brand/40"}`}
            style={{ top: index === 0 ? 0 : "calc(50% - 10px)" }}
          >
            <span
              className={
                index === 0
                  ? "font-semibold text-accent"
                  : "font-semibold text-[var(--comparison-secondary)]"
              }
            >
              {metricNames[key]}
            </span>
            <span>
              {!values.length
                ? "No data in this range"
                : formatComparison(key, current.values[index])}
            </span>
            {logarithmic(key, values) && (
              <span className="text-xs text-muted-foreground">Log</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
