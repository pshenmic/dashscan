import type { ColumnDef } from "@tanstack/react-table";
import type { ApiTransaction } from "@/lib/api/types";
import { TableHeading } from "@/themes/dash/components/table-heading";
import { transactionAmount } from "@/themes/dash/lib/transaction-metrics";
import { BlockAge } from "./block-age";
import { ColumnLabel } from "./column-label";
import { FormattedAmount } from "./formatted-amount";
import { IdentifierLink } from "./identifier-link";
import { LatestRecordsTable } from "./latest-records-table";
import { statusColumn } from "./transaction-status";
import { TransactionTypeCell } from "./transaction-type-badge";

const columns: ColumnDef<ApiTransaction>[] = [
  statusColumn,
  {
    accessorKey: "hash",
    header: "Transaction Hash",
    cell: ({ row: { original: transaction } }) => (
      <IdentifierLink accent kind="transaction" value={transaction.hash} />
    ),
  },
  {
    accessorKey: "type",
    header: "Type",
    cell: ({ row }) => <TransactionTypeCell type={row.original.type} />,
  },
  {
    accessorKey: "amount",
    header: () => (
      <ColumnLabel
        label="Output (DASH)"
        description="Sum of all outputs, including change, in DASH."
      />
    ),
    cell: ({ row }) => (
      <FormattedAmount
        emphasized
        value={transactionAmount(row.original.amount).replace(/ DASH$/, "")}
      />
    ),
  },
  {
    accessorKey: "timestamp",
    header: () => (
      <ColumnLabel
        label="Timestamp"
        description="Time since the containing block's timestamp. Transactions in the same block share this time."
      />
    ),
    cell: ({ row }) =>
      row.original.timestamp ? (
        <BlockAge timestamp={row.original.timestamp} />
      ) : (
        "—"
      ),
  },
];

export function LatestTransactionsTable({
  rows,
  total,
  busy,
  error,
  onRetry,
}: {
  rows: ApiTransaction[];
  total?: number;
  busy: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="min-w-0 rounded-3xl dash-home-panel p-4 sm:p-6">
      <TableHeading
        as="h3"
        label="Transaction List"
        count={total}
        countTitle="Estimated total indexed transactions"
      />
      {error && (
        <p role="alert" className="dash-body-compact mt-4 text-destructive">
          Could not load transactions.{" "}
          {rows.length > 0 && "Showing the last available data. "}
          <button
            type="button"
            className="underline"
            onClick={() => void onRetry()}
          >
            Try again
          </button>
        </p>
      )}
      <div className="mt-6">
        <LatestRecordsTable
          rows={rows}
          columns={columns}
          busy={busy}
          growColumn="hash"
          caption="Latest mined transactions, newest blocks first. Timestamp refers to the containing block. Output total includes all outputs, including change."
          emptyMessage={
            error ? "Transaction data unavailable" : "No transactions found."
          }
          className="[&_[data-column=amount]]:text-right [&_[data-column=timestamp]]:text-right"
        />
      </div>
    </div>
  );
}
