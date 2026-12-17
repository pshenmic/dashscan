import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getTxFamilyBadgeStyle,
  selectedTypes,
  TRANSACTION_TYPES,
  type TransactionTypeFilter,
  toggleType,
} from "@/lib/transaction-types";

const tags = [...TRANSACTION_TYPES].sort((first, second) =>
  first.label.localeCompare(second.label, "en"),
);

export function TransactionTypeCatalog() {
  const navigate = useNavigate({ from: "/transactions/" });
  const selected = useSearch({
    from: "/transactions/",
    select: (search) => search.transaction_type,
  });
  const apply = (type: TransactionTypeFilter) =>
    void navigate({
      search: (previous) => ({
        ...previous,
        page: 1,
        transaction_type: toggleType(previous.transaction_type, type),
        confirmations:
          previous.confirmations === "unconfirmed"
            ? undefined
            : previous.confirmations,
      }),
      resetScroll: false,
    });
  return (
    <fieldset className="min-w-0 xl:flex xl:flex-1 xl:flex-col">
      <legend className="sr-only">Filter transactions by type</legend>
      <div className="flex flex-wrap items-center gap-2 xl:flex-1 xl:content-around xl:gap-y-4">
        {tags.map((type) => (
          <Tooltip key={type.name}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-pressed={selectedTypes(selected).includes(type.name)}
                onClick={() => apply(type.name)}
                className={`inline-flex min-h-6 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium backdrop-blur-xs hover:border-current focus-visible:outline-2 focus-visible:outline-ring aria-pressed:ring-1 aria-pressed:ring-current forced-colors:backdrop-blur-none ${getTxFamilyBadgeStyle(type.family)}`}
              >
                {type.label}
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              {type.description}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </fieldset>
  );
}
