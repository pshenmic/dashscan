import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getTransactionType,
  getTxTypeBadgeStyle,
  getTxTypeLabel,
} from "@/lib/transaction-types";

export const transactionAttributes = [
  {
    key: "coinjoin",
    label: "CoinJoin",
    hint: "Matches the pattern of a CoinJoin mixing transaction.",
  },
  {
    key: "multisig",
    label: "Multisig",
    hint: "Contains a multisignature script.",
  },
] as const;

export function TransactionTypeBadge({
  type,
  withTooltip = true,
}: {
  type: string | number | null | undefined;
  withTooltip?: boolean;
}) {
  const metadata = getTransactionType(type);
  const label = getTxTypeLabel(type);
  const badge = (
    <Badge
      variant="outline"
      tabIndex={withTooltip ? 0 : undefined}
      className={`h-6 max-w-36 font-medium ${getTxTypeBadgeStyle(type)}`}
    >
      <span className="truncate">{label}</span>
    </Badge>
  );
  if (!withTooltip) return badge;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent className="max-w-72 wrap-anywhere">
        {metadata?.description ?? label}
      </TooltipContent>
    </Tooltip>
  );
}

export function TransactionTypeCell({ type }: { type: string | null }) {
  return (
    <div className="flex w-36 items-center">
      <TransactionTypeBadge type={type} />
    </div>
  );
}
