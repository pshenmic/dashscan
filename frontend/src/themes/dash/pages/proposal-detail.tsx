import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { ExternalLink, MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { useClockValue } from "@/components/render-clock";
import { Hint } from "@/components/ui/tooltip";
import { blocksQueryOptions } from "@/lib/api/blocks";
import { centralLink, centralProposalOptions } from "@/lib/api/dashcentral";
import {
  budgetQueryOptions,
  proposalQueryOptions,
  proposalsQueryOptions,
} from "@/lib/api/governance";
import { masternodeStatsQueryOptions } from "@/lib/api/masternodes";
import { priceQueryOptions } from "@/lib/api/price";
import { formatDateTime, formatNumber } from "@/lib/format";
import { proposalsAnchor } from "@/lib/governance";
import { appStore } from "@/lib/store";
import { DAY_MS } from "@/lib/time";
import { CopyButton } from "@/themes/dash/components/copy-button";
import { DaoHint } from "@/themes/dash/components/dao-hint";
import { IdentifierLink } from "@/themes/dash/components/identifier-link";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { ProposalDescription } from "@/themes/dash/components/proposal-description";
import { ProposalMasternodeVotes } from "@/themes/dash/components/proposal-masternode-votes";
import { ProposalPayoutTimeline } from "@/themes/dash/components/proposal-payout-timeline";
import { ProposalVoteHistory } from "@/themes/dash/components/proposal-vote-history";
import {
  nextPayoutTime,
  projectedFunding,
} from "@/themes/dash/lib/dao-metrics";

const metadataBadge =
  "inline-flex h-8 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm";
const metricValue = "text-xl font-semibold tracking-tight tabular-nums";
const metricNote =
  "mt-1 w-fit rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground";
const number = (value: number | null | undefined) =>
  value == null ? "—" : formatNumber(value, { maximumFractionDigits: 8 });
const date = (value: number | string | null | undefined) =>
  value == null
    ? "—"
    : formatDateTime(value, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] items-center gap-3 rounded-xl border border-border bg-card px-3 py-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export default function ProposalDetailPage({ hash }: { hash: string }) {
  const network = useStore(appStore, (state) => state.network);
  const query = useQuery(proposalQueryOptions({ network, hash }));
  const budget = useQuery(budgetQueryOptions({ network }));
  const proposal = query.data;
  const proposalHash = proposal?.hash ?? hash;
  const showCentral =
    network === "mainnet" && proposal?.objectType !== "Trigger";
  const centralQuery = useQuery({
    ...centralProposalOptions(proposalHash),
    enabled: typeof window !== "undefined" && showCentral && !!proposal,
  });
  const central = showCentral ? centralQuery.data : null;
  const now = useClockValue((ms) => Math.floor(ms / 60_000) * 60);
  const active =
    proposal?.startEpoch != null &&
    proposal.endEpoch != null &&
    proposal.startEpoch <= now &&
    now < proposal.endEpoch;
  const ranking = useQuery({
    ...proposalsQueryOptions({ network, proposalType: "all" }),
    enabled: active,
  });
  const superblocks = useQuery({
    ...blocksQueryOptions({
      network,
      superblock: true,
      limit: 2,
      order: "desc",
    }),
    enabled: active,
    staleTime: 60_000,
  });
  const price = useQuery({
    ...priceQueryOptions({ network, currency: "usd" }),
    enabled: network === "mainnet",
  });
  const stats = useQuery({
    ...masternodeStatsQueryOptions(network),
    enabled: proposal?.votes != null,
  });
  if (!proposal)
    return (
      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-10 sm:px-6 lg:px-8">
        <PageHeading label="Proposal" />
        {query.isPending ? (
          <output>Loading proposal…</output>
        ) : query.isError ? (
          <p role="alert">
            Could not load proposal.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="text-accent underline"
            >
              Retry
            </button>
          </p>
        ) : (
          <p>Proposal not found on this network.</p>
        )}
        {!query.isPending && (
          <Link
            to="/dao"
            hash={proposalsAnchor}
            className="text-accent hover:underline"
          >
            Back to proposals
          </Link>
        )}
      </main>
    );
  const net =
    proposal.fundingResult?.absoluteYesCount ?? proposal.absoluteYesCount;
  const name = proposal.name || "Untitled proposal";
  const discussion = centralLink(central?.dw_url_comments);
  const comments = central?.comment_amount;
  const fundingVotes = proposal.votes?.filter(
    (vote) => vote.signal === "funding",
  );
  const voters =
    fundingVotes && new Set(fundingVotes.map((vote) => vote.outpoint)).size;
  const registeredVoters = fundingVotes
    ? new Set(
        fundingVotes.flatMap((vote) =>
          vote.proTxHash ? [vote.proTxHash] : [],
        ),
      ).size
    : null;
  const total = stats.data?.total;
  const share =
    registeredVoters != null &&
    total != null &&
    total > 0 &&
    registeredVoters <= total
      ? formatNumber(registeredVoters / total, {
          style: "percent",
          maximumFractionDigits: 1,
        })
      : null;
  const source =
    proposal.url &&
    /^https?:\/\//i.test(proposal.url) &&
    URL.canParse(proposal.url)
      ? new URL(proposal.url)
      : null;
  const isDashCentral =
    source?.origin === "https://www.dashcentral.org" ||
    source?.origin === "https://dashcentral.org";
  const start = proposal.startEpoch == null ? null : proposal.startEpoch * 1000;
  const upcoming = start != null && start > now * 1000;
  const end = proposal.endEpoch == null ? null : proposal.endEpoch * 1000;
  const deadline =
    end != null && end <= now * 1000 ? null : budget.data?.votingDeadline;
  const threshold = budget.data?.requiredVotes;
  const blocks = superblocks.data?.resultSet;
  const projected = active
    ? projectedFunding(
        proposal,
        nextPayoutTime(blocks?.[0], blocks?.[1]),
        budget.data,
        ranking.data,
      )
    : null;
  const yes = proposal.fundingResult?.yesCount ?? proposal.yesCount;
  const no = proposal.fundingResult?.noCount ?? proposal.noCount;
  const elapsed =
    start != null && end != null && end > start
      ? Math.max(0, Math.min(1, (now * 1000 - start) / (end - start)))
      : null;
  const daysLeft =
    active && end != null ? Math.ceil((end - now * 1000) / DAY_MS) : null;
  const timeLeft =
    daysLeft == null
      ? null
      : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8">
      <div className="dash-list-overview flex min-w-0 flex-col gap-2">
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 max-w-full flex-auto sm:flex-1">
            <div className="group flex min-w-0 items-center gap-2">
              <PageHeading
                className="flex min-w-0 items-baseline gap-[0.25em]"
                label={
                  proposal.objectType === "Trigger" ? "Trigger" : "Proposal"
                }
              >
                <Hint content={proposalHash}>
                  <span className="truncate">{proposalHash}</span>
                </Hint>
              </PageHeading>
              <CopyButton value={proposalHash} label="Copy proposal hash" />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-muted-foreground [overflow-wrap:anywhere]">
              <span>
                <span className="sr-only">Proposal name: </span>
                {name}
              </span>
              {central?.owner_username && (
                <span>@{central.owner_username}</span>
              )}
              {discussion && comments != null && comments > 0 && (
                <a
                  className="inline-flex items-center gap-1 rounded text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  href={discussion}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageSquare className="size-4" aria-hidden="true" />
                  {comments} {comments === 1 ? "comment" : "comments"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className={metadataBadge}>
              <span className="text-muted-foreground">Submitted</span>
              {date(proposal.creationTime)}
            </p>
            {(isDashCentral || network === "mainnet") && (
              <a
                className={`${metadataBadge} ml-auto hover:text-accent focus-visible:outline-2 focus-visible:outline-ring`}
                href={
                  isDashCentral
                    ? source.href
                    : "https://www.dashcentral.org/budget"
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src="/icons/dashcentral.png"
                  width="16"
                  height="16"
                  alt=""
                />
                {isDashCentral ? "DashCentral" : "DashCentral budget"}
                <ExternalLink aria-hidden="true" className="size-3.5" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
        </header>
        {proposal.localValidity === false && (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            Flagged invalid by this node
            {proposal.isValidReason ? `: ${proposal.isValidReason}` : "."}
          </p>
        )}
        <div className="grid flex-1 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <section
            aria-label="Funding summary"
            className="grid min-w-0 content-between gap-2"
          >
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_0.8fr] [&>div]:rounded-2xl [&>div]:border [&>div]:border-border [&>div]:bg-card [&>div]:px-3 [&>div]:py-1.5">
              <div className="min-w-0">
                <Hint content="Amount requested per payment cycle">
                  <dt className="text-sm text-muted-foreground">Amount</dt>
                </Hint>
                <dd className={`${metricValue} break-words text-brand`}>
                  {number(proposal.paymentAmount)}{" "}
                  <span className="text-xl font-medium text-muted-foreground">
                    DASH
                  </span>
                </dd>
                {network === "mainnet" &&
                  price.data?.usd != null &&
                  proposal.paymentAmount != null && (
                    <dd className={metricNote}>
                      ≈{" "}
                      {formatNumber(price.data.usd * proposal.paymentAmount, {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 2,
                      })}
                    </dd>
                  )}
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Voters</dt>
                <dd className={`${metricValue} text-brand`}>
                  {number(voters)}{" "}
                  {voters != null && (
                    <span className="text-xl font-medium text-muted-foreground">
                      {voters === 1 ? "node" : "nodes"}
                    </span>
                  )}
                </dd>
                {share && (
                  <dd className={metricNote}>
                    <DaoHint
                      label={`${share} of registered masternodes`}
                      description={`${number(registeredVoters)} of ${number(total)} currently registered masternodes voted on funding.`}
                    >
                      {share}
                    </DaoHint>
                  </dd>
                )}
              </div>
              <div>
                <Hint content="Projected funding for the next superblock.">
                  <dt className="text-sm text-muted-foreground">Funding</dt>
                </Hint>
                <dd
                  className={`${metricValue} ${upcoming ? "text-brand" : projected ? "text-success" : "text-foreground"}`}
                >
                  {upcoming ? (
                    <DaoHint
                      description={`Payment period starts ${date(start)}.`}
                    >
                      Upcoming
                    </DaoHint>
                  ) : projected == null ? (
                    "—"
                  ) : projected ? (
                    "Yes"
                  ) : (
                    "No"
                  )}
                </dd>
                {net != null && (
                  <dd className={metricNote}>
                    <DaoHint
                      description={`${number(yes)} Yes − ${number(no)} No = ${number(net)} net yes.${active && threshold != null ? ` Current threshold: ${number(threshold)}.` : ""}`}
                    >
                      {number(net)} net yes
                    </DaoHint>
                  </dd>
                )}
              </div>
            </dl>
            <section
              aria-label="Proposal timeline"
              className="dash-heading-scrim w-full min-w-0 space-y-3 rounded-2xl p-4 sm:p-6"
            >
              <div className="flex items-start justify-between gap-2 text-sm">
                <div>
                  <h2 className="font-medium">Proposal Timeline</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Start: <strong>{date(start)}</strong>
                  </p>
                </div>
                <div className="text-right">
                  {elapsed != null && end != null && (
                    <p className="font-semibold text-accent">
                      {timeLeft && deadline ? (
                        <DaoHint
                          description={`Time left in the payment period. Voting cutoff: ${formatDateTime(deadline)} (est.).`}
                        >
                          <span className="underline decoration-dotted underline-offset-4">
                            {timeLeft}
                          </span>
                        </DaoHint>
                      ) : (
                        (timeLeft ?? (elapsed === 1 ? "Ended" : "Upcoming"))
                      )}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    End: <strong>{date(end)}</strong>
                  </p>
                </div>
              </div>
              {(elapsed != null || !!proposal.payouts?.length) && (
                <ProposalPayoutTimeline
                  payouts={proposal.payouts ?? []}
                  start={start}
                  end={end}
                  now={now * 1000}
                />
              )}
            </section>
          </section>
          <ProposalVoteHistory
            key={hash}
            network={network}
            hash={hash}
            createdAt={proposal.creationTime}
          />
        </div>
        <dl
          aria-label="Proposal metadata"
          className="grid min-w-0 gap-2 sm:grid-flow-col sm:auto-cols-fr [&_a]:text-accent [&_a:hover]:underline"
        >
          <Fact label="Collateral TxID">
            {proposal.collateralHash ? (
              <IdentifierLink
                kind="transaction"
                value={proposal.collateralHash}
              />
            ) : (
              "—"
            )}
          </Fact>
          {proposal.paymentAddress && (
            <Fact label="Payment Address">
              <IdentifierLink kind="address" value={proposal.paymentAddress} />
            </Fact>
          )}
        </dl>
      </div>
      {central?.description_base64_html && (
        <ProposalDescription
          key={proposalHash}
          title={central.title}
          encoded={central.description_base64_html}
        />
      )}
      <div className="min-w-0">
        <ProposalMasternodeVotes key={hash} votes={proposal.votes} />
      </div>
    </main>
  );
}
