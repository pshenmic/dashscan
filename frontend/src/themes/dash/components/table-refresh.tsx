import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import { CircleAlert, RefreshCw } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { PaginatedResponse } from "@/lib/api/types";

import { intervalKey, intervals, TableRefreshMenu } from "./table-refresh-menu";

export function newRowHashes(
  before: { hash: string }[],
  after: { hash: string }[],
) {
  const previous = new Set(before.map((row) => row.hash));
  return new Set(
    after.filter((row) => !previous.has(row.hash)).map((row) => row.hash),
  );
}

export async function refreshListHead<Row extends { hash: string }>(
  client: QueryClient,
  key: QueryKey,
  fetchPage: () => Promise<PaginatedResponse<Row>>,
  canApply: () => boolean,
) {
  const page = await fetchPage();
  if (!canApply() || client.isFetching({ queryKey: key, exact: true })) return;
  client.setQueryData<InfiniteData<PaginatedResponse<Row>, number>>(
    key,
    (previous) => {
      if (
        previous &&
        previous.pages[0]?.resultSet[0]?.hash === page.resultSet[0]?.hash
      )
        return { ...previous, pages: [page, ...previous.pages.slice(1)] };
      return { pages: [page], pageParams: [1] };
    },
  );
  return page.resultSet;
}

function useRefreshTimer(
  button: RefObject<HTMLButtonElement | null>,
  enabled: boolean,
  seconds: number,
  onTick: () => void,
) {
  const [visible, setVisible] = useState(false);
  const tick = useRef(onTick);
  useEffect(() => {
    tick.current = onTick;
  }, [onTick]);
  useEffect(() => {
    const element = button.current;
    if (!enabled || !element) return;
    let intersects = false;
    let hiddenAt = document.hidden ? Date.now() : 0;
    const sync = () => {
      setVisible(intersects && !document.hidden);
      if (document.hidden) {
        hiddenAt ||= Date.now();
      } else if (intersects && hiddenAt) {
        if (Date.now() - hiddenAt >= seconds * 1000) tick.current();
        hiddenAt = 0;
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [button, enabled, seconds]);

  const counting = enabled && visible;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => tick.current(), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [counting, seconds]);
  return counting;
}

export function TableRefresh({
  live,
  busy,
  failedQuery = false,
  label = "Refresh table",
  onRefresh,
}: {
  live: boolean;
  busy: boolean;
  failedQuery?: boolean;
  label?: string;
  onRefresh: (canApply: () => boolean, manual: boolean) => Promise<void>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const touch = useRef(false);
  const selectedInterval = useRef<HTMLButtonElement>(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [seconds, setSeconds] = useState(30);
  const [open, setOpen] = useState(false);
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    if (!live) return;
    try {
      const saved = Number(localStorage.getItem(intervalKey));
      if (intervals.includes(saved)) setSeconds(saved);
    } catch {}
  }, [live]);
  const refresh = async (manual: boolean) => {
    const element = button.current;
    const canApply = () => {
      if (!element?.isConnected) return false;
      if (manual) return true;
      const bounds = element.getBoundingClientRect();
      const body = element.closest("section")?.querySelector("tbody");
      return (
        !document.hidden &&
        bounds.bottom > 0 &&
        bounds.top < window.innerHeight &&
        !body?.contains(document.activeElement) &&
        !(
          document.getSelection()?.toString() &&
          body?.contains(document.getSelection()?.anchorNode ?? null)
        )
      );
    };
    if (!busy && !running && canApply()) {
      setRunning(true);
      if (manual) setAnnouncement("");
      try {
        await onRefresh(canApply, manual);
        setFailed(false);
        if (manual) setAnnouncement("Updated.");
      } catch {
        setFailed(true);
        if (manual) setAnnouncement("Update failed. Try again.");
      } finally {
        setRunning(false);
      }
    }
  };
  const counting = useRefreshTimer(
    button,
    live && !running && !busy,
    seconds,
    () => void refresh(false),
  );
  const Icon = !running && (failed || failedQuery) ? CircleAlert : RefreshCw;
  const error = failed || failedQuery;
  const message = error
    ? "Update failed. Click to retry."
    : running || busy
      ? "Updating…"
      : label;
  const control = (
    <button
      ref={button}
      type="button"
      aria-label={error ? `${label}: retry` : label}
      aria-description={
        live
          ? `Auto-refresh every ${seconds}s. Down arrow for intervals.`
          : undefined
      }
      aria-keyshortcuts={live ? "ArrowDown" : undefined}
      data-error={error}
      onPointerDown={(event) => {
        touch.current = event.pointerType === "touch";
      }}
      aria-disabled={!live && (busy || running)}
      onKeyDown={(event) => {
        if (live && event.key === "ArrowDown") {
          event.preventDefault();
          setHovering(false);
          setOpen(true);
          requestAnimationFrame(() => selectedInterval.current?.focus());
        }
      }}
      onClick={(event) => {
        if (live && touch.current && event.detail > 0) return;
        event.preventDefault();
        void refresh(true);
      }}
      className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-accent data-[error=true]:text-destructive aria-disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {counting && (
        <svg
          key={seconds}
          aria-hidden="true"
          viewBox="0 0 36 36"
          className="pointer-events-none absolute inset-0 size-full text-accent motion-reduce:hidden"
        >
          <rect
            x="0.75"
            y="0.75"
            width="34.5"
            height="34.5"
            rx="11.25"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="100"
            style={{
              animation: `table-refresh-progress ${seconds}s linear infinite`,
            }}
          />
        </svg>
      )}
      <Icon
        aria-hidden="true"
        className={running ? "size-4 motion-safe:animate-spin" : "size-4"}
      />
    </button>
  );
  return (
    <div
      className="inline-flex shrink-0"
      onPointerEnter={(event) => {
        if (live && !open && event.pointerType === "mouse") setHovering(true);
      }}
      onPointerLeave={() => setHovering(false)}
    >
      {live ? (
        <Popover
          open={open || hovering}
          onOpenChange={(next) => {
            setOpen(next);
            setHovering(false);
          }}
        >
          <PopoverTrigger asChild>{control}</PopoverTrigger>
          <TableRefreshMenu
            open={open}
            busy={busy || running}
            error={error}
            seconds={seconds}
            selectedInterval={selectedInterval}
            button={button}
            onInterval={setSeconds}
            onRefresh={() => {
              void refresh(true);
              setOpen(false);
            }}
          />
        </Popover>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>{control}</TooltipTrigger>
          <TooltipContent className="max-w-56">{message}</TooltipContent>
        </Tooltip>
      )}
      <output className="sr-only">{announcement}</output>
    </div>
  );
}
