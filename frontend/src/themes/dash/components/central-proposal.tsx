import { Link } from "@tanstack/react-router";
import { ExternalLink, MessageSquare } from "lucide-react";
import { Hint } from "@/components/ui/tooltip";
import { type CentralProposal, centralLink } from "@/lib/api/dashcentral";

export function ProposalName({
  hash,
  name,
  metadata,
  archived = false,
}: {
  hash: string | null;
  name: string | null;
  metadata?: CentralProposal;
  archived?: boolean;
}) {
  const title = metadata?.title?.trim() || name || "—";
  const source = centralLink(metadata?.dw_url);
  const label = name && name !== title ? `${title} · ${name}` : title;
  const className = "truncate font-semibold text-accent hover:underline";
  return (
    <div className="flex max-w-44 items-center min-[1400px]:max-w-56">
      <Hint content={label}>
        {archived ? (
          source ? (
            <a
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              className={className}
            >
              {title}
              <ExternalLink aria-hidden="true" className="ml-1 inline size-3" />
            </a>
          ) : (
            <span className="truncate">{title}</span>
          )
        ) : hash ? (
          <Link to="/dao/$hash" params={{ hash }} className={className}>
            {title}
          </Link>
        ) : (
          <span className="truncate">{title}</span>
        )}
      </Hint>
    </div>
  );
}

export function ProposalComments({ metadata }: { metadata?: CentralProposal }) {
  const count = metadata?.comment_amount;
  const discussion = centralLink(metadata?.dw_url_comments);
  if (!discussion || !count)
    return <span className="text-muted-foreground">{count ?? "—"}</span>;
  return (
    <Hint content="Open discussion on DashCentral">
      <a
        href={discussion}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${count} comments on DashCentral for ${metadata?.title || metadata?.name}`}
        className="inline-flex min-h-6 items-center gap-1 rounded text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <MessageSquare aria-hidden="true" className="size-3.5" />
        {count}
      </a>
    </Hint>
  );
}

export function ProposalCycles({ metadata }: { metadata?: CentralProposal }) {
  const total = metadata?.total_payment_count;
  if (total === 1) return <span className="tabular-nums">1</span>;
  const left = metadata?.remaining_payment_count;
  if (!total || left == null || left > total)
    return <span className="text-muted-foreground">—</span>;
  return (
    <span className="tabular-nums">
      {total - left} <span className="text-muted-foreground">/ {total}</span>
    </span>
  );
}
