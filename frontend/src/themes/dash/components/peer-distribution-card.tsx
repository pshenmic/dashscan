import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Tooltip as ChartTooltip, Pie, PieChart } from "recharts";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { metricNumber } from "@/themes/dash/lib/home-metrics";
import type {
  PeerFacet,
  PeerSelection,
  PeerSlice,
} from "@/themes/dash/lib/network-metrics";

const colors = [
  "var(--chart-1)",
  "var(--chart-5)",
  "var(--chart-4)",
  "var(--action-subtle)",
];
const countryLabels: Record<string, string> = {
  US: "USA",
  GB: "UK",
  AE: "UAE",
};
const hintClassName =
  "max-w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover px-3 py-2 text-left text-xs text-popover-foreground shadow-md [overflow-wrap:anywhere]";

function DistributionDetail({
  label,
  count,
  percent,
}: Pick<PeerSlice, "label" | "count" | "percent">) {
  return (
    <>
      <p className="font-medium">{label}</p>
      <p className="mt-1 text-muted-foreground">
        {metricNumber(count, 0)} {count === 1 ? "peer" : "peers"} ·{" "}
        {percent < 0.1 ? "<0.1" : metricNumber(percent, 1)}%
      </p>
    </>
  );
}

export function PeerDistributionCard({
  title,
  facet,
  slices,
  status,
  loading = false,
  selectedIds,
  selection,
  onSelect,
}: {
  title: string;
  facet: PeerFacet;
  slices: PeerSlice[];
  status: string | null;
  loading?: boolean;
  selectedIds: Set<string> | null;
  selection: PeerSelection | null;
  onSelect: (selection: PeerSelection) => void;
}) {
  const [hovered, setHovered] = useState<string | null>();
  const [otherOpen, setOtherOpen] = useState(false);
  const otherLabel = {
    country: "Other countries",
    version: "Other versions",
    client: "Other clients",
  }[facet];
  const chartData = slices.flatMap((slice, index) =>
    slice.groups.map((group, part) => {
      const other = slice.value === null;
      const percent = (slice.percent * group.ids.length) / slice.count;
      const highlighted =
        hovered === group.value || (other && hovered === null);
      const selected =
        selection?.facet === facet && selection.value === group.value;
      const dimmed =
        hovered !== undefined
          ? !highlighted
          : selectedIds && !group.ids.some((id) => selectedIds.has(id));
      return {
        label: group.label,
        value: group.value,
        count: group.ids.length,
        percent,
        fill: other
          ? selected || hovered === group.value
            ? "var(--action-solid)"
            : part % 2
              ? "var(--chart-3)"
              : "var(--action-subtle)"
          : colors[index],
        fillOpacity: dimmed ? 0.65 : 1,
        cornerRadius: other || slices.length === 1 || percent < 3 ? 0 : 4,
        stroke: "var(--card)",
        strokeWidth: Math.min(percent, other ? 0.5 : 1.5),
      };
    }),
  );
  const select = (slice: PeerSlice) => onSelect({ facet, value: slice.value });
  return (
    <div
      aria-busy={loading}
      className="grid min-w-0 grid-cols-[100px_minmax(0,1fr)] items-center gap-4 rounded-3xl dash-home-panel p-4 sm:p-6 2xl:gap-8"
    >
      <div
        aria-hidden="true"
        className="dash-network-pie size-[100px] shrink-0"
      >
        {!status && slices.length ? (
          <PieChart
            width={100}
            height={100}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <Pie
              rootTabIndex={-1}
              data={chartData}
              dataKey="count"
              nameKey="label"
              cx="50%"
              cy="50%"
              outerRadius={46}
              startAngle={135}
              endAngle={495}
              isAnimationActive={false}
              onMouseEnter={(_, index) => setHovered(chartData[index].value)}
              onMouseLeave={() => setHovered(undefined)}
              onClick={(_, index) =>
                onSelect({ facet, value: chartData[index].value })
              }
              className="cursor-pointer"
            />
            <ChartTooltip
              allowEscapeViewBox={{ x: true, y: true }}
              cursor={false}
              isAnimationActive={false}
              wrapperStyle={{ pointerEvents: "none", zIndex: 50 }}
              content={({ active, payload }) => {
                const slice = payload?.[0]?.payload as
                  | (typeof chartData)[number]
                  | undefined;
                return active && slice && !otherOpen ? (
                  <div className={hintClassName}>
                    <DistributionDetail {...slice} />
                  </div>
                ) : null;
              }}
            />
          </PieChart>
        ) : (
          <div
            className={`size-full rounded-full bg-foreground/5 ${loading ? "motion-safe:animate-pulse" : ""}`}
          />
        )}
      </div>
      <div className="@container/peer-legend min-w-0 flex-1">
        <h3 className="text-sm font-medium leading-[1.1] text-muted-foreground">
          {title}
        </h3>
        {loading ? (
          <output
            className="mt-3 grid min-h-[84px] grid-cols-2 @max-[12rem]/peer-legend:grid-cols-1 gap-x-2 gap-y-3 @max-[17rem]/peer-legend:min-h-[124px] @max-[12rem]/peer-legend:min-h-[180px]"
            aria-label={`Loading ${title}`}
          >
            {["first", "second", "third", "fourth"].map((slot) => (
              <span
                key={slot}
                aria-hidden="true"
                className="flex min-h-9 items-center gap-2 motion-safe:animate-pulse"
              >
                <span className="h-6 min-w-0 flex-1 rounded-lg bg-foreground/5" />
                <span className="h-3 w-6 shrink-0 rounded bg-foreground/5" />
              </span>
            ))}
          </output>
        ) : status || !slices.length ? (
          <p className="mt-3 flex min-h-[84px] items-center text-sm text-muted-foreground @max-[17rem]/peer-legend:min-h-[124px] @max-[12rem]/peer-legend:min-h-[180px]">
            {status ?? "No peers observed"}
          </p>
        ) : (
          <ul className="mt-3 grid min-h-[84px] grid-cols-2 @max-[12rem]/peer-legend:grid-cols-1 content-center gap-x-2 gap-y-3 text-xs @max-[17rem]/peer-legend:min-h-[124px] @max-[12rem]/peer-legend:min-h-[180px]">
            {slices.map((slice, index) => {
              const other = slice.value === null;
              const selected =
                selection?.facet === facet &&
                (selection.value === slice.value ||
                  (other &&
                    slice.groups.some(
                      (group) => group.value === selection.value,
                    )));
              const button = (
                <button
                  type="button"
                  aria-label={`${other ? otherLabel : slice.label}: ${metricNumber(slice.count, 0)} peers, ${metricNumber(slice.percent, 1)}%`}
                  aria-pressed={other ? undefined : selected}
                  onMouseEnter={() => setHovered(slice.value)}
                  onMouseLeave={() => setHovered(undefined)}
                  onFocus={() => setHovered(slice.value)}
                  onBlur={() => setHovered(undefined)}
                  onClick={other ? undefined : () => select(slice)}
                  className={`flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-action-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring @max-[17rem]/peer-legend:flex-col @max-[17rem]/peer-legend:items-start @max-[17rem]/peer-legend:gap-1 @max-[12rem]/peer-legend:flex-row @max-[12rem]/peer-legend:items-center ${selected ? "bg-action-subtle" : ""}`}
                >
                  <span className="inline-flex min-w-0 flex-1 items-center gap-2 text-sm font-medium text-foreground @max-[17rem]/peer-legend:w-full @max-[17rem]/peer-legend:flex-none @max-[12rem]/peer-legend:w-auto @max-[12rem]/peer-legend:flex-1">
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-sm border border-foreground/40"
                      style={{ background: colors[index] }}
                    />
                    <span className="inline-flex min-w-0 items-center gap-0.5">
                      <span className="truncate">
                        {facet === "country" && slice.value
                          ? (countryLabels[slice.value] ?? slice.label)
                          : slice.label}
                      </span>
                      {other && (
                        <ChevronDown
                          aria-hidden="true"
                          className={`size-3 shrink-0 ${otherOpen ? "rotate-180" : ""}`}
                        />
                      )}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 font-medium leading-normal tracking-[-0.009em] tabular-nums ${selected ? "text-accent underline decoration-2 underline-offset-4" : "text-muted-foreground"}`}
                  >
                    {metricNumber(slice.percent, 1)}%
                  </span>
                </button>
              );
              return (
                <li
                  key={slice.value ?? "other-group"}
                  className={
                    slices.length === 1 ? "col-span-full min-w-0" : "min-w-0"
                  }
                >
                  {other ? (
                    <DropdownMenu
                      modal={false}
                      open={otherOpen}
                      onOpenChange={setOtherOpen}
                    >
                      <DropdownMenuTrigger asChild>
                        {button}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        aria-label={otherLabel}
                        sideOffset={8}
                        collisionPadding={12}
                        className="max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] w-64 max-w-[calc(100vw-2rem)] overscroll-contain rounded-xl"
                      >
                        {[
                          { value: null, label: otherLabel, ids: slice.ids },
                          ...slice.groups,
                        ].map((group) => (
                          <DropdownMenuCheckboxItem
                            key={group.value ?? "other-group"}
                            textValue={group.label}
                            onFocus={() => setHovered(group.value)}
                            onBlur={() => setHovered(undefined)}
                            checked={
                              selection?.facet === facet &&
                              selection.value === group.value
                            }
                            onSelect={() =>
                              onSelect({ facet, value: group.value })
                            }
                            className="min-h-9 cursor-pointer justify-between rounded-lg focus:bg-action-subtle focus:text-foreground first:font-semibold"
                          >
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              {group.label}
                            </span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {metricNumber(group.ids.length, 0)}
                            </span>
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <Tooltip delayDuration={250}>
                      <TooltipTrigger asChild>{button}</TooltipTrigger>
                      <TooltipContent
                        sideOffset={8}
                        collisionPadding={12}
                        className={hintClassName}
                      >
                        <DistributionDetail {...slice} />
                      </TooltipContent>
                    </Tooltip>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
