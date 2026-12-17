import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeading({
  label,
  children,
  id,
  className,
}: {
  label: string;
  children?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <h1
      id={id}
      className={cn(
        "dash-heading-page min-w-0 sm:dash-heading-hero",
        className,
      )}
    >
      <span className="shrink-0 font-extrabold text-brand">{label}</span>
      {children != null && <> {children}</>}
    </h1>
  );
}
