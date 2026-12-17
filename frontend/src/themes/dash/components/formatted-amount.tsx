import { cn } from "@/lib/utils";

export function FormattedAmount({
  value,
  unit,
  emphasized = false,
}: {
  value: string;
  unit?: string;
  emphasized?: boolean;
}) {
  const [whole, fraction] = value.split(".");

  return (
    <span
      className={cn(
        "tabular-nums text-foreground",
        emphasized ? "font-semibold" : "font-medium",
      )}
    >
      {whole}
      {fraction && <span className="text-muted-foreground">.{fraction}</span>}
      {unit && value !== "—" && (
        <span className="text-muted-foreground"> {unit}</span>
      )}
    </span>
  );
}
