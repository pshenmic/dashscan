import type { TableViewMode } from "@/lib/use-table-view-mode";
import { cn } from "@/lib/utils";

export function TableViewToggle({
  value,
  onChange,
  label = "Loading mode",
  disabled,
  className,
}: {
  value: TableViewMode;
  onChange: (mode: TableViewMode) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <fieldset
      aria-label={label}
      disabled={disabled}
      className={cn(
        "inline-flex shrink-0 rounded-xl bg-secondary p-1",
        className,
      )}
    >
      {(["infinite", "pagination"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className="rounded-lg px-3 py-1.5 text-xs text-muted-foreground aria-pressed:bg-card aria-pressed:text-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          {mode === "pagination" ? "Pages" : "Scroll"}
        </button>
      ))}
    </fieldset>
  );
}
