import { Hint } from "@/components/ui/tooltip";
import type { TableViewMode } from "@/lib/use-table-view-mode";
import { cn } from "@/lib/utils";

export function TableViewToggle({
  value,
  onChange,
  label = "Loading mode",
  disabled,
  disabledReason,
  className,
}: {
  value: TableViewMode;
  onChange: (mode: TableViewMode) => void;
  label?: string;
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
}) {
  const scrolling = value === "infinite";
  const current = scrolling ? "Scroll" : "Pages";
  const action = scrolling
    ? "Switch to pagination"
    : "Switch to infinite scroll";
  const hint = disabled
    ? (disabledReason ?? "Unavailable during search")
    : action;
  return (
    <Hint content={hint}>
      <button
        type="button"
        aria-label={`${label}: ${current}. ${hint}`}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) onChange(scrolling ? "pagination" : "infinite");
        }}
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
          className,
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-[18px]"
        >
          {scrolling ? (
            <path d="M2.5 4h8m-8 4h8m-8 4h6m-6 4h5M15 4v12m-3-3 3 3 3-3" />
          ) : (
            <>
              <rect x="2.5" y="3" width="15" height="8" rx="1.5" />
              <path d="m6 14-2 2 2 2m8-4 2 2-2 2m-5-2h2" />
            </>
          )}
        </svg>
      </button>
    </Hint>
  );
}
