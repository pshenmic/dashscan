import type { RefObject } from "react";
import { PopoverContent } from "@/components/ui/popover";

export const intervals = [5, 15, 30, 60];
export const intervalKey = "dashscan.tableRefreshSeconds";

export function TableRefreshMenu({
  open,
  busy,
  error,
  seconds,
  selectedInterval,
  button,
  onInterval,
  onRefresh,
}: {
  open: boolean;
  busy: boolean;
  error: boolean;
  seconds: number;
  selectedInterval: RefObject<HTMLButtonElement | null>;
  button: RefObject<HTMLButtonElement | null>;
  onInterval: (seconds: number) => void;
  onRefresh: () => void;
}) {
  return (
    <PopoverContent
      side="top"
      sideOffset={0}
      aria-label="Auto-refresh"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        if (open) selectedInterval.current?.focus();
      }}
      onCloseAutoFocus={(event) => event.preventDefault()}
      onEscapeKeyDown={() => {
        if (open) button.current?.focus();
      }}
      className="w-auto rounded-xl p-2 text-center text-xs font-medium"
    >
      <p className="mb-1.5">
        {error ? "Update failed" : busy ? "Updating…" : "Auto-refresh"}
      </p>
      <div className="grid grid-cols-2 gap-1">
        {intervals.map((value) => (
          <button
            ref={seconds === value ? selectedInterval : undefined}
            type="button"
            key={value}
            aria-pressed={seconds === value}
            onClick={() => {
              onInterval(value);
              try {
                localStorage.setItem(intervalKey, String(value));
              } catch {}
            }}
            className="h-9 min-w-11 rounded-lg bg-secondary px-2 tabular-nums hover:bg-action-subtle aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {value}s
          </button>
        ))}
      </div>
      {open && (
        <button
          type="button"
          className="mt-1 h-9 w-full rounded-lg text-accent hover:bg-action-subtle"
          disabled={busy}
          onClick={() => {
            onRefresh();
            button.current?.focus();
          }}
        >
          Refresh now
        </button>
      )}
    </PopoverContent>
  );
}
