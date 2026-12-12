import { Pause, Play } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Hint } from "@/components/ui/tooltip";
import {
  type GridArea,
  gridSignalBounds,
  gridSignalFrames,
  gridSignalMotion,
  gridSignalRoute,
  gridSignalStart,
} from "@/themes/dash/lib/grid-signal";

const preferenceKey = "dashscan:home-background-motion";
const bandHeight = 640;

export function DashBackground({ isHome }: { isHome: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(
      "(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)",
    );
    const updateMedia = () => setAllowed(media.matches);
    const updateVisibility = () => setVisible(!document.hidden);
    const readPreference = () => {
      try {
        setEnabled(localStorage.getItem(preferenceKey) !== "off");
      } catch {
        setEnabled(true);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === preferenceKey || event.key === null) readPreference();
    };
    updateMedia();
    updateVisibility();
    readPreference();
    media.addEventListener("change", updateMedia);
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", updateMedia);
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggleMotion() {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem(preferenceKey, next ? "on" : "off");
    } catch {}
  }

  return (
    <>
      <div
        aria-hidden="true"
        data-home-motion={enabled && allowed && visible}
        className="pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-full max-w-[1440px] -translate-x-1/2 overflow-hidden"
      >
        <div className="dash-home-grid-surface absolute inset-0">
          <div className="dash-home-grid-fill absolute inset-y-0 left-1/2 w-[1440px] -translate-x-1/2" />
          <div
            className="absolute left-1/2 top-0 h-[1132px] w-[1440px] -translate-x-1/2 bg-foreground"
            style={{
              mask: "url(/images/home/grid.svg) center / contain no-repeat",
            }}
          />
          <div
            className="absolute bottom-0 left-1/2 h-[1132px] w-[1440px] -translate-x-1/2 rotate-180 bg-foreground"
            style={{
              mask: "url(/images/home/grid.svg) center / contain no-repeat",
            }}
          />
        </div>
        <GridSignals running={enabled && allowed && visible} isHome={isHome} />
      </div>
      {allowed && (
        <Hint
          content={
            enabled ? "Pause background motion" : "Resume background motion"
          }
        >
          <button
            type="button"
            aria-pressed={enabled}
            onClick={toggleMotion}
            className="fixed bottom-4 left-4 z-40 inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs text-muted-foreground shadow-card hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {enabled ? (
              <Pause aria-hidden="true" className="size-3.5" />
            ) : (
              <Play aria-hidden="true" className="size-3.5" />
            )}
            Background motion
          </button>
        </Hint>
      )}
    </>
  );
}

