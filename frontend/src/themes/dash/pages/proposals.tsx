import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import type { Column, ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from "react";
import { useClockValue } from "@/components/render-clock";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { proposalsQueryOptions } from "@/lib/api/governance";
import type { ApiGovernanceObject } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import { proposalsAnchor } from "@/lib/governance";
import { appStore } from "@/lib/store";
import { BlockAge } from "@/themes/dash/components/block-age";
import { GovernanceTable } from "@/themes/dash/components/governance-table";
import { IdentifierLink } from "@/themes/dash/components/identifier-link";

const number = (value: number | null) =>
  value == null ? "—" : formatNumber(value, { maximumFractionDigits: 8 });
const calendarDate = (value: string | number) =>
  formatDateTime(value, { year: "numeric", month: "short", day: "numeric" });
const searchText = (row: ApiGovernanceObject) =>
  [row.name, row.hash, row.paymentAddress].join(" ");
function paymentPeriod(
  { startEpoch, endEpoch }: ApiGovernanceObject,
  now: number,
) {
  if (startEpoch == null || endEpoch == null || endEpoch <= startEpoch)
    return "Unknown";
  if (now < startEpoch) return "Upcoming";
  return now < endEpoch ? "Active" : "Ended";
}

type ListedProposal = ApiGovernanceObject & {
  period: ReturnType<typeof paymentPeriod>;
};
const headerLayout =
  "inline-flex min-h-6 items-center gap-1 whitespace-nowrap align-middle text-sm font-semibold text-foreground";
const voteBadge =
  "inline-flex min-w-10 items-center justify-center whitespace-nowrap rounded-full border px-2 py-1 text-xs font-semibold tabular-nums";
function periodBadge(period: string) {
  return `inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${period === "Active" ? "bg-positive-brand/12 text-success" : period === "Upcoming" ? "bg-action-subtle text-accent" : "bg-secondary text-muted-foreground"}`;
}
function SortHeader({
  column,
  label,
}: {
  column: Column<ListedProposal>;
  label: string;
}) {
  const order = column.getIsSorted();
  const Icon =
    order === "asc" ? ArrowUp : order === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      aria-label={`Sort by ${label}`}
      onClick={() =>
        column.toggleSorting(
          order ? order === "asc" : column.getFirstSortDir() === "desc",
        )
      }
      className={`${headerLayout} group rounded-md focus-visible:outline-2 focus-visible:outline-ring`}
    >
      <span>{label}</span>
      <span
        className={`inline-flex size-6 items-center justify-center rounded-md group-hover:bg-action-subtle group-hover:text-accent ${order ? "text-accent" : "text-muted-foreground"}`}
      >
        <Icon className="size-3" aria-hidden="true" />
      </span>
    </button>
  );
}
const PeriodHeaderContext = createContext<ReactNode>(null);
function PeriodHeader() {
  return useContext(PeriodHeaderContext);
}
function proposalColumns(
  threshold: number | null | undefined,
): ColumnDef<ListedProposal>[] {
  const voteColumns: ColumnDef<ListedProposal>[] = (
    [
      ["absoluteYesCount", "Net yes"],
      ["yesCount", "Yes", "border-action-subtle bg-action-subtle"],
      ["noCount", "No", "border-border bg-foreground/12"],
      [
        "abstainCount",
        "Abstain",
        "border-border bg-secondary text-muted-foreground",
      ],
    ] as const
  ).map(([key, label, color]) => ({
    id: key,
    accessorFn: (row) => row[key] ?? undefined,
    sortingFn: "basic",
    sortUndefined: "last",
    sortDescFirst: true,
    header: ({ column }) => <SortHeader column={column} label={label} />,
    cell: ({ row }) => {
      const value = row.original[key];
      if (value == null) return "—";
      if (key === "absoluteYesCount") {
        const meetsThreshold =
          row.original.enoughVotes ??
          (threshold == null ? null : value >= threshold);
        const status =
          meetsThreshold == null
            ? "Vote threshold unknown"
            : meetsThreshold
              ? "Vote threshold met"
              : "Below vote threshold";
        return (
          <span
            className={`${voteBadge} border-transparent ${meetsThreshold ? "bg-positive-brand/12 text-success" : "bg-secondary text-muted-foreground"}`}
            title={status}
          >
            {number(value)}
            <span className="sr-only"> · {status}</span>
          </span>
        );
      }
      return <span className={`${voteBadge} ${color}`}>{number(value)}</span>;
    },
  }));
  return [
    {
      accessorKey: "period",
      header: PeriodHeader,
      cell: ({
        row: {
          original: { period, startEpoch, endEpoch },
        },
      }) => {
        const boundary = period === "Upcoming" ? startEpoch : endEpoch;
        const dateLabel =
          period === "Upcoming"
            ? "Upcoming · Starts"
            : period === "Active"
              ? "Active · Ends"
              : "Ended";
        return (
          <span
            title={period === "Unknown" ? undefined : dateLabel}
            className={periodBadge(period)}
          >
            {period === "Unknown" || boundary == null ? (
              "Unknown"
            ) : (
              <>
                <span className="sr-only">{dateLabel}: </span>
                {calendarDate(boundary * 1000)}
              </>
            )}
          </span>
        );
      },
    },
    {
      id: "name",
      accessorFn: (row) => row.name || row.hash || undefined,
      sortingFn: "alphanumeric",
      sortDescFirst: false,
      sortUndefined: "last",
      header: ({ column }) => <SortHeader column={column} label="Proposal" />,
      cell: ({ row: { original } }) =>
        original.hash ? (
          <Link
            to="/dao/$hash"
            params={{ hash: original.hash }}
            title={original.name || original.hash}
            className="block max-w-64 truncate font-semibold text-accent hover:underline"
          >
            {original.name || original.hash}
          </Link>
        ) : (
          <span
            className="block max-w-64 truncate"
            title={original.name ?? undefined}
          >
            {original.name || "—"}
          </span>
        ),
    },
    {
      accessorKey: "paymentAddress",
      header: () => (
        <span className={headerLayout} title="Payment address">
          Payment<span className="sr-only"> address</span>
        </span>
      ),
      cell: ({ row: { original } }) =>
        original.paymentAddress ? (
          <IdentifierLink kind="address" value={original.paymentAddress} />
        ) : (
          "—"
        ),
    },
    {
      id: "paymentAmount",
      accessorFn: (row) => row.paymentAmount ?? undefined,
      sortingFn: "basic",
      sortUndefined: "last",
      sortDescFirst: true,
      header: ({ column }) => <SortHeader column={column} label="Requested" />,
      cell: ({ row }) =>
        row.original.paymentAmount == null
          ? "—"
          : `${number(row.original.paymentAmount)} DASH`,
    },
    ...voteColumns,
    {
      id: "creationTime",
      accessorFn: (row) => {
        const timestamp = Date.parse(row.creationTime ?? "");
        return Number.isFinite(timestamp) ? timestamp : undefined;
      },
      sortingFn: "basic",
      sortDescFirst: true,
      sortUndefined: "last",
      header: ({ column }) => <SortHeader column={column} label="Created" />,
      cell: ({ row }) =>
        row.original.creationTime ? (
          <BlockAge timestamp={row.original.creationTime} />
        ) : (
          "—"
        ),
    },
  ];
}
export function useListedProposals() {
  const minute = useClockValue((now) => Math.floor(now / 60_000));
  const network = useStore(appStore, (state) => state.network);
  const query = useQuery({
    ...proposalsQueryOptions({ network, proposalType: "all" }),
    refetchInterval: 30_000,
  });
  const rows = useMemo(
    () =>
      (query.data ?? [])
        .filter((row) => row.objectType === "Proposal")
        .map<ListedProposal>((row) => ({
          ...row,
          period: paymentPeriod(row, minute * 60),
        })),
    [query.data, minute],
  );
  return { query, rows, network };
}

