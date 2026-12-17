import { useClockValue } from "@/components/render-clock";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatNumber } from "@/lib/format";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
  timeZone: "UTC",
  timeZoneName: "short",
});

export function BlockAge({
  timestamp,
  mempoolFirstSeen = false,
}: {
  timestamp: string;
  mempoolFirstSeen?: boolean;
}) {
  const instant = Date.parse(timestamp);
  const seconds = useClockValue((value) => {
    const elapsed = Math.max(0, (value - instant) / 1000);
    return elapsed < 60 ? Math.floor(elapsed) : Math.floor(elapsed / 60) * 60;
  });
  if (!Number.isFinite(seconds)) return "—";
  const age =
    seconds < 60
      ? `${seconds}s`
      : seconds < 3600
        ? `${Math.floor(seconds / 60)}m`
        : seconds < 86400
          ? `${Math.floor(seconds / 3600)}h`
          : `${formatNumber(Math.floor(seconds / 86400))}d`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="min-w-[72px] rounded-sm text-right tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
        >
          {mempoolFirstSeen && (
            <span className="sr-only">First seen in this preview </span>
          )}
          <time dateTime={timestamp}>{age} ago</time>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {mempoolFirstSeen && (
          <span className="block font-medium">First seen in this preview</span>
        )}
        <time dateTime={timestamp}>
          <span className="block">{dateFormat.format(instant)}</span>
          <span className="block whitespace-nowrap tabular-nums">
            {timeFormat.format(instant)}
          </span>
        </time>
      </TooltipContent>
    </Tooltip>
  );
}