function GridSignals({
  running,
  isHome,
}: {
  running: boolean;
  isHome: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1440, height: 0 });
  const [surfaces, setSurfaces] = useState<GridArea[]>([]);
  const [activeBands, setActiveBands] = useState<number[]>([]);
  const count = Math.ceil(size.height / bandHeight);

  useEffect(() => {
    const element = container.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const content = isHome
        ? Array.from(
            document.querySelectorAll<HTMLElement>(
              ".dash-home [data-grid-content] > section",
            ),
          )
        : [];
      const bounds = element.getBoundingClientRect();
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
      setSurfaces(
        content.flatMap((area) => {
          observer.observe(area);
          const rectangle = area.getBoundingClientRect();
          const surface = {
            x: rectangle.left - bounds.left + (1440 - width) / 2,
            y: rectangle.top - bounds.top,
            width: rectangle.width,
            height: rectangle.height,
          };
          const mapElement = area.querySelector("[data-grid-map]");
          if (mapElement) observer.observe(mapElement);
          const map = mapElement?.getBoundingClientRect();
          if (!map) return [surface];
          const mapLeft = map.left - rectangle.left;
          const mapTop = map.top - rectangle.top;
          const mapRight = mapLeft + map.width;
          const mapBottom = mapTop + map.height;
          return [
            { ...surface, height: mapTop },
            {
              ...surface,
              y: surface.y + mapBottom,
              height: surface.height - mapBottom,
            },
            {
              x: surface.x,
              y: surface.y + mapTop,
              width: mapLeft,
              height: map.height,
            },
            {
              x: surface.x + mapRight,
              y: surface.y + mapTop,
              width: surface.width - mapRight,
              height: map.height,
            },
          ];
        }),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isHome]);

  useEffect(() => {
    const element = container.current;
    if (
      !element ||
      count === 0 ||
      !running ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const intersections = new Map<Element, number>();
    const bands = element.querySelectorAll<HTMLElement>("[data-grid-band]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            intersections.set(entry.target, entry.intersectionRatio);
          else intersections.delete(entry.target);
        }
        const selected = [...intersections]
          .sort((first, second) => second[1] - first[1])
          .slice(0, 2)
          .map(([target]) => target);
        const next = Array.from(bands).flatMap((band, index) =>
          selected.includes(band) ? [index] : [],
        );
        setActiveBands((previous) =>
          previous.length === next.length &&
          previous.every((value, index) => value === next[index])
            ? previous
            : next,
        );
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    for (const band of bands) observer.observe(band);
    return () => {
      observer.disconnect();
    };
  }, [count, running]);

  return (
    <div
      ref={container}
      data-grid-signals
      data-running={running}
      className="absolute inset-0"
    >
      {Array.from({ length: count }, (_, index) => {
        const height = Math.min(bandHeight, size.height - index * bandHeight);
        const active = running && activeBands.includes(index);
        return (
          <div
            key={index * bandHeight}
            data-grid-band
            data-visible={active}
            className="absolute inset-x-0 overflow-hidden"
            style={{ top: index * bandHeight, height }}
          >
            <div
              className="absolute left-1/2 top-0 w-[1440px] -translate-x-1/2 text-brand"
              style={{ height }}
            >
              {[0, 1, 2].map((lane) => (
                <GridSignalRoute
                  key={lane}
                  lane={lane}
                  band={index}
                  height={height}
                  width={size.width}
                  areas={surfaces}
                  active={active}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GridSignalRoute({
  lane,
  band,
  height,
  width,
  areas,
  active,
}: {
  lane: number;
  band: number;
  height: number;
  width: number;
  areas: GridArea[];
  active: boolean;
}) {
  const element = useRef<SVGPathElement>(null);
  const maskId = useId();
  const [cycle, setCycle] = useState(0);
  const elapsed = useRef(
    lane * gridSignalMotion.stagger +
      ((band % 2) * gridSignalMotion.stagger) / 2,
  );
  const points = useMemo(() => {
    const inset = band === 0 ? 154 : 0;
    return gridSignalRoute({
      top: band * bandHeight + inset,
      height: height - inset,
      width,
      seed: (band + 1) * 7919 + lane * 104729 + cycle * 65537,
      upward: (band + lane + cycle) % 2 === 1,
      lane,
    }).map((point) => ({ ...point, y: point.y + inset }));
  }, [band, height, width, lane, cycle]);
  const start = useMemo(
    () => gridSignalStart(points, areas, band * bandHeight),
    [points, areas, band],
  );
  useEffect(() => {
    if (!active || !element.current || points.length < 2) return;
    const animation = element.current.animate(gridSignalFrames(start), {
      duration: gridSignalMotion.duration,
      iterations: 1,
    });
    animation.currentTime = elapsed.current;
    let finished = false;
    animation.onfinish = () => {
      finished = true;
      elapsed.current = 0;
      setCycle((previous) => previous + 1);
    };
    return () => {
      if (!finished)
        elapsed.current =
          Number(animation.currentTime ?? 0) % gridSignalMotion.duration;
      animation.onfinish = null;
      animation.cancel();
    };
  }, [active, points, start]);
  if (points.length === 0) return null;
  const { left, width: routeWidth } = gridSignalBounds(width, lane);
  const length = points.reduce(
    (total, point, index) =>
      index === 0
        ? 0
        : total +
          Math.abs(point.x - points[index - 1].x) +
          Math.abs(point.y - points[index - 1].y),
    0,
  );
  return (
    <div
      className="absolute overflow-hidden [contain:paint]"
      style={{
        left,
        top: 0,
        width: routeWidth,
        height,
        willChange: active ? "transform" : undefined,
      }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width={routeWidth}
        height={height}
        viewBox={`${left} 0 ${routeWidth} ${height}`}
      >
        <defs>
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={left}
            y={0}
            width={routeWidth}
            height={height}
          >
            <rect x={left} width={routeWidth} height={height} fill="white" />
            {areas
              .filter(
                (area) =>
                  area.y < (band + 1) * bandHeight &&
                  area.y + area.height > band * bandHeight,
              )
              .map((area) => (
                <rect
                  key={`${area.x}:${area.y}`}
                  x={area.x}
                  y={area.y - band * bandHeight}
                  width={area.width}
                  height={area.height}
                  fill="black"
                />
              ))}
          </mask>
        </defs>
        <g mask={`url(#${maskId})`}>
          <path
            ref={element}
            className="dash-grid-signal"
            d={points
              .map(
                (point, index) =>
                  `${index === 0 ? "M" : "L"}${point.x} ${point.y}`,
              )
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${gridSignalMotion.trail} ${length + gridSignalMotion.trail}`}
          />
        </g>
      </svg>
    </div>
  );
}
