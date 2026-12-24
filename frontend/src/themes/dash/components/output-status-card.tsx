import { Badge } from "@/components/ui/badge";
import type { outputSummary } from "@/themes/dash/lib/transaction-detail";
import { InfoPopover } from "./info-popover";
import { TransactionAmount } from "./transaction-amount";
import { DetailRow, TransactionCard } from "./transaction-card";

const neutral = "border-border bg-foreground/4 text-muted-foreground";
const outputStatuses = [
  {
    status: "spent",
    label: "Spent",
    description: "A confirmed transaction has spent this output.",
    badge: "border-brand/20 bg-action-subtle text-accent",
  },
  {
    status: "unspent",
    label: "Unspent",
    description: "No transaction is recorded as spending this output.",
    badge: "border-success/20 bg-positive-brand/12 text-success",
  },
  {
    status: "pending",
    label: "Pending spend",
    description:
      "Another transaction spends this output but is not yet in a block.",
    badge:
      "border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  {
    status: "unspendable",
    label: "Unspendable",
    description: "This output cannot be spent.",
    badge: neutral,
  },
  {
    status: "unknown",
    label: "Unknown",
    description: "Spending data is unavailable for this output.",
    badge: neutral,
  },
] as const;

export function OutputStatusCard({
  summary,
}: {
  summary: ReturnType<typeof outputSummary>;
}) {
  const { groups, nextTransactions } = summary;
  return (
    <TransactionCard
      title="Output status"
      headerEnd={
        <InfoPopover
          label={`Spending txs: ${nextTransactions}`}
          trigger={`Spending txs · ${nextTransactions}`}
        >
          Unique transactions spending these outputs, including unconfirmed
          ones.
        </InfoPopover>
      }
    >
      {outputStatuses.map(({ status, label, badge, description }) => {
        const { count, amount } = groups[status];
        if (!count && (status === "unknown" || status === "unspendable"))
          return null;
        return (
          <DetailRow
            key={status}
            label={
              <InfoPopover
                label={`${label}: ${count}`}
                triggerClassName="inline-flex rounded-full"
                trigger={
                  <Badge
                    variant="outline"
                    className={`h-6 px-2 py-0 ${count ? badge : neutral}`}
                  >
                    {label}{" "}
                    <span className="font-semibold tabular-nums">{count}</span>
                  </Badge>
                }
              >
                {description}
              </InfoPopover>
            }
          >
            <TransactionAmount value={amount} />
          </DetailRow>
        );
      })}
    </TransactionCard>
  );
}
