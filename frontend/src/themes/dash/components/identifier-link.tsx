import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Hint } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CopyButton } from "./copy-button";

export function IdentifierLink({
  value,
  kind,
  prefix,
  fragment,
  linkLabel,
  viewedAddress,
  accent = false,
  rowLink = false,
}: {
  value: string;
  kind: "address" | "block" | "transaction" | "masternode" | "proposal";
  prefix?: ReactNode;
  fragment?: string;
  linkLabel?: string;
  viewedAddress?: string;
  accent?: boolean;
  rowLink?: boolean;
}) {
  const destination =
    kind === "address"
      ? { to: "/address/$address" as const, params: { address: value } }
      : kind === "block"
        ? {
            to: "/blocks/$hashOrHeight" as const,
            params: { hashOrHeight: value },
          }
        : kind === "masternode"
          ? { to: "/masternodes/$hash" as const, params: { hash: value } }
          : kind === "proposal"
            ? { to: "/dao/$hash" as const, params: { hash: value } }
            : {
                to: "/transactions/$hash" as const,
                params: { hash: value },
                search: viewedAddress ? { address: viewedAddress } : {},
              };

  return (
    <div className="flex w-0 min-w-full items-center gap-2">
      {prefix && <span className="shrink-0">{prefix}</span>}
      <Hint content={rowLink ? null : (linkLabel ?? value)}>
        <Link
          {...destination}
          hash={fragment}
          data-row-link={rowLink || undefined}
          aria-label={linkLabel}
          className={cn(
            "dash-data-mono min-w-0 flex-1 truncate hover:text-accent hover:underline underline-offset-2 focus-visible:underline focus-visible:outline-2 focus-visible:outline-ring",
            accent && "text-accent",
          )}
        >
          {rowLink ? (
            <Hint content={linkLabel ?? value}>
              <span className="relative z-10">{value}</span>
            </Hint>
          ) : (
            value
          )}
        </Link>
      </Hint>
      <CopyButton
        value={value}
        label={`Copy ${kind === "address" ? "address" : kind === "masternode" ? "ProTxHash" : `${kind} hash`}`}
      />
    </div>
  );
}
