import { useNavigate, useSearch } from "@tanstack/react-router";
import type { RefObject } from "react";
import { ColumnTrigger } from "@/components/explorer/column-trigger";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  selectedTypes,
  TRANSACTION_TYPES,
  type TransactionTypeFilter as TypeName,
  toggleType,
} from "@/lib/transaction-types";
import { ColumnSelect } from "./column-select";
import {
  TransactionTypeBadge,
  transactionAttributes,
} from "./transaction-type-badge";

type TransactionType = (typeof TRANSACTION_TYPES)[number];
const typeGroups = [
  ["provider", "Masternodes"],
  ["consensus", "Consensus"],
  ["asset", "Platform"],
  ["reward", "Rewards"],
] as const satisfies readonly [TransactionType["family"], string][];

export function TransactionTypesMenu() {
  const navigate = useNavigate({ from: "/transactions/" });
  const search = useSearch({
    from: "/transactions/",
  });
  const value = search.transaction_type;
  const selected = selectedTypes(value);
  const active =
    selected.length > 0 ||
    transactionAttributes.some(({ key }) => search[key] !== undefined);
  const itemClass =
    "min-h-8 rounded-md py-0.5 focus:bg-surface-subtle focus:text-foreground data-[state=checked]:bg-action-subtle pointer-coarse:min-h-11";
  const renderType = (type: TransactionType) => (
    <Tooltip key={type.name} delayDuration={250}>
      <TooltipTrigger asChild>
        <DropdownMenuCheckboxItem
          className={itemClass}
          textValue={type.label}
          checked={selected.includes(type.name)}
          onSelect={(event) => {
            event.preventDefault();
            void navigate({
              search: (previous) => ({
                ...previous,
                page: 1,
                transaction_type: toggleType(
                  previous.transaction_type,
                  type.name,
                ),
              }),
              resetScroll: false,
            });
          }}
        >
          <TransactionTypeBadge type={type.name} withTooltip={false} />
        </DropdownMenuCheckboxItem>
      </TooltipTrigger>
      <TooltipContent side="right" className="max-w-60">
        {type.description}
      </TooltipContent>
    </Tooltip>
  );
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <ColumnTrigger aria-label="Filter: Type" active={active}>
          Type
        </ColumnTrigger>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={8}
        className="rounded-lg p-1"
      >
        <DropdownMenuCheckboxItem
          checked={!active}
          className={itemClass}
          onSelect={() =>
            void navigate({
              search: (previous) => ({
                ...previous,
                page: 1,
                transaction_type: undefined,
                coinjoin: undefined,
                multisig: undefined,
              }),
              resetScroll: false,
            })
          }
        >
          <span className="rounded-full bg-secondary px-2 py-1 text-xs font-semibold text-muted-foreground">
            All types
          </span>
        </DropdownMenuCheckboxItem>
        {TRANSACTION_TYPES.filter((type) => type.family === "neutral").map(
          renderType,
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Attributes
        </DropdownMenuLabel>
        {transactionAttributes.map(({ key, label, hint }) => (
          <Tooltip key={key} delayDuration={250}>
            <TooltipTrigger asChild>
              <DropdownMenuCheckboxItem
                checked={search[key] === true}
                className={itemClass}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(checked) =>
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      page: 1,
                      [key]: checked ? true : undefined,
                    }),
                    resetScroll: false,
                  })
                }
              >
                <span className="rounded-full bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground">
                  {label}
                </span>
              </DropdownMenuCheckboxItem>
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-60">
              {hint}
            </TooltipContent>
          </Tooltip>
        ))}
        {typeGroups.map(([family, label]) => (
          <DropdownMenuGroup key={family} aria-label={label}>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {label}
            </DropdownMenuLabel>
            {TRANSACTION_TYPES.filter((type) => type.family === family).map(
              renderType,
            )}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
    <ColumnSelect
      label="Type"
      trigger={trigger}
      value={value ?? "all"}
      onChange={(selected) =>
        onChange(TRANSACTION_TYPES.find((type) => type.name === selected)?.name)
      }
      options={[
        { value: "all", label: "All types" },
        ...TRANSACTION_TYPES.map((type) => ({
          value: type.name,
          label: type.label,
          badge: <TransactionTypeBadge type={type.name} withTooltip={false} />,
        })),
      ]}
    />
  );
}
