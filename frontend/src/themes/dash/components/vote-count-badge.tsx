const tones = {
  Yes: "border-action-subtle bg-action-subtle",
  No: "border-border bg-foreground/12",
  Abstain: "border-border bg-secondary text-muted-foreground",
};

const compactTones = {
  Yes: "bg-action-subtle",
  No: "bg-destructive/10 text-destructive",
  Abstain: "bg-secondary text-muted-foreground",
};

export function VoteBadge({
  outcome,
  children,
  compact = false,
}: {
  outcome: keyof typeof tones;
  children: string;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-full text-xs font-semibold tabular-nums ${compact ? `min-w-8 px-1 py-0.5 ${compactTones[outcome]}` : `min-w-10 border px-2 py-1 ${tones[outcome]}`}`}
    >
      {children}
    </span>
  );
}
