import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useStore } from "@tanstack/react-store";
import type { Column, ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ColumnTrigger } from "@/components/explorer/column-trigger";
import { useClockValue } from "@/components/render-clock";
import {
  Hint,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  type CentralProposal,
  centralCache,
  centralList,
  centralProposalOptions,
} from "@/lib/api/dashcentral";
import { proposalsQueryOptions } from "@/lib/api/governance";
import type { ApiGovernanceObject } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import { proposalsAnchor } from "@/lib/governance";
import { appStore } from "@/lib/store";
import { DAY_MS } from "@/lib/time";
import { BlockAge } from "@/themes/dash/components/block-age";
import {
  ProposalComments,
  ProposalCycles,
  ProposalName,
} from "@/themes/dash/components/central-proposal";
import { ColumnLabel } from "@/themes/dash/components/column-label";
import { ColumnSelect } from "@/themes/dash/components/column-select";
import { CopyButton } from "@/themes/dash/components/copy-button";
import { DaoHint } from "@/themes/dash/components/dao-hint";
import { GovernanceTable } from "@/themes/dash/components/governance-table";
import { IdentifierLink } from "@/themes/dash/components/identifier-link";
import { NetYesBadge } from "@/themes/dash/components/net-yes-badge";
import { TableHeading } from "@/themes/dash/components/table-heading";
import { VoteBadge } from "@/themes/dash/components/vote-count-badge";

const number = (value: number | null) =>
  value == null ? "—" : formatNumber(value, { maximumFractionDigits: 8 });
const calendarDate = (value: string | number) =>
  formatDateTime(value, { year: "numeric", month: "short", day: "numeric" });
const searchText = (row: ListedProposal) =>
  [
    row.name,
    row.hash,
    row.paymentAddress,
    row.metadata?.title,
    row.metadata?.owner_username,
  ].join(" ");
function paymentPeriod(
  { startEpoch, endEpoch }: ApiGovernanceObject,
  now: number,
): "Active" | "Upcoming" | "Ended" | "Unknown" {
  if (startEpoch == null || endEpoch == null || endEpoch <= startEpoch)
    return "Unknown";
  if (now < startEpoch) return "Upcoming";
  return now < endEpoch ? "Active" : "Ended";
}

type ListedProposal = Pick<
  ApiGovernanceObject,
  | "name"
  | "hash"
  | "paymentAddress"
  | "paymentAmount"
  | "creationTime"
  | "startEpoch"
  | "endEpoch"
  | "absoluteYesCount"
  | "yesCount"
  | "noCount"
  | "abstainCount"
  | "enoughVotes"
> & {
  metadata?: CentralProposal;
  period: ReturnType<typeof paymentPeriod> | "Archived";
  daysUntilStart: number | null;
  rank: number | undefined;
};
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
    <ColumnTrigger
      active={!!order}
      icon={compact && !order ? null : Icon}
      aria-label={`Sort by ${label}`}
      onClick={() =>
        column.toggleSorting(
          order ? order === "asc" : column.getFirstSortDir() === "desc",
        )
      }
      className={compact ? "w-8 mx-0 px-0" : undefined}
    >
      {compact ? (order ? null : "#") : label}
    </ColumnTrigger>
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
const cyclesHeader = () => (
  <ColumnLabel
    label="Cycles"
    description="Elapsed / planned budget cycles, not confirmed payments."
  />
);
const commentsHeader = () => (
  <ColumnLabel
    label="Comments"
    description="DashCentral comments. A dash means no data."
  />
);

function MissingAuthor({ hash }: { hash: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const client = useQueryClient();
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const options = centralProposalOptions(hash, true);
      if (client.getQueryState(options.queryKey)?.status !== "error")
        void client.prefetchQuery(options);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [client, hash]);
  return (
    <span ref={ref} className="text-muted-foreground">
      —
    </span>
  );
}

const outcomes = [
  { key: "yesCount", label: "Yes" },
  { key: "noCount", label: "No" },
  { key: "abstainCount", label: "Abstain" },
] as const;
type VoteKey = (typeof outcomes)[number]["key"];

const voteOptions = outcomes.flatMap(({ key, label }) =>
  ["desc", "asc"].map((direction) => ({
    value: `${key}:${direction}`,
    label: `${label} ${direction === "desc" ? "↓" : "↑"}`,
  })),
);

function VoteBreakdown({ proposal }: { proposal: ListedProposal }) {
  const summary = outcomes
    .map(({ key, label }) => `${label}: ${number(proposal[key])}`)
    .join(" · ");
  return (
    <div className="w-max">
      <DaoHint label={summary} description={summary}>
        <span className="grid min-h-8 grid-cols-3 items-center gap-1">
          {outcomes.map(({ key, label }) => (
            <VoteBadge key={key} outcome={label} compact>
              {number(proposal[key])}
            </VoteBadge>
          ))}
        </span>
      </DaoHint>
    </div>
  );
}

