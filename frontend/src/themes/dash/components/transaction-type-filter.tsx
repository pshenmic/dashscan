import type { RefObject } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
} from "@/components/ui/select";
import {
  TRANSACTION_TYPES,
  type TransactionTypeFilter as TypeName,
} from "@/lib/transaction-types";
import { TransactionTypeBadge } from "./transaction-type-badge";

export function TransactionTypeFilter({
  value,
  onChange,
  trigger,
}: {
  value: TypeName | undefined;
  onChange: (value: TypeName | undefined) => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Select
      value={value ?? "all"}
      onValueChange={(selected) =>
        onChange(TRANSACTION_TYPES.find((type) => type.name === selected)?.name)
      }
    >
      <SelectTrigger
        ref={trigger}
        size="sm"
        aria-label="Filter: Type"
        data-active={value !== undefined}
        className="data-[size=sm]:h-6 gap-1 border-0 px-1 py-0 shadow-none hover:bg-action-subtle data-[active=true]:text-accent dark:bg-transparent"
      >
        Type
      </SelectTrigger>
      <SelectContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
        position="popper"
        align="start"
        collisionPadding={8}
        aria-label="Transaction type"
        className="w-80 max-w-[var(--radix-select-content-available-width)] max-h-[min(20rem,var(--radix-select-content-available-height))] rounded-xl [&_[data-slot=select-item]]:min-h-9 [&_[data-slot=select-item]:focus]:bg-action-subtle [&_[data-slot=select-item]:focus]:text-foreground"
      >
        <SelectItem value="all">All types</SelectItem>
        <SelectSeparator />
        {TRANSACTION_TYPES.map((type) => (
          <SelectItem key={type.name} value={type.name} textValue={type.label}>
            <span className="grid justify-items-start gap-1 py-1">
              <TransactionTypeBadge type={type.name} withTooltip={false} />
              <span className="text-xs leading-snug text-muted-foreground">
                {type.description}
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