export function ProposalsSection({
  heading,
  query,
  rows,
  network,
  search,
  threshold,
}: ReturnType<typeof useListedProposals> & {
  heading: ReactNode;
  search: string;
  threshold: number | null | undefined;
}) {
  const [period, setPeriod] = useState("all");
  const periods = useMemo(() => {
    const counts = { Active: 0, Upcoming: 0, Ended: 0, Unknown: 0 };
    for (const row of rows) counts[row.period]++;
    return Object.entries(counts).filter(([, count]) => count > 0);
  }, [rows]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (period === "all" || row.period === period) &&
        (!term || searchText(row).toLowerCase().includes(term)),
    );
  }, [period, rows, search]);
  const columns = useMemo(() => proposalColumns(threshold), [threshold]);
  const periodHeader = (
    <Select value={period} onValueChange={setPeriod}>
      <SelectTrigger
        size="sm"
        aria-label={
          period === "all"
            ? "Filter by payment period"
            : `Filter by payment period: ${period}`
        }
        className={`${headerLayout} border-0 px-1 py-0 shadow-none dark:bg-transparent hover:bg-action-subtle ${period === "all" ? "" : "bg-action-subtle text-accent"}`}
      >
        Period
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        className="w-max min-w-32 rounded-lg p-0.5 [&_[role=option]+[role=option]]:mt-1"
      >
        {([["all", rows.length], ...periods] as [string, number][]).map(
          ([value, count]) => (
            <SelectItem
              key={value}
              value={value}
              textValue={value === "all" ? "All" : value}
              className="min-h-8 rounded-md px-2 py-0.5 focus:bg-surface-subtle focus:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=checked]:bg-action-subtle data-[state=checked]:font-semibold pointer-coarse:min-h-11 [&>[data-slot=select-item-indicator]]:hidden [&>span:last-child]:flex-1 [&>span:last-child]:justify-between"
            >
              <span className={periodBadge(value)}>
                {value === "all" ? "All" : value}
              </span>
              <span className="ms-auto text-xs tabular-nums">
                {formatNumber(count)}
              </span>
            </SelectItem>
          ),
        )}
      </SelectContent>
    </Select>
  );
  return (
    <section
      id={proposalsAnchor}
      aria-label="Listed proposals"
      className="min-w-0 scroll-mt-24 rounded-3xl bg-card p-4 sm:p-6 [&_thead_th]:py-2"
    >
      {query.isError && !query.data && heading}
      {query.isError && (
        <p role="alert">
          Could not load proposals.{" "}
          <button
            type="button"
            className="text-accent underline"
            onClick={() => void query.refetch()}
          >
            Try again
          </button>
        </p>
      )}
      {(!query.isError || query.data) && (
        <PeriodHeaderContext.Provider value={periodHeader}>
          <GovernanceTable
            key={network}
            initialSorting={[{ id: "absoluteYesCount", desc: true }]}
            storageKey="dao-proposals"
            filterKey={period}
            controls={heading}
            externalSearch={search}
            caption="Governance proposals and funding votes"
            growColumn="paymentAddress"
            rows={filtered}
            columns={columns}
            searchLabel="Name, hash or address"
            searchText={searchText}
            busy={query.isPending}
            emptyMessage={
              search.trim()
                ? "No matching results."
                : period === "all"
                  ? "No proposals reported."
                  : "No proposals for this payment period."
            }
          />
        </PeriodHeaderContext.Provider>
      )}
    </section>
  );
}
