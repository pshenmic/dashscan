import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Hint } from "@/components/ui/tooltip";
import {
  gridSignalBounds,
  gridSignalFrames,
  gridSignalMotion,
  gridSignalRoute,
} from "@/themes/dash/lib/grid-signal";

const preferenceKey = "dashscan:home-background-motion";

export function DashBackground() {
  return (
    <div
      aria-hidden="true"
      className="dash-home-grid-surface pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-full max-w-[1440px] -translate-x-1/2 overflow-hidden"
    >
      <div className="dash-home-grid-fill absolute inset-y-0 left-1/2 w-[1440px] -translate-x-1/2 opacity-40" />
    </div>
  );
}

export function HeroBackground() {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width: Math.round(width), height: Math.round(height) });
    });
    const visibility = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    resize.observe(element);
    visibility.observe(element);
    return () => {
      resize.disconnect();
      visibility.disconnect();
    };
  }, []);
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
        className="dash-home-grid-surface pointer-events-none absolute -inset-x-4 -top-16 bottom-0 -z-10 overflow-hidden sm:-inset-x-8 sm:-top-[72px]"
        ref={container}
      >
        <div className="dash-home-grid-fill absolute inset-y-0 left-1/2 w-[1440px] -translate-x-1/2 opacity-60" />
        <div
          className="absolute left-1/2 top-0 h-[1132px] w-[1440px] -translate-x-1/2 bg-foreground"
          style={{
            mask: "url(/images/home/grid.svg) center / contain no-repeat",
          }}
        />
        {enabled && allowed && size.height > 0 && (
          <div className="absolute left-1/2 top-0 w-[1440px] -translate-x-1/2 text-brand">
            {[0, 1, 2].map((lane) => (
              <GridSignalRoute
                key={lane}
                lane={lane}
                height={size.height}
                width={size.width}
                active={visible && inView}
              />
            ))}
          </div>
        )}
      </div>
      {allowed && inView && (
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

function GridSignalRoute({
  lane,
  height,
  width,
  active,
}: {
  lane: number;
  height: number;
  width: number;
  active: boolean;
}) {
  const element = useRef<SVGPathElement>(null);

  const [cycle, setCycle] = useState(0);
  const elapsed = useRef(lane * gridSignalMotion.stagger);
  const points = useMemo(() => {
    const inset = 154;
    return gridSignalRoute({
      top: inset,
      height: height - inset,
      width,
      seed: 7919 + lane * 104729 + cycle * 65537,
      upward: (lane + cycle) % 2 === 1,
      lane,
    }).map((point) => ({ ...point, y: point.y + inset }));
  }, [height, width, lane, cycle]);

  useEffect(() => {
    if (!active || !element.current || points.length < 2) return;
    const animation = element.current.animate(gridSignalFrames(), {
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
  }, [active, points]);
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
      </svg>
    </div>
  );
}
