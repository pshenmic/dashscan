import { Link } from "@tanstack/react-router";
import {
  type ColumnDef,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ApiBlock } from "@/lib/api/types";
import { BlockAge } from "@/themes/dash/components/block-age";
import { BlockColumnSearch } from "@/themes/dash/components/block-column-search";
import {
  DataTable,
  listTableClassName,
} from "@/themes/dash/components/data-table";
import { FormattedAmount } from "@/themes/dash/components/formatted-amount";
import { IdentifierLink } from "@/themes/dash/components/identifier-link";
import {
  metricBytes,
  metricDuffs,
  metricNumber,
} from "@/themes/dash/lib/home-metrics";

const columns: ColumnDef<ApiBlock>[] = [
  {
    accessorKey: "height",
    enableSorting: true,
    header: ({ column }) => (
      <BlockColumnSearch
        kind="height"
        sorting={{
          order: column.getIsSorted() === "asc" ? "asc" : "desc",
          onChange: (order) => column.toggleSorting(order === "desc"),
        }}
      />
    ),
    cell: ({ row }) => (
      <Link
        to="/blocks/$hashOrHeight"
        params={{ hashOrHeight: row.original.hash }}
        className="rounded-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {metricNumber(row.original.height, 0)}
      </Link>
    ),
  },
  {
    accessorKey: "hash",
    header: () => <BlockColumnSearch kind="hash" />,
    cell: ({ row }) => (
      <IdentifierLink accent kind="block" value={row.original.hash} />
    ),
  },
  {
    accessorKey: "txCount",
    header: "Txs",
    cell: ({ row }) => metricNumber(row.original.txCount, 0),
  },
  {
    accessorKey: "fees",
    header: "Fees (DASH)",
    cell: ({ row }) => (
      <FormattedAmount emphasized value={metricDuffs(row.original.fees)} />
    ),
  },
  {
    accessorKey: "size",
    header: "Size",
    cell: ({ row }) => metricBytes(row.original.size),
  },
  {
    accessorKey: "difficulty",
    header: "Difficulty",
    cell: ({ row }) => metricNumber(row.original.difficulty, 4),
  },
  {
    accessorKey: "timestamp",
    header: "Timestamp",
    cell: ({ row }) => <BlockAge timestamp={row.original.timestamp} />,
  },
];

export function BlocksTable({
  blocks,
  arrivals,
  busy,
  emptyMessage,
  order,
  onOrderChange,
  skeletonRows = 10,
}: {
  blocks: ApiBlock[];
  arrivals?: Set<string>;
  busy: boolean;
  emptyMessage: string;
  order: "asc" | "desc";
  onOrderChange: (order: "asc" | "desc") => void;
  skeletonRows?: number;
}) {
  const table = useReactTable({
    data: blocks,
    columns,
    defaultColumn: { enableSorting: false },
    manualSorting: true,
    enableSortingRemoval: false,
    enableMultiSort: false,
    state: { sorting: [{ id: "height", desc: order === "desc" }] },
    onSortingChange: (updater) => {
      const current = [{ id: "height", desc: order === "desc" }];
      const next = typeof updater === "function" ? updater(current) : updater;
      onOrderChange(next[0]?.desc ? "desc" : "asc");
    },
    getCoreRowModel: getCoreRowModel(),
    getRowId: (block) => block.hash,
  });
  return (
    <div className="overflow-x-auto">
      <DataTable
        table={table}
        getRowProps={(row) => ({
          "data-arrival": arrivals?.has(row.hash) || undefined,
        })}
        variant="plain"
        growColumn="hash"
        isFetching={busy}
        isEmpty={blocks.length === 0}
        skeletonRows={skeletonRows}
        skeletonWidths={[
          "w-24",
          "w-52",
          "w-10",
          "w-24",
          "w-16",
          "w-24",
          "w-24",
        ]}
        emptyMessage={emptyMessage}
        caption={
          order === "desc"
            ? "Indexed blocks, highest first"
            : "Indexed blocks, lowest first"
        }
        className={`${listTableClassName} min-w-[960px] [&_.dash-data-mono]:text-[13px] [&_.dash-data-mono]:leading-5 [&_[data-column=difficulty]]:min-w-44 [&_[data-column]:not([data-column=height]):not([data-column=hash])]:text-right`}
      />
    </div>
  );
}