function proposalColumns(
  history: boolean,
  loadAuthors: boolean,
  voteKey: VoteKey,
  setVoteKey: (key: VoteKey) => void,
  threshold: number | null | undefined,
  funding?: Map<string, boolean>,
): ColumnDef<ListedProposal>[] {
  const columns: ColumnDef<ListedProposal>[] = [
    {
      id: "rank",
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
      id: "period",
      accessorFn: (row) =>
        (row.period === "Upcoming" ? row.startEpoch : row.endEpoch) ??
        undefined,
      sortUndefined: "last",
      sortingFn: "basic",
      header: ({ column }) => (
        <SortHeader
          column={column}
          label="Period"
          hint={
            history
              ? "Scheduled end of the payment period."
              : "Start for upcoming proposals, end for active proposals."
          }
        />
      ),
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
          Archived: "Scheduled end of the payment period.",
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
      id: "cycles",
      header: cyclesHeader,
      cell: ({ row }) => <ProposalCycles metadata={row.original.metadata} />,
    },
    {
      id: "name",
      accessorFn: (row) => row.metadata?.title || row.name || undefined,
      sortingFn: "alphanumeric",
      sortDescFirst: false,
      sortUndefined: "last",
      header: ({ column }) => <SortHeader column={column} label="Proposal" />,
      cell: ({ row: { original } }) => (
        <ProposalName
          hash={original.hash}
          name={original.name}
          metadata={original.metadata}
          archived={history}
        />
      ),
    },
    {
      id: "author",
      accessorFn: (row) => row.metadata?.owner_username?.trim() || undefined,
      sortingFn: "alphanumeric",
      sortDescFirst: false,
      sortUndefined: "last",
      header: ({ column }) => (
        <SortHeader
          column={column}
          label="Author"
          hint="Proposal owner on DashCentral."
        />
      ),
      cell: ({ getValue, row }) => {
        const author = getValue<string | undefined>();
        if (!author && loadAuthors && row.original.hash)
          return <MissingAuthor hash={row.original.hash} />;
        return author ? (
          <Hint content={author}>
            <span className="block max-w-20 truncate min-[1400px]:max-w-24">
              {author}
            </span>
          </Hint>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      id: "comments",
      header: commentsHeader,
      cell: ({ row }) => <ProposalComments metadata={row.original.metadata} />,
    },
    {
      accessorKey: "hash",
      header: "Hash",
      cell: ({
        row: {
          original: { hash },
        },
      }) => {
        if (!hash) return "—";
        if (!history) return <IdentifierLink kind="proposal" value={hash} />;
        return (
          <div className="flex w-0 min-w-full items-center gap-2">
            <Hint content={hash}>
              <span className="dash-data-mono truncate">{hash}</span>
            </Hint>
            <CopyButton value={hash} label="Copy proposal hash" />
          </div>
        );
      },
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
    {
      id: "absoluteYesCount",
      accessorFn: (row) => row.absoluteYesCount ?? undefined,
      sortingFn: "basic",
      sortUndefined: "last",
      sortDescFirst: true,
      header: ({ column }) => (
        <SortHeader
          column={column}
          label="Net yes"
          hint={
            history
              ? "Yes minus no, as recorded by DashCentral."
              : "Weighted yes votes minus weighted no votes."
          }
        />
      ),
      cell: ({ row: { original } }) => {
        const value = original.absoluteYesCount;
        if (history)
          return value == null ? (
            "—"
          ) : (
            <span className={periodBadge("Archived")}>
              {formatNumber(value)}
            </span>
          );
        return (
          <NetYesBadge
            value={value}
            yes={original.yesCount}
            no={original.noCount}
            enoughVotes={original.enoughVotes}
            threshold={threshold}
            outsideBudget={
              !!original.hash && funding?.get(original.hash) === false
            }
          />
        );
      },
    },
    {
      id: voteKey,
      accessorFn: (row) => row[voteKey] ?? undefined,
      sortingFn: "basic",
      sortUndefined: "last",
      header: ({ column, table }) => {
        const order = column.getIsSorted();
        const selected = outcomes.find((item) => item.key === voteKey);
        return (
          <div className="text-center">
            <ColumnSelect
              label={
                order
                  ? `${selected?.label} ${order === "desc" ? "↓" : "↑"}`
                  : "Votes"
              }
              ariaLabel="Sort votes by outcome"
              value={order ? `${voteKey}:${order}` : "all"}
              options={voteOptions}
              onChange={(value) => {
                const [key, direction] = value.split(":");
                const outcome = outcomes.find((item) => item.key === key);
                if (!outcome) return;
                setVoteKey(outcome.key);
                table.setSorting([
                  { id: outcome.key, desc: direction === "desc" },
                ]);
              }}
            />
          </div>
        );
      },
      cell: ({ row }) => <VoteBreakdown proposal={row.original} />,
    },
    {
      id: "creationTime",
      accessorFn: (row) => {
        const timestamp = Date.parse(row.creationTime ?? "");
        return Number.isFinite(timestamp) ? timestamp : undefined;
      },
      sortingFn: "basic",
      sortDescFirst: true,
      sortUndefined: "last",
      header: ({ column }) => (
        <SortHeader
          column={column}
          label={history ? "First seen" : "Created"}
          hint={history ? "First detected by DashCentral." : undefined}
        />
      ),
      cell: ({ row }) =>
        row.original.creationTime ? (
          <BlockAge timestamp={row.original.creationTime} />
        ) : (
          "—"
        ),
    },
  ];
  return history ? columns.filter((column) => column.id !== "rank") : columns;
}
export function useListedProposals() {
  const minute = useClockValue((now) => Math.floor(now / 60_000));
  const network = useStore(appStore, (state) => state.network);
  const query = useQuery({
    ...proposalsQueryOptions({ network, proposalType: "all" }),
    refetchOnWindowFocus: true,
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
    return proposals.map((row) => ({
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

function centralTimestamp(value?: string | null) {
  if (!value) return null;
  const timestamp = Date.parse(`${value.replace(" ", "T")}Z`);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function archiveRow(metadata: CentralProposal): ListedProposal {
  const { yes, no } = metadata;
  const end = centralTimestamp(metadata.date_end);
  const firstSeen = centralTimestamp(metadata.date_added);
  return {
    metadata,
    hash: metadata.hash,
    name: metadata.name,
    period: "Archived",
    rank: undefined,
    startEpoch: null,
    endEpoch: end == null ? null : end / 1000,
    daysUntilStart: null,
    paymentAddress: null,
    paymentAmount: metadata.monthly_amount ?? null,
    creationTime: firstSeen == null ? null : new Date(firstSeen).toISOString(),
    yesCount: yes ?? null,
    noCount: no ?? null,
    abstainCount: metadata.abstain ?? null,
    absoluteYesCount: yes == null || no == null ? null : yes - no,
  };
}

export function ProposalsSection({
  period,
  setPeriod,
  clearSearch,
  query,
  rows,
  network,
  search,
  threshold,
  funding,
  refresh,
}: ReturnType<typeof useListedProposals> & {
  period: string;
  setPeriod: (period: string) => void;
  clearSearch: () => void;
  refresh: ReactNode;
  search: string;
  threshold: number | null | undefined;
  funding?: Map<string, boolean>;
}) {
  const history = period === "History" && network === "mainnet";
  const mainnet = network === "mainnet" && typeof window !== "undefined";
  const budget = useQuery({
    ...centralCache,
    queryKey: ["dashcentral", "budget"],
    enabled: mainnet,
    queryFn: ({ signal }) => centralList(signal),
  });
  const archive = useInfiniteQuery({
    ...centralCache,
    queryKey: ["dashcentral", "history"],
    enabled: mainnet && history,
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => centralList(signal, pageParam),
    getNextPageParam: (last, pages) =>
      last.length === 50 ? pages.length + 1 : undefined,
  });
  const archived = useMemo(() => {
    if (!mainnet) return [];
    return [
      ...new Map(
        archive.data?.pages.flat().map((row) => [row.hash, row]),
      ).values(),
    ];
  }, [archive.data, mainnet]);
  const periods = useMemo(() => {
    const counts = { Active: 0, Upcoming: 0, Ended: 0, Unknown: 0 };
    for (const row of rows) counts[row.period]++;
    return Object.entries(counts).filter(([, count]) => count > 0);
  }, [rows]);
  const term = search.trim().toLowerCase();
  const loadAuthors =
    import.meta.env.DEV && mainnet && !history && budget.isFetched;
  const details = useQueries({
    queries:
      mainnet && !history
        ? rows.flatMap(({ hash }) =>
            hash
              ? [
                  {
                    ...centralProposalOptions(hash, true),
                    enabled: false,
                  },
                ]
              : [],
          )
        : [],
    combine: (results) => results.flatMap(({ data }) => (data ? [data] : [])),
  });
  const filtered = useMemo(() => {
    const metadata = new Map(
      [...archived, ...(mainnet ? (budget.data ?? []) : []), ...details].map(
        (row) => [row.hash, row],
      ),
    );
    return rows
      .map((row) => ({
        ...row,
        metadata: row.hash ? metadata.get(row.hash) : undefined,
      }))
      .filter(
        (row) =>
          (period === "all" || row.period === period) &&
          (!term || searchText(row).toLowerCase().includes(term)),
      );
  }, [period, rows, term, archived, mainnet, budget.data, details]);
  const [voteKey, setVoteKey] = useState<VoteKey>("yesCount");
  const columns = useMemo(
    () =>
      proposalColumns(
        history,
        loadAuthors,
        voteKey,
        setVoteKey,
        threshold,
        funding,
      ),
    [history, loadAuthors, voteKey, threshold, funding],
  );
  const archiveRows = useMemo(
    () =>
      history
        ? archived
            .map(archiveRow)
            .filter(
              (row) => !term || searchText(row).toLowerCase().includes(term),
            )
        : [],
    [archived, history, term],
  );
  const historyCount = archive.data
    ? `${formatNumber(archived.length)}${archive.hasNextPage ? "+" : ""}`
    : undefined;
  const filters = [
    {
      label: "Period",
      value: period === "all" ? "" : period,
      clear: () => setPeriod("all"),
    },
    { label: "Search", value: search.trim(), clear: clearSearch },
  ];
  const controls = (
    <>
      <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
        <TableHeading
          label="Proposals"
          count={
            history
              ? term && archive.data
                ? archiveRows.length
                : undefined
              : query.data
                ? filtered.length
                : undefined
          }
          countTitle={history ? "Matches in loaded proposals" : undefined}
        />
        {filters.map(
          ({ label, value, clear }) =>
            value && (
              <button
                key={label}
                type="button"
                onClick={clear}
                aria-label={`Clear ${label.toLowerCase()} filter: ${value}`}
                className="inline-flex h-9 max-w-48 items-center gap-2 rounded-xl bg-secondary px-3 text-xs hover:bg-action-subtle hover:text-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="truncate">{value}</span>
                <X aria-hidden="true" className="size-3 shrink-0" />
              </button>
            ),
        )}
      </div>
      <fieldset
        aria-label="Proposal period"
        className="ml-auto flex min-w-0 flex-wrap gap-1 rounded-xl bg-secondary p-1 max-md:order-last max-md:basis-full"
      >
        {[
          ["all"],
          ...periods,
          ...(network === "mainnet"
            ? [["History", historyCount] as const]
            : []),
        ].map(([value, count]) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            className="rounded-lg px-2.5 py-1 text-sm font-medium text-muted-foreground hover:text-accent focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-accent max-md:grow max-md:px-1 max-md:text-xs"
            onClick={() => setPeriod(value)}
          >
            {value === "all" ? "All" : value}{" "}
            {count != null && (
              <span className="ml-1.5 tabular-nums">{count}</span>
            )}
          </button>
        ))}
      </fieldset>
      {!history && refresh}
    </>
  );
  return (
    <section
      id={proposalsAnchor}
      aria-label="Listed proposals"
      className="min-w-0 scroll-mt-24 rounded-3xl bg-card p-4 sm:p-6 [&_[data-column]]:px-1 min-[1400px]:[&_[data-column]]:px-2 [&_[data-column=rank]]:text-center [&_[data-column=comments]]:text-center [&_[data-column=cycles]]:text-center"
    >
      {history ? (
        <>
          <GovernanceTable
            key="history"
            storageKey="dao-history"
            controls={controls}
            externalSearch={search}
            caption="Archived proposals from DashCentral"
            growColumn="hash"
            rows={archiveRows}
            columns={columns}
            searchLabel="Search loaded proposals"
            searchText={searchText}
            busy={archive.isPending}
            emptyMessage={
              archive.isError
                ? "DashCentral archive unavailable."
                : term
                  ? "No matches in loaded proposals."
                  : "No archived proposals."
            }
          />
          {(archive.hasNextPage || archive.isError) && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                disabled={archive.isFetching}
                onClick={() =>
                  archive.data ? archive.fetchNextPage() : archive.refetch()
                }
                className="rounded-xl bg-secondary px-4 py-2 text-sm font-medium hover:text-accent disabled:opacity-60"
              >
                {archive.isFetching
                  ? "Loading…"
                  : archive.isError
                    ? "Retry archive"
                    : "Load older proposals"}
              </button>
            </div>
          )}
        </>
      ) : (
        <GovernanceTable
          key={network}
          initialSorting={[{ id: "absoluteYesCount", desc: true }]}
          storageKey="dao-proposals"
          filterKey={period}
          controls={controls}
          externalSearch={search}
          caption="Governance proposals and funding votes"
          growColumn="hash"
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
      )}
    </section>
  );
}
