import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  onRefresh,
}: {
  live: boolean;
  busy: boolean;
  onRefresh: (canApply: () => boolean) => Promise<void>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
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
      try {
        await onRefresh(canApply);
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        setRunning(false);
      }
    }
  };
  const tick = useRef<() => void>(() => {});
  useEffect(() => {
    tick.current = () => void refresh(false);
  });
  const counting = live && visible && !running && !busy;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => tick.current(), intervalMs);
    return () => window.clearInterval(timer);
  }, [counting]);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Refresh table"
        title="Refresh table"
        disabled={busy || running}
        onClick={() => void refresh(true)}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-accent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <RefreshCw
          aria-hidden="true"
          className={running ? "size-3.5 motion-safe:animate-spin" : "size-3.5"}
        />
      </button>
      {failed && (
        <output className="text-xs text-muted-foreground">
          Refresh failed
        </output>
      )}
      {counting && (
        <span
          aria-hidden="true"
          className="dash-table-refresh-line pointer-events-none absolute inset-x-0 -bottom-1 h-px origin-left bg-accent/40"
          style={{ animationDuration: `${intervalMs}ms` }}
        />
      )}
    </>
  );
}
