import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp } from "lucide-react";
import { createContext, useContext, useMemo, useState } from "react";
import { ColumnTrigger } from "@/components/explorer/column-trigger";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Hint } from "@/components/ui/tooltip";
import type { ApiProposalVote, ApiVoteOutcome } from "@/lib/api/types";
import { TableHeading } from "@/themes/dash/components/table-heading";
import { BlockAge } from "./block-age";
import { ColumnSelect } from "./column-select";
import { CopyButton } from "./copy-button";
import { GovernanceTable } from "./governance-table";
import { IdentifierLink } from "./identifier-link";
import { VoteBadge } from "./vote-count-badge";

const outcomes = ["all", "yes", "no", "abstain"] as const;
const outcomeLabels = { yes: "Yes", no: "No", abstain: "Abstain" } as const;
const searchText = (vote: ApiProposalVote) =>
  [vote.proTxHash, vote.outpoint].join(" ");
const signalColumn: ColumnDef<ApiProposalVote> = {
  accessorKey: "signal",
  header: "Signal",
  cell: ({ row }) => (
    <span className="capitalize text-muted-foreground">
      {row.original.signal}
    </span>
  ),
};
const SearchContext = createContext<{
  value: string;
  onChange: (value: string) => void;
} | null>(null);
function MasternodeHeader() {
  const search = useContext(SearchContext);
  if (!search) return "Masternode";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <ColumnTrigger
          aria-label="Filter by masternode"
          active={Boolean(search.value)}
        >
          Masternode
        </ColumnTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 rounded-xl p-2">
        <Input
          type="search"
          aria-label="Filter by ProTx hash or outpoint"
          placeholder="ProTx hash or outpoint"
          value={search.value}
          onChange={(event) => search.onChange(event.target.value)}
        />
      </PopoverContent>
    </Popover>
  );
}
export function ProposalMasternodeVotes({
  votes,
}: {
  votes: ApiProposalVote[] | null;
}) {
  const [outcome, setOutcome] = useState<"all" | ApiVoteOutcome>("all");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const fundingOnly =
    !!votes?.length && votes.every((vote) => vote.signal === "funding");
  const title = fundingOnly ? "Funding votes" : "Masternode votes";
  const rows = useMemo(
    () =>
      (votes ?? [])
        .filter((row) => outcome === "all" || row.outcome === outcome)
        .filter(
          (row) => !query || searchText(row).toLowerCase().includes(query),
        ),
    [votes, outcome, query],
  );
  const columns = useMemo<ColumnDef<ApiProposalVote>[]>(
    () => [
      {
        id: "masternode",
        header: MasternodeHeader,
        cell: ({ row: { original } }) =>
          original.proTxHash ? (
            <IdentifierLink kind="masternode" value={original.proTxHash} />
          ) : (
            <div className="flex w-0 min-w-full items-center gap-2">
              <span className="shrink-0 text-xs text-muted-foreground">
                Outpoint
              </span>
              <Hint content={original.outpoint}>
                <span className="dash-data-mono min-w-0 flex-1 truncate">
                  {original.outpoint}
                </span>
              </Hint>
              <CopyButton
                value={original.outpoint}
                label="Copy collateral outpoint"
              />
            </div>
          ),
      },
      ...(fundingOnly ? [] : [signalColumn]),
      {
        accessorKey: "outcome",
        header: () => (
          <ColumnSelect
            label="Vote"
            ariaLabel="Filter by vote"
            value={outcome}
            onChange={(value) => {
              const next = outcomes.find((item) => item === value);
              if (next) setOutcome(next);
            }}
            options={outcomes.map((item) =>
              item === "all"
                ? { value: item, label: "All" }
                : {
                    value: item,
                    label: outcomeLabels[item],
                    badge: (
                      <VoteBadge outcome={outcomeLabels[item]}>
                        {outcomeLabels[item]}
                      </VoteBadge>
                    ),
                  },
            )}
          />
        ),
        cell: ({ row }) => {
          const label = outcomeLabels[row.original.outcome];
          return <VoteBadge outcome={label}>{label}</VoteBadge>;
        },
      },
      {
        id: "time",
        accessorFn: (vote) => Date.parse(vote.time),
        sortingFn: "basic",
        header: ({ column }) => {
          const newestFirst = column.getIsSorted() === "desc";
          const Icon = newestFirst ? ArrowDown : ArrowUp;
          return (
            <div className="text-right">
              <ColumnTrigger
                icon={Icon}
                active={!!column.getIsSorted()}
                aria-label={`Sort by timestamp: ${newestFirst ? "oldest" : "newest"} first`}
                onClick={() => column.toggleSorting(!newestFirst)}
              >
                Timestamp
              </ColumnTrigger>
            </div>
          );
        },
        cell: ({ row }) => (
          <div className="text-right">
            <BlockAge timestamp={row.original.time} />
          </div>
        ),
      },
    ],
    [outcome, fundingOnly],
  );
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-3xl border border-border bg-card p-3 sm:p-5 [&_.dash-data-mono]:text-[13px] [&_.dash-data-mono]:leading-5"
    >
      <SearchContext.Provider value={{ value: search, onChange: setSearch }}>
        <GovernanceTable
          rows={rows}
          initialSorting={[{ id: "time", desc: true }]}
          columns={columns}
          caption={title}
          controls={
            <TableHeading
              className="mr-auto"
              label={title}
              count={votes == null ? undefined : rows.length}
            />
          }
          growColumn="masternode"
          storageKey="proposal-votes"
          searchLabel="Filter by ProTx hash or outpoint"
          searchText={searchText}
          externalSearch={search}
          filterKey={outcome}
          emptyMessage={
            !votes
              ? "Vote records unavailable."
              : votes.length
                ? "No votes match these filters."
                : "No votes recorded."
          }
        />
      </SearchContext.Provider>
    </section>
  );
}
