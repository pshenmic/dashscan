import { useHydrated, useLocation } from "@tanstack/react-router";
import {
  type ColumnDef,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Hint } from "@/components/ui/tooltip";
import type { ApiTransaction } from "@/lib/api/types";
import { metricDuffs } from "@/themes/dash/lib/home-metrics";
import {
  flowTarget,
  linkedFragment,
  outputStatus,
  transactionAmount,
  type transactionTotals,
} from "@/themes/dash/lib/transaction-detail";
import { DataTable, listTableClassName } from "./data-table";
import { IdentifierLink } from "./identifier-link";
import { TableHeading } from "./table-heading";
import { TransactionAmount } from "./transaction-amount";

type Entry = {
  index: number;
  address: string | null;
  amount: number | null;
  hash?: string | null;
  linkedIndex?: number | null;
  status: ReturnType<typeof outputStatus> | "coinbase" | "previous";
};

const previewSize = 10;
const relationLabels = {
  previous: "From",
  coinbase: "No previous output",
  platform: "OP_RETURN",
  unspendable: "Unspendable",
  pending: "Pending",
  spent: "Spent by",
  unspent: "Unspent",
  unknown: "Unknown",
};

function Relation({ entry, input }: { entry: Entry; input: boolean }) {
  const { hash, linkedIndex, status } = entry;
  const label = relationLabels[status];
  if (!hash)
    return (
      <span
        className={
          status === "unspent" ? "text-success" : "text-muted-foreground"
        }
      >
        {label}
      </span>
    );
  const target = input ? "output" : "input";
  const Icon = input ? ArrowLeft : ArrowRight;
  return (
    <IdentifierLink
      kind="transaction"
      accent
      value={hash}
      fragment={linkedFragment(input, linkedIndex)}
      linkLabel={`${label} ${hash}${linkedIndex != null ? `, ${target} #${linkedIndex}` : ""}`}
      prefix={
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <Icon aria-hidden="true" className="size-3.5" />
          <span
            className={status === "pending" ? undefined : "hidden sm:inline"}
          >
            {label}
          </span>
          {linkedIndex != null && (
            <span className="hidden xl:inline">
              {target} #{linkedIndex}
            </span>
          )}
        </span>
      }
    />
  );
}

function matchesAddress(entry: Entry, address?: string) {
  return !!address && entry.address === address;
}

function FlowTable({
  input,
  entries,
  total,
  target,
}: {
  input: boolean;
  entries: Entry[];
  total: number | null;
  target: ReturnType<typeof flowTarget>;
}) {
  const title = input ? "Inputs" : "Outputs";
  const prefix = input ? "input" : "output";
  const [expanded, setExpanded] = useState(() =>
    entries.some(
      (entry, index) =>
        index >= previewSize &&
        (target.id === `${prefix}-${entry.index}` ||
          matchesAddress(entry, target.address)),
    ),
  );
  const rows = useMemo(
    () => (expanded ? entries : entries.slice(0, previewSize)),
    [entries, expanded],
  );
  const columns = useMemo<ColumnDef<Entry>[]>(
    () => [
      { accessorKey: "index", header: "#" },
      {
        accessorKey: "address",
        header: input ? "Source" : "Destination",
        cell: ({ row: { original: entry } }) => {
          const selected = matchesAddress(entry, target.address);
          return (
            <div className="grid min-w-0 gap-0.5">
              {entry.address ? (
                <IdentifierLink
                  kind="address"
                  value={entry.address}
                  linkLabel={
                    selected ? `Selected address: ${entry.address}` : undefined
                  }
                />
              ) : entry.status === "platform" ? (
                <Hint content="Block reward allocated to the Dash Platform credit pool.">
                  <span className="w-fit cursor-help">
                    Platform credit pool
                  </span>
                </Hint>
              ) : (
                <span>
                  {entry.status === "coinbase"
                    ? "Coinbase"
                    : input
                      ? "No address"
                      : entry.status === "unspendable"
                        ? "OP_RETURN"
                        : "Script output"}
                </span>
              )}
              <div className="grid min-h-6 min-w-0 items-center text-xs [&_.dash-data-mono]:text-xs">
                <Relation entry={entry} input={input} />
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "amount",
        header: "DASH",
        cell: ({ row }) => (
          <span className="font-semibold">
            {metricDuffs(row.original.amount)}
          </span>
        ),
      },
    ],
    [input, target.address],
  );
  const table = useReactTable({
    columns,
    data: rows,
    getRowId: (entry) => String(entry.index),
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <section
      id={`${prefix}s`}
      tabIndex={-1}
      aria-label={title}
      className="min-w-0 rounded-3xl bg-card p-3 sm:p-5"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <TableHeading label={title} count={entries.length} />
        {total != null && (
          <span className="font-semibold">
            <TransactionAmount value={total} />
          </span>
        )}
      </div>
      <DataTable
        table={table}
        variant="plain"
        growColumn="address"
        caption={`Transaction ${title.toLowerCase()}`}
        className={`${listTableClassName} dash-flow-table [&_.dash-data-mono]:text-[13px] [&_[data-column=amount]]:text-right [&_td[data-grow]]:min-w-0 [&_td]:px-1.5 [&_th]:px-1.5 sm:[&_td]:px-3 sm:[&_th]:px-3`}
        getRowProps={(entry) => {
          const id = `${prefix}-${entry.index}`;
          const matches = matchesAddress(entry, target.address);
          return {
            id,
            tabIndex: target.id === id || matches ? -1 : undefined,
            "data-address-match": matches || undefined,
            "aria-current": target.id === id ? "location" : undefined,
          };
        }}
        isFetching={false}
        isEmpty={!entries.length}
        emptyMessage={`No ${title.toLowerCase()}`}
      />
      {entries.length > previewSize && (
        <button
          type="button"
          className="min-h-10 rounded-lg px-2 text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? "Show less"
            : `Show all ${entries.length} ${title.toLowerCase()}`}
        </button>
      )}
    </section>
  );
}

export function TransactionInputsOutputs({
  transaction,
  totals,
  viewedAddress,
}: {
  transaction: ApiTransaction;
  totals: ReturnType<typeof transactionTotals>;
  viewedAddress?: string;
}) {
  const hash = useLocation({ select: (location) => location.hash });
  const hydrated = useHydrated();
  const fragment = hydrated ? hash : "";
  const target = flowTarget(fragment, viewedAddress);
  const sectionId = `io-${transaction.hash}`;
  const inputs = useMemo(
    () =>
      (transaction.vIn ?? []).map(
        (input, index): Entry => ({
          index,
          address: input.address,
          amount: transactionAmount(input.amount),
          hash: input.prevTxHash,
          linkedIndex: input.vOutIndex,
          status: input.prevTxHash
            ? "previous"
            : totals.coinbase
              ? "coinbase"
              : "unknown",
        }),
      ),
    [transaction.vIn, totals.coinbase],
  );
  const platformReward =
    totals.coinbase &&
    !!transaction.extraPayload &&
    "creditPoolBalance" in transaction.extraPayload &&
    transaction.extraPayload.creditPoolBalance != null;
  const outputs = useMemo(
    () =>
      (transaction.vOut ?? []).map(
        (output): Entry => ({
          index: output.number,
          address: output.address,
          amount: transactionAmount(output.value),
          hash: output.spentTxId,
          linkedIndex: output.spentIndex,
          status: outputStatus(output, platformReward),
        }),
      ),
    [transaction.vOut, platformReward],
  );
  useEffect(() => {
    if (!hydrated) return;
    if (!fragment && !viewedAddress) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(sectionId);
      if (fragment === "inputs" || fragment === "outputs") {
        const table = document.getElementById(fragment);
        table?.focus({ preventScroll: true });
        table?.scrollIntoView({ block: "start" });
        return;
      }
      const row = section?.querySelector<HTMLElement>(
        '[data-address-match], [aria-current="location"]',
      );
      if (row) {
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: "center" });
      } else if (fragment === sectionId) {
        section?.scrollIntoView({ block: "start" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [fragment, hydrated, sectionId, viewedAddress]);
  return (
    <div
      key={target.id ?? target.address}
      id={sectionId}
      className="relative grid scroll-mt-22 items-start gap-4 lg:grid-cols-2 lg:gap-8"
    >
      <FlowTable input entries={inputs} total={totals.input} target={target} />
      <ArrowRight
        aria-hidden="true"
        className="absolute left-1/2 top-6 hidden size-5 -translate-x-1/2 text-muted-foreground lg:block"
      />
      <FlowTable
        input={false}
        entries={outputs}
        total={totals.output}
        target={target}
      />
    </div>
  );
}
