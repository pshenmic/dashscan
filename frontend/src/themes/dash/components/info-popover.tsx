import type { ReactNode } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function InfoPopover({
  label,
  children,
  trigger,
  side,
  triggerClassName,
}: {
  label: string;
  children: ReactNode;
  trigger: ReactNode;
  side?: "right";
  triggerClassName?: string;
}) {
  return (
    <Tooltip>
      <Popover>
        <PopoverTrigger asChild>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={label}
              className={cn(
                "cursor-help rounded text-left [font:inherit] hover:underline hover:decoration-dotted hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                triggerClassName,
              )}
            >
              {trigger}
            </button>
          </TooltipTrigger>
        </PopoverTrigger>
        <PopoverContent
          side={side}
          className="max-w-[calc(100vw-2rem)] text-sm"
        >
          {children}
        </PopoverContent>
      </Popover>
      <TooltipContent
        side={side}
        className="max-w-72 rounded-xl border border-border bg-popover text-popover-foreground text-sm"
      >
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
