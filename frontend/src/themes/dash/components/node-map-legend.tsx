import { LoaderCircle } from "lucide-react";

export function NodeMapLegend({
  peers = false,
  loading,
}: {
  peers?: boolean;
  loading: boolean;
}) {
  return (
    <output className="pointer-events-none absolute bottom-2 left-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-sm sm:left-6">
      {loading ? (
        <>
          <LoaderCircle
            aria-hidden="true"
            className="size-4 text-accent motion-safe:animate-spin"
          />
          {peers ? "Loading peer locations…" : "Loading masternode locations…"}
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-positive-brand"
          />
          {peers ? "Available" : "Enabled"}
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${peers ? "bg-[var(--peer-map-track)]" : "bg-destructive"}`}
          />
          {peers ? "Unconfirmed" : "PoSe-banned"}
        </>
      )}
    </output>
  );
}
