import { Link } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Hint } from "@/components/ui/tooltip";
import type {
  ApiAssetLockTxPayload,
  ApiAssetUnlockTxPayload,
  ApiCbTxPayload,
  ApiExtraPayload,
  ApiMnHfTxPayload,
  ApiProRegTxPayload,
  ApiProUpRegTxPayload,
  ApiProUpRevTxPayload,
  ApiProUpServTxPayload,
  ApiQcTxPayload,
} from "@/lib/api/types";
import { formatNumber, txTypeNum } from "@/lib/format";
import { payoutAddress } from "@/lib/payout-address";
import { appStore } from "@/lib/store";
import { CopyButton } from "@/themes/dash/components/copy-button";
import { InfoPopover } from "@/themes/dash/components/info-popover";
import { TransactionAmount } from "@/themes/dash/components/transaction-amount";
import { metricDuffs } from "@/themes/dash/lib/home-metrics";
import { transactionAmount } from "@/themes/dash/lib/transaction-detail";

const REVOCATION_REASONS: Record<number, string> = {
  0: "Not specified",
  1: "Termination of service",
  2: "Compromised keys",
  3: "Change of keys",
};

function countBitsSet(hex: string | null | undefined): number {
  if (!hex) return 0;
  let count = 0;
  const lookup = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  for (let i = 0; i < hex.length; i++) {
    const v = Number.parseInt(hex[i], 16);
    if (Number.isFinite(v)) count += lookup[v] ?? 0;
  }
  return count;
}

interface ExtraPayloadCardProps {
  blockHeight?: number;
  txType: string | number | null | undefined;
  payload: ApiExtraPayload | null | undefined;
}

const payloadTitles: Record<number, string> = {
  1: "Masternode registration",
  2: "Service update",
  3: "Registrar update",
  4: "Operator revocation",
  5: "Coinbase payload",
  6: "Quorum commitment",
  7: "Hard fork signal",
  8: "DASH locked for Platform",
  9: "Unlock request",
  10: "Masternode dissolution",
  11: "Collateral share update",
  12: "Shared registrar update",
};

function PayloadCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 gap-2 rounded-3xl p-4 sm:p-6">
      <h2 className="text-xl font-extrabold">{title}</h2>
      {children}
    </Card>
  );
}

export function ExtraPayloadCard({
  txType,
  payload,
  blockHeight,
}: ExtraPayloadCardProps) {
  if (!payload) return null;
  const typeNum = txTypeNum(txType);
  if (typeNum === 5 && "merkleRootMNList" in payload)
    return <CoinbasePayload p={payload} blockHeight={blockHeight} />;
  if (typeNum === 8 && "outputs" in payload)
    return <AssetLockTxBody p={payload} />;
  if (typeNum === 9 && "requestedHeight" in payload)
    return <AssetUnlockTxBody p={payload} />;
  return (
    <PayloadCard title={payloadTitles[typeNum] ?? "Transaction payload"}>
      <div className="divide-y divide-border">
        {renderPayloadBody(typeNum, payload, blockHeight)}
      </div>
    </PayloadCard>
  );
}

