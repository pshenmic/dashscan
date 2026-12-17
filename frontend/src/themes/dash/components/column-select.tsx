import { Select as SelectPrimitive } from "radix-ui";
import type { ReactNode, RefObject } from "react";
import { ColumnTrigger } from "@/components/explorer/column-trigger";
import { Select, SelectContent, SelectItem } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";

type Option = {
  value: string;
  label: string;
  badge?: ReactNode;
  count?: number;
};

export function ColumnSelect({
  label,
  value,
  onChange,
  options,
  trigger,
  ariaLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  trigger?: RefObject<HTMLButtonElement | null>;
  ariaLabel?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectPrimitive.Trigger asChild ref={trigger}>
        <ColumnTrigger
          active={value !== "all"}
          aria-label={ariaLabel ?? `Filter: ${label}`}
        >
          {label}
        </ColumnTrigger>
      </SelectPrimitive.Trigger>
      <SelectContent
        position="popper"
        align="start"
        collisionPadding={8}
        onCloseAutoFocus={(event) => {
          if (!trigger?.current) return;
          event.preventDefault();
          trigger.current.focus({ preventScroll: true });
        }}
        className="w-max min-w-32 max-w-[min(20rem,var(--radix-select-content-available-width))] rounded-lg p-0.5 [&_[role=option]+[role=option]]:mt-1"
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            textValue={option.label}
            className="min-h-8 rounded-md px-2 py-0.5 focus:bg-surface-subtle focus:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=checked]:bg-action-subtle data-[state=checked]:font-semibold pointer-coarse:min-h-11 [&>[data-slot=select-item-indicator]]:hidden [&>span:last-child]:flex-1 [&>span:last-child]:justify-between"
          >
            {option.badge ?? (
              <span className="rounded-full bg-secondary px-2 py-1 text-xs font-semibold text-muted-foreground">
                {option.label}
              </span>
            )}
            {option.count != null && (
              <span className="ms-auto text-xs tabular-nums">
                {formatNumber(option.count)}
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
