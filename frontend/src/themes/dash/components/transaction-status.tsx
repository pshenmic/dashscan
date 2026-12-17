import type { ColumnDef } from "@tanstack/react-table";
import { Check, Shield } from "lucide-react";
import { Hint } from "@/components/ui/tooltip";
import type { ApiTransaction } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  hasInstantLock,
  isPendingTransaction,
} from "../lib/transaction-detail";
import { ColumnLabel } from "./column-label";

const confirmationSteps = [1, 2, 3, 4, 5, 6];
const statusButtonClass =
  "relative mx-auto flex size-6 cursor-help items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring";

export const statusColumn = {
  id: "status",
  header: () => (
    <ColumnLabel
      label="Status"
      description="Dashed: pending. Lightning: InstantSend. Filled shield: ChainLock. Check: 6+ confirmations."
    />
  ),
  cell: ({ row }) => <TransactionStatus transaction={row.original} />,
} satisfies ColumnDef<ApiTransaction>;

function TransactionStatus({ transaction }: { transaction: ApiTransaction }) {
  const { chainLocked } = transaction;
  const confirmations = transaction.confirmations ?? 0;
  if (confirmations >= confirmationSteps.length) {
    return (
      <Hint content="Confirmed">
        <button
          type="button"
          aria-label="Confirmed"
          className={statusButtonClass}
        >
          <Check
            aria-hidden="true"
            className="size-5 text-success"
            strokeWidth={2.5}
          />
        </button>
      </Hint>
    );
  }
  const pending = isPendingTransaction(transaction);
  const instant = hasInstantLock(transaction);
  const count =
    confirmations > 0
      ? `${formatNumber(confirmations)} confirmation${confirmations === 1 ? "" : "s"}`
      : undefined;
  const locked = !pending && chainLocked;
  const label = pending
    ? instant
      ? "InstantSend"
      : "Pending"
    : locked
      ? "ChainLock"
      : (count ?? "Confirmed");

  return (
    <Hint
      content={
        locked && count ? (
          <span className="flex flex-col items-center gap-0.5">
            <span>ChainLock</span>
            <span className="tabular-nums">{count}</span>
          </span>
        ) : (
          label
        )
      }
    >
      <button
        type="button"
        aria-label={locked && count ? `ChainLock, ${count}` : label}
        className={cn(
          statusButtonClass,
          pending &&
            !instant &&
            "before:absolute before:inset-0 before:rounded-full motion-safe:before:animate-pulse motion-safe:before:bg-foreground/5",
        )}
      >
        <Shield
          aria-hidden="true"
          strokeWidth={1.25}
          strokeDasharray={pending && !instant ? "3 3" : undefined}
          className={cn(
            "size-6 text-muted-foreground motion-safe:transition-colors",
            pending && instant && "text-accent",
            locked && "fill-current/10 text-success",
          )}
        >
          {pending && instant && (
            <path
              d="M13.5 6 8 12.5h3.5L10.5 18l5.5-7h-3.5z"
              fill="none"
              strokeWidth="1.25"
            />
          )}
          {confirmations > 0 && (
            <text
              x="12"
              y="16"
              textAnchor="middle"
              stroke="none"
              fill="currentColor"
              className="fill-foreground text-[12px] font-medium tabular-nums"
            >
              {confirmations}
            </text>
          )}
        </Shield>
        {confirmations > 0 && (
          <span
            aria-hidden="true"
            className="absolute -bottom-1 grid h-0.5 w-7 grid-cols-6 gap-px"
          >
            {confirmationSteps.map((step) => (
              <span
                key={step}
                className={cn(
                  "rounded-full motion-safe:transition-colors",
                  step <= confirmations ? "bg-success" : "bg-foreground/15",
                )}
              />
            ))}
          </span>
        )}
      </button>
    </Hint>
  );
}