function renderPayloadBody(
  txType: number,
  payload: ApiExtraPayload,
  blockHeight?: number,
) {
  if ("raw" in payload)
    return (
      <PayloadRow label="Raw payload">
        <HexValue value={payload.raw} />
      </PayloadRow>
    );
  switch (txType) {
    case 1:
      return <ProRegTxBody p={payload as ApiProRegTxPayload} />;
    case 2:
      return <ProUpServTxBody p={payload as ApiProUpServTxPayload} />;
    case 3:
      return <ProUpRegTxBody p={payload as ApiProUpRegTxPayload} />;
    case 4:
      return <ProUpRevTxBody p={payload as ApiProUpRevTxPayload} />;
    case 6:
      return (
        <QcTxBody p={payload as ApiQcTxPayload} blockHeight={blockHeight} />
      );
    case 7:
      return <MnHfTxBody p={payload as ApiMnHfTxPayload} />;
    case 11:
      if ("shareIndex" in payload)
        return (
          <>
            <PayloadRow label="ProTxHash">
              <TxHashLink hash={payload.proTxHash} />
            </PayloadRow>
            <PayloadRow label="Share index">
              <Bold>{payload.shareIndex}</Bold>
            </PayloadRow>
            <PayloadRow label="Reward script">
              <HexValue value={payload.scriptReward} />
            </PayloadRow>
          </>
        );
      return <Muted />;
    case 12:
      if ("pubKeyOperator" in payload && "sigs" in payload)
        return (
          <>
            <PayloadRow label="ProTxHash">
              <TxHashLink hash={payload.proTxHash} />
            </PayloadRow>
            <PayloadRow label="Operator public key">
              <HexValue value={payload.pubKeyOperator} />
            </PayloadRow>
            <PayloadRow label="Voting key ID">
              <HexValue value={payload.keyIdVoting} />
            </PayloadRow>
            <PayloadRow label="Signatures">
              <Bold>{payload.sigs.length}</Bold>
            </PayloadRow>
          </>
        );
      return <Muted />;
    case 10:
      if ("actorIndex" in payload && Array.isArray(payload.sigs)) {
        return (
          <>
            <PayloadRow label="ProTxHash">
              <TxHashLink hash={payload.proTxHash} />
            </PayloadRow>
            <PayloadRow label="Actor index">
              <Bold>{payload.actorIndex}</Bold>
            </PayloadRow>
            <PayloadRow label="Payload version">
              <Bold>{payload.version}</Bold>
            </PayloadRow>
            <PayloadRow label="Signatures" align="start">
              {payload.sigs.length ? (
                <ul className="grid min-w-0 flex-1 gap-1">
                  {payload.sigs.map((signature) => (
                    <li key={signature} className="min-w-0">
                      <HexValue value={signature} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Muted />
              )}
            </PayloadRow>
          </>
        );
      }
      return <Muted />;
    default:
      return (
        <span className="text-xs text-muted-foreground">
          Unrecognized payload.
        </span>
      );
  }
}

function PayloadRow({
  label,
  children,
  align = "center",
}: {
  label: string;
  children: ReactNode;
  align?: "center" | "start";
}) {
  return (
    <div
      className={`flex gap-4 py-2 text-sm ${
        align === "start" ? "items-baseline" : "items-center"
      }`}
    >
      <span className="max-w-[45%] shrink-0 text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 items-center justify-end text-right font-medium tabular-nums">
        {children}
      </div>
    </div>
  );
}

function NestedGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="my-2 rounded-2xl bg-secondary/60 px-4 py-3">
      <div className="mb-1 text-xs text-muted-foreground">{title}</div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function Bold({ children }: { children: ReactNode }) {
  return <span className="font-bold">{children}</span>;
}

function Muted() {
  return <span className="text-muted-foreground">—</span>;
}

function HexValue({ value }: { value: string | null | undefined }) {
  if (!value) return <Muted />;
  return (
    <div className="group flex min-w-0 items-center justify-end gap-1.5">
      <Hint content={value}>
        <span className="font-mono truncate">{value}</span>
      </Hint>
      <CopyButton value={value} />
    </div>
  );
}

function HeightPill({ height }: { height: number | null | undefined }) {
  if (height == null) return <Muted />;
  return (
    <span className="group inline-flex items-center gap-1.5">
      <Link
        to="/blocks/$hashOrHeight"
        params={{ hashOrHeight: String(height) }}
        className="font-mono text-accent hover:underline"
      >
        #{formatNumber(height)}
      </Link>
      <CopyButton value={String(height)} label="Copy block height" />
    </span>
  );
}

function TxHashLink({ hash }: { hash: string | null | undefined }) {
  if (!hash) return <Muted />;
  return (
    <div className="group flex min-w-0 items-center gap-1.5">
      <Hint content={hash}>
        <Link
          to="/transactions/$hash"
          params={{ hash }}
          className="font-mono min-w-0 truncate text-accent hover:underline"
        >
          {hash}
        </Link>
      </Hint>
      <CopyButton value={hash} label="Copy transaction hash" />
    </div>
  );
}

function PayoutRow({
  script,
  operator = false,
}: {
  script: string;
  operator?: boolean;
}) {
  const network = useStore(appStore, (state) => state.network);
  if (!script?.trim()) return null;
  const address = payoutAddress(script, network);
  const label = operator ? "Operator payout" : "Payout";
  return (
    <PayloadRow label={address ? `${label} address` : `${label} script`}>
      {address ? (
        <div className="group flex min-w-0 items-center gap-1.5">
          <Hint
            content={
              <>
                {address}
                <br />
                {script}
              </>
            }
          >
            <Link
              to="/address/$address"
              params={{ address }}
              className="min-w-0 truncate font-mono text-accent hover:underline"
            >
              {address}
            </Link>
          </Hint>
          <CopyButton value={address} label="Copy payout address" />
        </div>
      ) : (
        <HexValue value={script} />
      )}
    </PayloadRow>
  );
}

function ServiceValue({
  service,
}: {
  service: ApiProRegTxPayload | ApiProUpServTxPayload;
}) {
  const entries = service.netInfo?.entries.core_p2p ?? [
    { address: service.ipAddress, port: service.port },
  ];
  const endpoints = entries.flatMap(({ address, port }) =>
    address && port
      ? [`${address.includes(":") ? `[${address}]` : address}:${port}`]
      : [],
  );
  return endpoints.length ? (
    <Hint content={endpoints.join(", ")}>
      <span className="truncate font-mono">{endpoints.join(", ")}</span>
    </Hint>
  ) : (
    <Muted />
  );
}

function PercentValue({ basisPoints }: { basisPoints: number }) {
  const pct = basisPoints / 100;
  const text = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
  return <Bold>{text}</Bold>;
}

function ProRegTxBody({ p }: { p: ApiProRegTxPayload }) {
  const internalCollateral = /^0{64}$/.test(p.collateralOutpoint?.txId ?? "");
  return (
    <>
      {p.shares?.length ? (
        <NestedGroup title="Shared masternode · collateral shares">
          <ol className="divide-y divide-border">
            {p.shares.map((share, index) => (
              <li
                key={`${index}-${share.keyIdOwner}`}
                className="grid min-w-0 gap-1 py-2 text-sm"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span>Share #{index}</span>
                  <TransactionAmount value={transactionAmount(share.amount)} />
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                  <span className="shrink-0 text-muted-foreground">
                    Owner key ID
                  </span>
                  <HexValue value={share.keyIdOwner} />
                </div>
              </li>
            ))}
          </ol>
        </NestedGroup>
      ) : null}
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      <PayloadRow label="Type">{p.type}</PayloadRow>
      {internalCollateral ? (
        <PayloadRow label="Collateral output">
          <Link
            from="/transactions/$hash"
            hash={`output-${p.collateralOutpoint.vOut}`}
            className="text-accent hover:underline"
          >
            Output #{p.collateralOutpoint.vOut}
          </Link>
        </PayloadRow>
      ) : (
        <>
          <PayloadRow label="Collateral Hash">
            <TxHashLink hash={p.collateralOutpoint?.txId} />
          </PayloadRow>
          <PayloadRow label="Collateral Index">
            <Bold>{p.collateralOutpoint?.vOut ?? "—"}</Bold>
          </PayloadRow>
        </>
      )}
      <PayloadRow label="Service">
        <ServiceValue service={p} />
      </PayloadRow>
      <PayloadRow label="Owner key ID">
        <HexValue value={/^0{40}$/.test(p.keyIdOwner) ? null : p.keyIdOwner} />
      </PayloadRow>
      <PayloadRow label="Voting key ID">
        <HexValue value={p.keyIdVoting} />
      </PayloadRow>
      <PayloadRow label="Operator public key">
        <HexValue value={p.pubKeyOperator} />
      </PayloadRow>
      <PayoutRow script={p.scriptPayout} />
      <PayloadRow label="Operator reward">
        <PercentValue basisPoints={p.operatorReward} />
      </PayloadRow>
    </>
  );
}

function ProUpServTxBody({ p }: { p: ApiProUpServTxPayload }) {
  return (
    <>
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      <PayloadRow label="Type">{p.type}</PayloadRow>
      <PayloadRow label="ProTxHash">
        <TxHashLink hash={p.proTxHash} />
      </PayloadRow>
      <PayloadRow label="Service">
        <ServiceValue service={p} />
      </PayloadRow>
      <PayoutRow script={p.scriptOperatorPayout} operator />
    </>
  );
}

function ProUpRegTxBody({ p }: { p: ApiProUpRegTxPayload }) {
  return (
    <>
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      <PayloadRow label="ProTxHash">
        <TxHashLink hash={p.proTxHash} />
      </PayloadRow>
      <PayloadRow label="Voting key ID">
        <HexValue value={p.keyIdVoting} />
      </PayloadRow>
      <PayloadRow label="Operator public key">
        <HexValue value={p.pubKeyOperator} />
      </PayloadRow>
      <PayoutRow script={p.scriptPayout} />
    </>
  );
}

function ProUpRevTxBody({ p }: { p: ApiProUpRevTxPayload }) {
  const reasonLabel = REVOCATION_REASONS[p.reason] ?? `Reason ${p.reason}`;
  return (
    <>
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      <PayloadRow label="ProTxHash">
        <TxHashLink hash={p.proTxHash} />
      </PayloadRow>
      <PayloadRow label="Reason">
        <span>
          <Bold>{p.reason}</Bold>{" "}
          <span className="text-muted-foreground">· {reasonLabel}</span>
        </span>
      </PayloadRow>
    </>
  );
}

function CoinbasePayload({
  p,
  blockHeight,
}: {
  p: ApiCbTxPayload;
  blockHeight?: number;
}) {
  const diff = transactionAmount(p.bestCLHeightDiff);
  const hasSignature = Boolean(
    p.bestCLSignature && !/^0+$/.test(p.bestCLSignature),
  );
  const signedHeight =
    hasSignature &&
    diff != null &&
    Number.isSafeInteger(p.height) &&
    p.height > diff
      ? p.height - diff - 1
      : null;
  return (
    <PayloadCard title="Extra payload">
      <PayloadRow label="Version">Coinbase v{p.version}</PayloadRow>
      {p.creditPoolBalance != null && (
        <dl className="flex items-baseline justify-between gap-3 text-sm">
          <dt className="text-muted-foreground">
            <InfoPopover
              label="Platform credit pool"
              trigger="Platform credit pool"
            >
              Total DASH in the Platform credit pool at this block, not a
              payment from this transaction.
            </InfoPopover>
          </dt>
          <Hint content={`${metricDuffs(p.creditPoolBalance)} DASH`}>
            <dd className="whitespace-nowrap text-right font-medium tabular-nums">
              {metricDuffs(p.creditPoolBalance, 2)}{" "}
              <span className="text-xs text-muted-foreground">DASH</span>
            </dd>
          </Hint>
        </dl>
      )}
      <div className="@container">
        <div
          className={
            hasSignature
              ? "grid items-start gap-5 @lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
              : undefined
          }
        >
          <div className="min-w-0 space-y-4">
            <dl aria-label="Merkle roots" className="grid min-w-0 gap-3">
              {[
                ["Masternode list root", p.merkleRootMNList],
                ["Quorum root", p.merkleRootQuorums],
                ["Asset unlock root", p.merkleRootAssetUnlocks],
              ].map(
                ([label, value]) =>
                  value != null && (
                    <div key={label} className="grid min-w-0 gap-1">
                      <dt className="text-sm font-semibold">{label}</dt>
                      <dd className="flex min-w-0 text-xs">
                        <HexValue value={value} />
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          </div>
          {hasSignature && p.bestCLSignature && (
            <section className="grid min-w-0 gap-1">
              <h3 className="text-sm font-semibold">
                ChainLock
                {signedHeight != null && (
                  <>
                    {" "}
                    for{" "}
                    <Link
                      to="/blocks/$hashOrHeight"
                      params={{ hashOrHeight: String(signedHeight) }}
                      className="text-accent hover:underline"
                    >
                      #{formatNumber(signedHeight)}
                    </Link>
                  </>
                )}
              </h3>
              <div className="flex min-w-0 text-xs">
                <HexValue value={p.bestCLSignature} />
              </div>
            </section>
          )}
        </div>
      </div>
      {(p.height !== blockHeight || (signedHeight == null && diff != null)) && (
        <div className="flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
          {p.height !== blockHeight && (
            <span>
              Payload height <HeightPill height={p.height} />
            </span>
          )}
          {signedHeight == null && diff != null && (
            <span>ChainLock height difference: {formatNumber(diff)}</span>
          )}
        </div>
      )}
    </PayloadCard>
  );
}

function QcTxBody({
  p,
  blockHeight,
}: {
  p: ApiQcTxPayload;
  blockHeight?: number;
}) {
  const c = p.commitment;
  return (
    <>
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      {p.height !== blockHeight && (
        <PayloadRow label="Payload height">
          <HeightPill height={p.height} />
        </PayloadRow>
      )}
      <PayloadRow label="Commitment version">{c.version}</PayloadRow>
      <PayloadRow label="LLMQ type">{c.llmqType}</PayloadRow>
      <PayloadRow label="Quorum hash">
        <HexValue value={c.quorumHash} />
      </PayloadRow>
      {c.quorumIndex != null ? (
        <PayloadRow label="Quorum index">{c.quorumIndex}</PayloadRow>
      ) : null}
      <PayloadRow label="Signers">{countBitsSet(c.signers)}</PayloadRow>
      <PayloadRow label="Valid members">
        {countBitsSet(c.validMembers)}
      </PayloadRow>
      <PayloadRow label="Quorum public key">
        <HexValue value={c.quorumPublicKey} />
      </PayloadRow>
      <PayloadRow label="Verification vector hash">
        <HexValue value={c.quorumVvecHash} />
      </PayloadRow>
      <PayloadRow label="Quorum signature">
        <HexValue value={c.quorumSig} />
      </PayloadRow>
      <PayloadRow label="Member signature">
        <HexValue value={c.sig} />
      </PayloadRow>
    </>
  );
}

function MnHfTxBody({ p }: { p: ApiMnHfTxPayload }) {
  return (
    <>
      <PayloadRow label="Payload version">{p.version}</PayloadRow>
      <section className="mt-2 min-w-0">
        <h3 className="text-sm font-semibold">Signal</h3>
        <div className="divide-y divide-border">
          <PayloadRow label="Version Bit">
            <Bold>{p.commitment.versionBit}</Bold>
          </PayloadRow>
          <PayloadRow label="Quorum Hash">
            <HexValue value={p.commitment.quorumHash} />
          </PayloadRow>
          <PayloadRow label="Signature" align="start">
            <HexValue value={p.commitment.sig} />
          </PayloadRow>
        </div>
      </section>
    </>
  );
}

function AssetLockTxBody({ p }: { p: ApiAssetLockTxPayload }) {
  return (
    <PayloadCard title={payloadTitles[8]}>
      {p.outputs?.length ? (
        <ol className="divide-y divide-border">
          {p.outputs.map((output, index) => {
            const keyHash =
              /^OP_DUP OP_HASH160 (?:OP_PUSHBYTES_20 )?([a-f0-9]{40}) OP_EQUALVERIFY OP_CHECKSIG$/i.exec(
                output.script,
              )?.[1];
            return (
              <li
                key={`${index}-${output.script}`}
                className="grid min-w-0 gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-baseline justify-between gap-2">
                  <h3 className="text-xs text-muted-foreground">
                    {p.outputs.length === 1
                      ? "Locked amount"
                      : `Credit output #${index}`}
                  </h3>
                  <p className="text-lg font-bold">
                    <TransactionAmount
                      value={transactionAmount(output.satoshis)}
                    />
                  </p>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                  <p className="shrink-0 text-muted-foreground">
                    {keyHash ? "Public key hash" : "Locking script"}
                  </p>
                  <HexValue value={keyHash ?? output.script} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          No credit outputs available.
        </p>
      )}
    </PayloadCard>
  );
}

function AssetUnlockTxBody({ p }: { p: ApiAssetUnlockTxPayload }) {
  return (
    <PayloadCard title={payloadTitles[9]}>
      <div className="min-w-0">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2 text-sm [&_dd]:text-right">
          <dt className="text-muted-foreground">Unlock index</dt>
          <dd className="tabular-nums">{p.index}</dd>
          <dt className="text-muted-foreground">Requested height</dt>
          <dd>
            <Link
              to="/blocks/$hashOrHeight"
              params={{ hashOrHeight: String(p.requestedHeight) }}
              className="text-accent hover:underline"
            >
              #{formatNumber(p.requestedHeight)}
            </Link>
          </dd>
          <dt className="text-muted-foreground">Unlock fee</dt>
          <dd>
            <TransactionAmount value={transactionAmount(p.fee)} />
          </dd>
        </dl>
      </div>
      <section className="min-w-0 space-y-2">
        <h3 className="text-sm font-semibold">Quorum</h3>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Hash</dt>
          <dd className="min-w-0 text-xs">
            <HexValue value={p.quorumHash} />
          </dd>
          <dt className="text-muted-foreground">Signature</dt>
          <dd className="min-w-0 text-xs">
            <HexValue value={p.quorumSig} />
          </dd>
        </dl>
      </section>
    </PayloadCard>
  );
}
