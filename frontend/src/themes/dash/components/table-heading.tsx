import type { ReactNode } from "react";
import { Hint } from "@/components/ui/tooltip";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export function BlockTip({
  height,
  estimate,
}: {
  height?: number | null;
  estimate?: number;
}) {
  if (height == null) return null;
  return (
    <Hint
      content={
        estimate == null
          ? "Latest block height"
          : `Latest block height. Estimated indexed rows: ${formatNumber(estimate)}.`
      }
    >
      <span className="text-muted-foreground tabular-nums">
        #{formatNumber(height)}
      </span>
    </Hint>
  );
}

export function TableHeading({
  as: Heading = "h2",
  id,
  label,
  count,
  countTitle,
  className,
  children,
}: {
  as?: "h2" | "h3";
  id?: string;
  label: ReactNode;
  count?: number | null;
  countTitle?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Heading
      id={id}
      className={cn(
        "flex flex-wrap items-baseline gap-x-2 text-xl font-extrabold",
        className,
      )}
    >
      {label}
      {count != null && Number.isSafeInteger(count) && count >= 0 && (
        <Hint content={countTitle}>
          <span className="text-muted-foreground tabular-nums">
            {formatNumber(count)}
          </span>
        </Hint>
      )}
      {children}
    </Heading>
  );
}
