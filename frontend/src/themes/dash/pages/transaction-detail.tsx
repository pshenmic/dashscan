import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import type { ReactNode } from "react";
import { RelativeTime } from "@/components/relative-time";
import { Hint } from "@/components/ui/tooltip";
import {
  TransactionNotFoundError,
  transactionQueryOptions,
} from "@/lib/api/transactions";
import { formatDateTime } from "@/lib/format";
import { appStore } from "@/lib/store";
import { txTypeNum } from "@/lib/transaction-types";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/themes/dash/components/copy-button";
import { ExtraPayloadCard } from "@/themes/dash/components/extra-payload";
import { InfoPopover } from "@/themes/dash/components/info-popover";
import { PageHeading } from "@/themes/dash/components/page-heading";
import { PageStatus } from "@/themes/dash/components/page-status";
import { TransactionAmount } from "@/themes/dash/components/transaction-amount";
import { TransactionDetailSkeleton } from "@/themes/dash/components/transaction-detail-skeleton";
import { TransactionInputsOutputs } from "@/themes/dash/components/transaction-inputs-outputs";
import { TransactionIoBadge } from "@/themes/dash/components/transaction-io-badge";
import { TransactionTypeBadge } from "@/themes/dash/components/transaction-type-badge";
import { metricNumber } from "@/themes/dash/lib/home-metrics";
import {
  hasInstantLock,
  isPendingTransaction,
  transactionTotals,
} from "@/themes/dash/lib/transaction-detail";

function DetailRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function BlockLink({ height }: { height: number }) {
  return (
    <Link
      to="/blocks/$hashOrHeight"
      params={{ hashOrHeight: String(height) }}
      className="text-accent hover:underline"
    >
      #{metricNumber(height, 0)}
    </Link>
  );
}

