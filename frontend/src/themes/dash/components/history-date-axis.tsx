import { useChartWidth, XAxis } from "recharts";
import { formatDateTime } from "@/lib/format";
import { DAY_MS } from "@/lib/time";
import { LIST_HISTORY_DAYS } from "@/themes/dash/lib/home-history";

export function HistoryDateAxis({
  end,
  hide = false,
}: {
  end: number;
  hide?: boolean;
}) {
  const width = useChartWidth() ?? 0;
  const step = width >= 480 ? 2 : 4;
  const ticks = Array.from(
    { length: Math.ceil(LIST_HISTORY_DAYS / step) },
    (_, index) => end - (1 + index * step) * DAY_MS,
  ).reverse();
  return (
    <XAxis
      dataKey="time"
      scale="band"
      hide={hide}
      ticks={ticks}
      interval={0}
      tickFormatter={(time) =>
        formatDateTime(time, { month: "short", day: "numeric" })
      }
      tickLine={false}
      axisLine={false}
      height={20}
    />
  );
}
