import { useLocation } from "@tanstack/react-router";
import {
  type ColumnDef,
  getCoreRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDownLeft, ArrowUpRight, ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo } from "react";
import { Badge } from "@/components/explorer/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ApiTransaction } from "@/lib/api/types";
import { metricDuffs } from "@/themes/dash/lib/home-metrics";
import { transactionAmount } from "@/themes/dash/lib/transaction-detail";
import { DataTable, listTableClassName } from "./data-table";
import { IdentifierLink } from "./identifier-link";
import { TableHeading } from "./table-heading";

type IoEntry = {
  type: "Input" | "Output";
  index: number;
  address: string | null;
  amount: number | null;
  linkedHash?: string | null;
  linkedIndex?: number | null;
  fallback: string;
};

const columns: ColumnDef<IoEntry>[] = [
  {
    accessorKey: "type",
    filterFn: "equals",
    header: ({ column }) => {
      const selected = column.getFilterValue() as IoEntry["type"] | undefined;
      const counts = column.getFacetedUniqueValues();
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Filter by type: ${selected ?? "All types"}`}
              data-active={!!selected}
              className="inline-flex items-center gap-1 rounded-md px-1 hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring data-[active=true]:text-accent"
            >
              Type <ChevronDown aria-hidden="true" className="size-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="rounded-xl">
            <DropdownMenuRadioGroup
              value={selected ?? "all"}
              onValueChange={(value) =>
                column.setFilterValue(value === "all" ? undefined : value)
              }
            >
              <DropdownMenuRadioItem value="all">
                All types
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="Input">
                Inputs ({counts.get("Input") ?? 0})
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="Output">
                Outputs ({counts.get("Output") ?? 0})
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
    cell: ({ row }) => <Badge variant="soft">{row.original.type}</Badge>,
  },
  { accessorKey: "index", header: "Index" },
  {
    accessorKey: "address",
    header: "Address",
    cell: ({ row: { original } }) =>
      original.address ? (
        <IdentifierLink kind="address" value={original.address} />
      ) : (
        original.fallback
      ),
  },
  {
    accessorKey: "linkedHash",
    header: "Related transaction",
    cell: ({ row: { original } }) => {
      const { linkedHash, linkedIndex, type } = original;
      if (!linkedHash) {
        if (type === "Input") return "—";
        if (original.fallback === "OP_RETURN") return "Unspendable";
        return (
          <Tooltip>
            <TooltipTrigger className="cursor-help rounded-sm underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
              No recorded spend
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              The explorer has not indexed a transaction that spends this
              output.
            </TooltipContent>
          </Tooltip>
        );
      }
      const Icon = type === "Input" ? ArrowDownLeft : ArrowUpRight;
      const relation =
        type === "Output"
          ? "Spending transaction"
          : linkedIndex != null
            ? `Previous output #${linkedIndex}`
            : "Previous transaction";
      return (
        <IdentifierLink
          kind="transaction"
          value={linkedHash}
          prefix={
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5" />
              {type === "Input" ? "From" : "Spent by"}
            </span>
          }
          fragment={linkedIndex != null ? `output-${linkedIndex}` : undefined}
          linkLabel={`${relation}: ${linkedHash}`}
        />
      );
    },
  },
  {
    accessorKey: "amount",
    header: "Amount (DASH)",
    cell: ({ row }) => metricDuffs(row.original.amount),
  },
];

export function TransactionInputsOutputs({
  transaction,
  coinbase,
}: {
  transaction: ApiTransaction;
  coinbase: boolean;
}) {
  const fragment = useLocation({ select: (location) => location.hash });
  const titleId = useId();
  const { vIn, vOut } = transaction;
  const rows = useMemo<IoEntry[]>(
    () => [
      ...(vIn ?? []).map(
        (input, index): IoEntry => ({
          type: "Input",
          index,
          address: input.address,
          amount: transactionAmount(input.amount),
          linkedHash: input.prevTxHash,
          linkedIndex: input.vOutIndex,
          fallback: coinbase ? "Coinbase" : "No address",
        }),
      ),
      ...(vOut ?? []).map(
        (output): IoEntry => ({
          type: "Output",
          index: output.number,
          address: output.address,
          amount: transactionAmount(output.value),
          linkedHash: output.spentTxId,
          fallback: output.scriptPubKeyASM?.startsWith("OP_RETURN")
            ? "OP_RETURN"
            : "Script output",
        }),
      ),
    ],
    [vIn, vOut, coinbase],
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getFilteredRowModel: getFilteredRowModel(),
    getRowId: (row) => `${row.type}-${row.index}`,
  });
  useEffect(() => {
    if (/^output-\d+$/.test(fragment))
      document.getElementById(fragment)?.scrollIntoView({ block: "center" });
  }, [fragment]);
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-3xl bg-card p-4 sm:p-6"
    >
      <TableHeading
        id={titleId}
        className="mb-4"
        label="Inputs & outputs"
        count={table.getRowModel().rows.length}
      />
      <div className="overflow-x-auto">
        <DataTable
          table={table}
          variant="plain"
          growColumn="address"
          caption="Transaction inputs and outputs"
          className={`${listTableClassName} [&_.dash-data-mono]:text-[13px] [&_.dash-data-mono]:leading-5 [&_[data-column=index]]:text-right [&_[data-column=amount]]:text-right [&_[data-column=linkedHash]]:min-w-52 [&_td[data-column=linkedHash]]:w-2/5 [&_tr:target]:bg-action-subtle`}
          getRowProps={(row) => ({
            id: row.type === "Output" ? `output-${row.index}` : undefined,
          })}
          isFetching={false}
          isEmpty={!table.getRowModel().rows.length}
          emptyMessage={
            table.getColumn("type")?.getIsFiltered()
              ? "No entries of this type."
              : "No inputs or outputs."
          }
        />
      </div>
    </section>
  );
}
