import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function ColumnTrigger({
  children,
  active,
  icon: Icon = ChevronDown,
  className,
  ...props
}: ComponentProps<"button"> & {
  active?: boolean;
  icon?: LucideIcon | null;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "group/column inline-flex h-8 items-center justify-center gap-1 rounded-lg align-middle text-sm leading-5 font-medium whitespace-nowrap text-foreground motion-safe:transition-colors motion-safe:duration-150",
        children ? "-mr-1 -ml-2 pr-1 pl-2" : "w-8",
        "hover:bg-action-subtle hover:text-accent active:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-expanded:bg-action-subtle aria-expanded:text-accent aria-expanded:inset-ring aria-expanded:inset-ring-accent/40",
        active &&
          "bg-action-subtle text-accent hover:inset-ring hover:inset-ring-accent/30",
        className,
      )}
    >
      {children}
      {Icon && (
        <Icon
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            !active &&
              "text-muted-foreground group-hover/column:text-current group-aria-expanded/column:text-current",
            Icon === ChevronDown &&
              "motion-safe:transition-transform motion-safe:duration-150 group-aria-expanded/column:rotate-180",
          )}
        />
      )}
    </button>
  );
}
