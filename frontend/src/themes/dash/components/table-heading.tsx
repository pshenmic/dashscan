import type { ReactNode } from "react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export function TableHeading({
  as: Heading = "h2",
  id,
  label,
  count,
  countTitle,
  className,
  children,
}: {
  as?: "h1" | "h2" | "h3";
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
        <span className="text-muted-foreground tabular-nums" title={countTitle}>
          {formatNumber(count)}
        </span>
      )}
      {children}
    </Heading>
  );
}
