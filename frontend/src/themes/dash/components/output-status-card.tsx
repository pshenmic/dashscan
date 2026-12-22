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
    badge: "border-brand/20 bg-action-subtle text-accent",
  },
  {
    status: "unspent",
    label: "Unspent",
    badge: "border-success/20 bg-positive-brand/12 text-success",
  },
  {
    status: "pending",
    label: "Pending",
    badge:
      "border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  {
    status: "unspendable",
    label: "Unspendable",
    badge: neutral,
  },
  {
    status: "unknown",
    label: "Unknown",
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
          Unique transactions spending these outputs, including pending ones.
        </InfoPopover>
      }
    >
      {outputStatuses.map(({ status, label, badge }) => {
        const { count, amount } = groups[status];
        if (!count && (status === "unknown" || status === "unspendable"))
          return null;
        return (
          <DetailRow
            key={status}
            label={
              <Badge
                variant="outline"
                className={`h-6 px-2 py-0 ${count ? badge : neutral}`}
              >
                {label}{" "}
                <span className="font-semibold tabular-nums">{count}</span>
              </Badge>
            }
          >
            <TransactionAmount value={amount} />
          </DetailRow>
        );
      })}
    </TransactionCard>
  );
}