export default function TransactionDetailPage({
  hash,
  viewedAddress,
}: {
  hash: string;
  viewedAddress?: string;
}) {
  const network = useStore(appStore, (state) => state.network);
  const validHash = /^[a-fA-F0-9]{64}$/.test(hash);
  const query = useQuery({
    ...transactionQueryOptions({ network, hash }),
    enabled: validHash,
    refetchInterval: 30_000,
    retry: (count, error) =>
      !(error instanceof TransactionNotFoundError) && count < 1,
  });
  if (!validHash) return <PageStatus message="Invalid transaction hash." />;
  if (query.isPending) return <TransactionDetailSkeleton />;
  const transaction = query.data;
  if (!transaction && query.error instanceof TransactionNotFoundError)
    return <PageStatus message="Transaction not found on this network." />;
  if (!transaction)
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-16 text-center">
        <p role="alert">Could not load this transaction.</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-3 text-accent underline"
        >
          Retry
        </button>
      </main>
    );
  const totals = transactionTotals(transaction);
  const normalLayout =
    txTypeNum(transaction.type) === 0 && !transaction.extraPayload;
  const { blockHeight } = transaction;
  const hasBlock =
    blockHeight != null &&
    Number.isSafeInteger(blockHeight) &&
    blockHeight >= 0 &&
    Boolean(transaction.blockHash);
  const instantLocked = hasInstantLock(transaction);
  const payload = (
    <ExtraPayloadCard
      txType={transaction.type}
      payload={transaction.extraPayload}
      blockHeight={hasBlock ? blockHeight : undefined}
    />
  );
  const timestamp =
    transaction.timestamp && Number.isFinite(Date.parse(transaction.timestamp))
      ? transaction.timestamp
      : null;
  const pending = isPendingTransaction(transaction);
  const confirmations = pending ? 0 : transaction.confirmations;
  const hasConfirmations =
    confirmations != null &&
    Number.isSafeInteger(confirmations) &&
    confirmations >= 0;
  const size =
    transaction.size == null
      ? "—"
      : `${metricNumber(transaction.size, 0)} bytes`;
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-12 pt-8 sm:px-8 sm:pt-16">
      <header className="min-w-0 space-y-2">
        <div className="group flex min-w-0 items-center gap-2">
          <PageHeading
            className="flex min-w-0 items-baseline gap-[0.25em]"
            label="Transaction"
          >
            <Hint content={transaction.hash}>
              <span className="truncate">{transaction.hash}</span>
            </Hint>
          </PageHeading>
          <CopyButton value={transaction.hash} label="Copy TxID" />
        </div>
        {hasBlock && timestamp && (
          <InfoPopover
            triggerClassName="inline-flex min-h-10 items-center rounded-xl border border-border bg-card px-3 text-sm text-accent tabular-nums hover:text-primary pointer-coarse:min-h-11"
            label={`Block timestamp: ${formatDateTime(timestamp)}`}
            trigger={
              <time dateTime={timestamp}>
                <RelativeTime timestamp={timestamp} />
              </time>
            }
          >
            <span className="block text-center tabular-nums">
              {new Date(timestamp).toLocaleDateString("en-GB", {
                timeZone: "UTC",
              })}
            </span>
            <span className="block text-center tabular-nums">
              {formatDateTime(timestamp, {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hourCycle: "h23",
                timeZoneName: "short",
              })}
            </span>
          </InfoPopover>
        )}
      </header>
      {query.isError && (
        <output className="block text-sm text-muted-foreground">
          Transaction updates are unavailable. Showing the last loaded data.
        </output>
      )}
      <div
        className={
          totals.monetary
            ? "grid items-start gap-4 xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]"
            : transaction.extraPayload
              ? "grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
              : "max-w-lg"
        }
      >
        <div
          className={cn(
            "grid min-w-0 gap-4",
            normalLayout && "xl:top-22 xl:[@media(min-height:40rem)]:sticky",
          )}
        >
          <section className="min-w-0 rounded-3xl bg-card p-4 sm:p-6">
            <h2 className="text-xl font-extrabold">Transaction details</h2>
            <dl className="mt-2 divide-y divide-border text-sm">
              <DetailRow label="Type">
                <TransactionTypeBadge type={transaction.type} />
              </DetailRow>
              {transaction.coinjoin && (
                <DetailRow label="Classification">CoinJoin</DetailRow>
              )}
              <DetailRow label="Block">
                {hasBlock ? (
                  <BlockLink height={blockHeight} />
                ) : pending ? (
                  "Pending"
                ) : (
                  "—"
                )}
              </DetailRow>
              <DetailRow label="Confirmations">
                {hasConfirmations ? metricNumber(confirmations, 0) : "—"}
              </DetailRow>
              {hasBlock && (
                <DetailRow label="ChainLock">
                  {transaction.chainLocked === true
                    ? "Locked"
                    : transaction.chainLocked === false
                      ? "Not locked"
                      : "—"}
                </DetailRow>
              )}
              {totals.monetary &&
                !totals.coinbase &&
                (instantLocked || transaction.instantLock === false) && (
                  <DetailRow label="InstantSend">
                    {instantLocked ? "Locked" : "Not locked"}
                  </DetailRow>
                )}
              {totals.monetary &&
                !totals.coinbase &&
                transaction.vIn?.length > 0 && (
                  <DetailRow label={<TransactionIoBadge type="Input" />}>
                    <TransactionAmount value={totals.input} />
                  </DetailRow>
                )}
              {totals.monetary && (
                <DetailRow label={<TransactionIoBadge type="Output" />}>
                  <TransactionAmount value={totals.output} />
                </DetailRow>
              )}
              {totals.feeApplicable && (
                <DetailRow label="Fee">
                  <TransactionAmount value={totals.fee} />
                </DetailRow>
              )}
              <DetailRow label="Size">{size}</DetailRow>
            </dl>
          </section>
          {totals.monetary && payload}
        </div>
        {totals.monetary ? (
          <TransactionInputsOutputs
            key={transaction.hash}
            transaction={transaction}
            coinbase={totals.coinbase}
            viewedAddress={viewedAddress}
          />
        ) : (
          payload
        )}
      </div>
    </main>
  );
}
