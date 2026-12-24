import type { ReactNode } from "react";
import { InfoPopover } from "./info-popover";

export function TransactionCard({
  title,
  headerEnd,
  children,
}: {
  title: string;
  headerEnd?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-card p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-extrabold">{title}</h2>
        {headerEnd && (
          <span className="text-sm font-medium tabular-nums text-muted-foreground">
            {headerEnd}
          </span>
        )}
      </div>
      <dl
        aria-label={title}
        className="dash-transaction-fields mt-2 divide-y divide-border text-sm"
      >
        {children}
      </dl>
    </section>
  );
}

export function DetailRow({
  label,
  description,
  children,
  align = "center",
}: {
  label: ReactNode;
  description?: string;
  children: ReactNode;
  align?: "center" | "start";
}) {
  return (
    <div
      className={`grid grid-cols-[min(42%,8rem)_minmax(0,1fr)] gap-3 py-2 ${align === "start" ? "items-start" : "items-center"}`}
    >
      <dt className="text-muted-foreground">
        {description ? (
          <InfoPopover label={description} trigger={label}>
            {description}
          </InfoPopover>
        ) : (
          label
        )}
      </dt>
      <dd className="flex min-h-6 min-w-0 items-center justify-end text-right font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}
