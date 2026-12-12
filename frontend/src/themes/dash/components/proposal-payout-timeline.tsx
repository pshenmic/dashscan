import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ApiProposalDetail } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";

type Payment = NonNullable<ApiProposalDetail["payouts"]>[number];

export function ProposalPayoutTimeline({
  payouts,
  start,
  end,
  now,
}: {
  payouts: Payment[];
  start: number | null;
  end: number | null;
  now: number;
}) {
  const events: { time: number; label: string; payment?: Payment }[] =
    payouts.map((payment, index) => ({
      time: Date.parse(payment.timestamp),
      label: `Payment ${index + 1}`,
      payment,
    }));
  if (start != null) events.push({ time: start, label: "Start" });
  if (end != null) events.push({ time: end, label: "End" });
  if (start != null && end != null && start < now && now < end)
    events.push({ time: now, label: "Today" });
  events.sort((first, second) => first.time - second.time);
  const duration = events.length
    ? Math.max(1, events[events.length - 1].time - events[0].time)
    : 1;
  return (
    <ol
      aria-label="Proposal milestones and superblock payouts"
      className="flex items-start overflow-x-auto px-1 py-1"
    >
      {events.map(({ time, label, payment }, index) => {
        const day = formatDateTime(time, {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        return (
          <li
            key={payment?.txid ?? label}
            className="relative flex min-w-max items-start"
            style={{
              flexGrow: index ? (time - events[index - 1].time) / duration : 0,
            }}
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`mt-[34px] min-w-1 flex-1 border-t-2 ${time <= now ? "border-brand" : "border-dashed border-brand/30"}`}
              />
            )}
            {payment ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to="/transactions/$hash"
                    params={{ hash: payment.txid }}
                    aria-label={`${label}, ${day}, superblock #${payment.height}, ${payment.amount} DASH. View payout transaction`}
                    className="relative flex flex-col items-center rounded px-1 text-xs tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-full bg-success/10 px-2 font-medium text-success">
                      <Check
                        aria-hidden="true"
                        className="size-3.5 rounded-full bg-success p-0.5 text-success-foreground"
                      />
                      {label}
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-[34px] h-0.5 bg-brand"
                    />
                    <span
                      aria-hidden="true"
                      className="relative mt-[9px] size-2 rounded-full bg-brand ring-4 ring-brand/10"
                    />
                    <time
                      className="mt-1 whitespace-nowrap text-muted-foreground"
                      dateTime={payment.timestamp}
                    >
                      {day}
                    </time>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>
                  Superblock #{formatNumber(payment.height)} ·{" "}
                  {formatDateTime(time, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                    timeZone: "UTC",
                    timeZoneName: "short",
                  })}{" "}
                  · {formatNumber(payment.amount, { maximumFractionDigits: 8 })}{" "}
                  DASH
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className="relative mt-[31px] size-2 rounded-full border-2 border-brand bg-card">
                <span className="sr-only">
                  {label}: {day}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
