import {
  type ColumnDef,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from "lucide-react";
import { useMemo } from "react";
import { metricNames, type Pair } from "@/lib/dashboard";
import { formatNumber } from "@/lib/format";
import type { Network } from "@/lib/store";
import { DAY_MS } from "@/lib/time";
import {
  type ComparisonRow,
  comparisonUnit,
  intervalLabel,
} from "../lib/comparison";
import { DataTable, listTableClassName } from "./data-table";
import { TableHeading } from "./table-heading";

interface Props {
  pair: Pair;
  rows: ComparisonRow[];
  network: Network;
  active?: number;
  pinned?: number;
  onHover: (time?: number) => void;
  onPin: (time?: number) => void;
}

export function ComparisonTable({
  pair,
  rows,
  network,
  active,
  pinned,
  onHover,
  onPin,
}: Props) {
  const headings = useMemo(
    () => [
      "Interval · UTC",
      ...pair.map((key) => {
        const unit = comparisonUnit(key);
        return unit ? `${metricNames[key]} (${unit})` : metricNames[key];
      }),
    ],
    [pair],
  );
  const columns = useMemo<ColumnDef<ComparisonRow>[]>(
    () =>
      headings.map((label, index) => ({
        id: String(index),
        accessorFn: (row) =>
          index === 0 ? row.time : (row.values[index - 1] ?? undefined),
        sortUndefined: "last",
        sortingFn: "basic",
        header: ({ column }) => {
          const direction = column.getIsSorted();
          const Icon =
            direction === "desc"
              ? ArrowDown
              : direction === "asc"
                ? ArrowUp
                : ArrowUpDown;
          return (
            <button
              type="button"
              onClick={column.getToggleSortingHandler()}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-action-subtle hover:text-accent ${index ? "ml-auto" : ""}`}
            >
              {label}
              <Icon aria-hidden="true" className="size-3.5" />
            </button>
          );
        },
        cell: ({ row }) => {
          if (!index)
            return (
              <button
                type="button"
                className="rounded-md text-accent hover:underline"
                aria-pressed={pinned === row.original.time}
                onClick={(event) => {
                  event.stopPropagation();
                  onPin(
                    pinned === row.original.time
                      ? undefined
                      : row.original.time,
                  );
                }}
              >
                {intervalLabel(row.original)}
              </button>
            );
          const value = row.original.values[index - 1];
          return (
            <span className="block text-right">
              {value === null
                ? "No data"
                : formatNumber(value, { maximumFractionDigits: 8 })}
            </span>
          );
        },
      })),
    [headings, pinned, onPin],
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => String(row.time),
    initialState: { sorting: [{ id: "0", desc: true }] },
    enableSortingRemoval: false,
  });
  const hours = ((rows[0].until - rows[0].time) * 24) / DAY_MS;
  const step = Number.isInteger(hours / 24)
    ? `${hours / 24}D`
    : Number.isInteger(hours)
      ? `${hours}H`
      : "";
  const csv = useMemo(
    () =>
      [
        ["Start UTC", "End UTC (exclusive)", ...headings.slice(1)],
        ...rows.map((row) => [
          new Date(row.time).toISOString(),
          new Date(row.until).toISOString(),
          ...row.values,
        ]),
      ]
        .map((row) => row.join(","))
        .join("\r\n"),
    [rows, headings],
  );
  return (
    <section aria-label="Historical data" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TableHeading
          label="Historical data"
          count={rows.length}
          countTitle="Visible intervals"
        >
          {step && (
            <span className="text-sm font-medium text-muted-foreground">
              {step} · UTC
            </span>
          )}
        </TableHeading>
        <a
          className="inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-sm font-medium hover:text-accent"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
          download={`${network}-${pair.join("-")}.csv`}
        >
          <Download className="size-4" />
          Export CSV
        </a>
      </div>
      <div className="overflow-x-auto">
        <DataTable
          table={table}
          isFetching={false}
          isEmpty={!rows.length}
          caption="Historical data by UTC interval"
          className={`${listTableClassName} whitespace-nowrap [&_th]:py-1 [&_tr[aria-current=true]>td]:bg-action-subtle`}
          onRowClick={(row) =>
            onPin(row.time === pinned ? undefined : row.time)
          }
          getRowProps={(row) => ({
            "aria-current": active === row.time || undefined,
            onMouseEnter: () => onHover(row.time),
            onMouseLeave: () => onHover(),
            onFocus: () => onHover(row.time),
            onBlur: () => onHover(),
          })}
        />
      </div>
    </section>
  );
}
