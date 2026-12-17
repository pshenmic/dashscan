import { formatNumber } from "@/lib/format";
import { DaoHint } from "./dao-hint";

export function NetYesBadge({
  value,
  yes,
  no,
  enoughVotes,
  threshold,
  outsideBudget,
}: {
  value: number | null;
  yes: number | null;
  no: number | null;
  enoughVotes?: boolean | null;
  threshold?: number | null;
  outsideBudget?: boolean;
}) {
  if (value == null) return "—";
  const met = enoughVotes ?? (threshold == null ? null : value >= threshold);
  const skipped = met && outsideBudget;
  const status =
    met == null
      ? "Vote threshold unknown"
      : met
        ? "Vote threshold met"
        : "Below vote threshold";
  return (
    <DaoHint
      description={
        <span className="grid gap-1 text-left tabular-nums">
          <span>
            {yes != null && no != null && yes - no === value
              ? `${formatNumber(yes)} yes − ${formatNumber(no)} no = ${formatNumber(value)}`
              : "Net yes = yes − no"}
          </span>
          <span>
            {threshold != null
              ? `Threshold: ${formatNumber(threshold)}`
              : status}
            {skipped && " · Outside projected budget"}
          </span>
        </span>
      }
    >
      <span
        className={`inline-flex min-w-10 items-center justify-center whitespace-nowrap rounded-full border border-transparent px-2 py-1 text-xs font-semibold tabular-nums ${skipped ? "bg-amber-500/10 text-amber-800 dark:text-amber-300" : met ? "bg-positive-brand/12 text-success" : "bg-secondary text-muted-foreground"}`}
      >
        {formatNumber(value)}
        {skipped && " · Outside budget"}
        <span className="sr-only"> · {status}</span>
      </span>
    </DaoHint>
  );
}
