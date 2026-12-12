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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { proposalsQueryOptions } from "@/lib/api/governance";
import type { ApiGovernanceObject } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import { proposalsAnchor } from "@/lib/governance";
import { appStore } from "@/lib/store";
import { DAY_MS } from "@/lib/time";
import { BlockAge } from "@/themes/dash/components/block-age";
import { DaoHint } from "@/themes/dash/components/dao-hint";
import { GovernanceTable } from "@/themes/dash/components/governance-table";
import { IdentifierLink } from "@/themes/dash/components/identifier-link";
import { NetYesBadge } from "@/themes/dash/components/net-yes-badge";
import { TableHeading } from "@/themes/dash/components/table-heading";
import { VoteCountBadge } from "@/themes/dash/components/vote-count-badge";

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
  daysUntilStart: number | null;
  rank: number | undefined;
};
const headerLayout =
  "inline-flex min-h-6 items-center gap-1 whitespace-nowrap align-middle text-sm font-semibold text-foreground";
function periodBadge(period: string) {
  return `inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${period === "Active" ? "bg-positive-brand/12 text-success" : period === "Upcoming" ? "bg-action-subtle text-accent" : "bg-secondary text-muted-foreground"}`;
}
function SortHeader({
  column,
  label,
  hint,
  compact = false,
}: {
  column: Column<ListedProposal>;
  label: string;
  hint?: string;
  compact?: boolean;
}) {
  const order = column.getIsSorted();
  const Icon =
    order === "asc" ? ArrowUp : order === "desc" ? ArrowDown : ArrowUpDown;
  const button = (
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
      {compact ? (
        <span aria-hidden="true" className="grid size-6 place-items-center">
          {order ? <Icon className="size-3" /> : "#"}
        </span>
      ) : (
        <>
          <span>{label}</span>
          <span
            className={`inline-flex size-6 items-center justify-center rounded-md group-hover:bg-action-subtle group-hover:text-accent ${order ? "text-accent" : "text-muted-foreground"}`}
          >
            <Icon className="size-3" aria-hidden="true" />
          </span>
        </>
      )}
    </button>
  );
  return hint ? (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent className="max-w-64">{hint}</TooltipContent>
    </Tooltip>
  ) : (
    button
  );
}
const PeriodHeaderContext = createContext<ReactNode>(null);
function PeriodHeader() {
  return useContext(PeriodHeaderContext);
}
function proposalColumns(
  threshold: number | null | undefined,
  funding?: Map<string, boolean>,
): ColumnDef<ListedProposal>[] {
  const voteColumns: ColumnDef<ListedProposal>[] = (
    [
      [
        "absoluteYesCount",
        "Net yes",
        "Weighted yes votes minus weighted no votes.",
      ],
      [
        "yesCount",
        "Yes",
        "Weighted votes for funding: masternode 1, evonode 4.",
      ],
      [
        "noCount",
        "No",
        "Weighted votes against funding: masternode 1, evonode 4.",
      ],
      [
        "abstainCount",
        "Abstain",
        "Weighted abstentions. They do not affect net yes.",
      ],
    ] as const
  ).map(([key, label, hint]) => ({
    id: key,
    accessorFn: (row) => row[key] ?? undefined,
    sortingFn: "basic",
    sortUndefined: "last",
    sortDescFirst: true,
    header: ({ column }) => (
      <SortHeader column={column} label={label} hint={hint} />
    ),
    cell: ({ row }) => {
      const value = row.original[key];
      if (key === "absoluteYesCount") {
        return (
          <NetYesBadge
            value={value}
            yes={row.original.yesCount}
            no={row.original.noCount}
            enoughVotes={row.original.enoughVotes}
            threshold={threshold}
            outsideBudget={
              !!row.original.hash && funding?.get(row.original.hash) === false
            }
          />
        );
      }
      return <VoteCountBadge outcome={label} value={value} />;
    },
  }));
  return [
    {
      accessorKey: "rank",
      sortUndefined: "last",
      sortDescFirst: false,
      sortingFn: "basic",
      header: ({ column }) => (
        <SortHeader
          column={column}
          label="Rank"
          compact
          hint="Rank by net yes across all listed proposals. Ties share a rank."
        />
      ),
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.rank ?? "—"}</span>
      ),
    },
    {
      accessorKey: "period",
      header: PeriodHeader,
      cell: ({
        row: {
          original: { period, startEpoch, endEpoch, daysUntilStart },
        },
      }) => {
        const boundary = period === "Upcoming" ? startEpoch : endEpoch;
        if (period === "Unknown" || boundary == null)
          return <span className={periodBadge(period)}>Unknown</span>;
        const hint = {
          Upcoming: `Starts in ${daysUntilStart} ${daysUntilStart === 1 ? "day" : "days"}.`,
          Active: "End of the active payment period.",
          Ended: "End of the payment period.",
        }[period];
        const date = calendarDate(boundary * 1000);
        return (
          <DaoHint label={`${period}: ${date}`} description={hint}>
            <span className={periodBadge(period)}>{date}</span>
          </DaoHint>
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
      header: ({ column }) => (
        <SortHeader
          column={column}
          label="Requested"
          hint="DASH requested per budget cycle."
        />
      ),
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
  const rows = useMemo(() => {
    const proposals = (query.data ?? []).filter(
      (row) => row.objectType === "Proposal",
    );
    const scores = proposals
      .flatMap(({ absoluteYesCount }) =>
        absoluteYesCount == null ? [] : [absoluteYesCount],
      )
      .sort((a, b) => b - a);
    const ranks = new Map<number, number>();
    scores.forEach((score, index) => {
      if (!ranks.has(score)) ranks.set(score, index + 1);
    });
    return proposals.map<ListedProposal>((row) => ({
      ...row,
      rank:
        row.absoluteYesCount == null
          ? undefined
          : ranks.get(row.absoluteYesCount),
      period: paymentPeriod(row, minute * 60),
      daysUntilStart:
        row.startEpoch != null && row.startEpoch > minute * 60
          ? Math.ceil((row.startEpoch * 1000 - minute * 60_000) / DAY_MS)
          : null,
    }));
  }, [query.data, minute]);
  return { query, rows, network };
}

export function ProposalsSection({
  query,
  rows,
  network,
  search,
  threshold,
  funding,
  refresh,
}: ReturnType<typeof useListedProposals> & {
  refresh: ReactNode;
  search: string;
  threshold: number | null | undefined;
  funding?: Map<string, boolean>;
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
  const columns = useMemo(
    () => proposalColumns(threshold, funding),
    [threshold, funding],
  );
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
      className="min-w-0 scroll-mt-24 rounded-3xl bg-card p-4 sm:p-6 [&_thead_th]:py-2 [&_[data-column=rank]]:px-1.5 [&_[data-column=rank]]:text-center"
    >
      <PeriodHeaderContext.Provider value={periodHeader}>
        <GovernanceTable
          key={network}
          initialSorting={[{ id: "absoluteYesCount", desc: true }]}
          storageKey="dao-proposals"
          filterKey={period}
          controls={
            <>
              <TableHeading
                className="mr-auto"
                label="Proposals"
                count={query.data ? filtered.length : undefined}
              />
              {refresh}
            </>
          }
          externalSearch={search}
          caption="Governance proposals and funding votes"
          growColumn="paymentAddress"
          rows={filtered}
          columns={columns}
          skeletonWidths={columns.map((_, index) =>
            index === 0 ? "w-3" : "w-16",
          )}
          searchLabel="Name, hash or address"
          searchText={searchText}
          busy={query.isPending}
          emptyMessage={
            query.isError && !query.data
              ? "Proposals unavailable."
              : search.trim()
                ? "No matching results."
                : period === "all"
                  ? "No proposals reported."
                  : "No proposals for this payment period."
          }
        />
      </PeriodHeaderContext.Provider>
    </section>
  );
}
