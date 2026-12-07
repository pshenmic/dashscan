import { formatNumber } from "@/lib/format";
import { DaoHint } from "./dao-hint";

export function NetYesBadge({
  value,
  yes,
  no,
  enoughVotes,
  threshold,
}: {
  value: number | null;
  yes: number | null;
  no: number | null;
  enoughVotes?: boolean | null;
  threshold?: number | null;
}) {
  if (value == null) return "—";
  const met = enoughVotes ?? (threshold == null ? null : value >= threshold);
  const status =
    met == null
      ? "Vote threshold unknown"
      : met
        ? "Vote threshold met"
        : "Below vote threshold";
  return (
    <DaoHint
      description={
        <>
          {yes != null && no != null && yes - no === value
            ? `${formatNumber(yes)} yes − ${formatNumber(no)} no = ${formatNumber(value)}. `
            : "Net yes = yes − no. "}
          {status}.
          {met && " Payout is not guaranteed."}
        </>
      }
    >
      <span
        className={`inline-flex min-w-10 items-center justify-center whitespace-nowrap rounded-full border border-transparent px-2 py-1 text-xs font-semibold tabular-nums ${met ? "bg-positive-brand/12 text-success" : "bg-secondary text-muted-foreground"}`}
      >
        {formatNumber(value)}
        <span className="sr-only"> · {status}</span>
      </span>
    </DaoHint>
  );
}
