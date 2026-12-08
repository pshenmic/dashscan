import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import { CircleAlert, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { PaginatedResponse } from "@/lib/api/types";

const intervalMs = 30_000;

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
  const [visible, setVisible] = useState(false);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const element = button.current;
    if (!element) return;
    let intersects = false;
    const sync = () => setVisible(intersects && !document.hidden);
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
  }, []);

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
  const tick = useRef<() => void>(() => {});
  useEffect(() => {
    tick.current = () => void refresh(false);
  });
  const Icon = !running && (failed || failedQuery) ? CircleAlert : RefreshCw;
  const counting = live && visible && !running && !busy;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => tick.current(), intervalMs);
    return () => window.clearInterval(timer);
  }, [counting]);
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={button}
            type="button"
            aria-label={failed || failedQuery ? `${label}: retry` : label}
            data-error={failed || failedQuery}
            aria-disabled={busy || running}
            onClick={() => void refresh(true)}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-accent data-[error=true]:text-destructive aria-disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Icon
              aria-hidden="true"
              className={
                running ? "size-3.5 motion-safe:animate-spin" : "size-3.5"
              }
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-56">
          {failed || failedQuery
            ? "Update failed. Click to retry."
            : running || busy
              ? "Updating…"
              : label}
          {live && (
            <span className="block">
              Auto-refresh every {intervalMs / 1000}s while in view.
            </span>
          )}
        </TooltipContent>
      </Tooltip>
      <output className="sr-only">{announcement}</output>
    </>
  );
}
