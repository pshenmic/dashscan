import {
  Activity,
  Boxes,
  Coins,
  Cpu,
  Database,
  Gauge,
  Globe,
  Layers,
  type LucideIcon,
  Server,
  Shuffle,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type MetricKey, metricNames, type Pair } from "@/lib/dashboard";

const groups: Record<string, [MetricKey, LucideIcon][]> = {
  Mining: [
    ["hashRate", Cpu],
    ["difficulty", Gauge],
  ],
  Transactions: [
    ["transactionsPerSecond", Activity],
    ["feesPerBlock", Coins],
    ["fees", Coins],
    ["coinjoinAmount", Shuffle],
  ],
  Nodes: [
    ["masternodes", Server],
    ["masternodesEnabled", Server],
    ["evonodes", Boxes],
    ["evonodesEnabled", Boxes],
    ["peers", Globe],
  ],
  "Supply & Platform": [
    ["creditPoolBalance", Layers],
    ["utxoCount", Database],
    ["utxoAmount", Coins],
  ],
};

export function MetricPicker({
  pair,
  index,
  container,
  onChange,
}: {
  pair: Pair;
  index: number;
  container: HTMLElement | null;
  onChange: (pair: Pair) => void;
}) {
  return (
    <Select
      value={pair[index]}
      onValueChange={(key) =>
        onChange(
          index === 0
            ? [key as MetricKey, pair[1]]
            : [pair[0], key as MetricKey],
        )
      }
    >
      <SelectTrigger
        aria-label={index === 0 ? "Upper metric" : "Lower metric"}
        className="w-full justify-start rounded-xl [&_svg]:ml-auto border-transparent bg-card shadow-none hover:border-border dark:bg-card"
      >
        <span
          className={
            index === 0
              ? "size-2.5 rounded-sm bg-brand"
              : "size-2.5 rounded-sm bg-[var(--comparison-secondary)]"
          }
        />
        <SelectValue>{metricNames[pair[index]]}</SelectValue>
      </SelectTrigger>
      <SelectContent
        align="start"
        position="popper"
        container={container}
        className="max-h-[min(26rem,var(--radix-select-content-available-height))] w-64 rounded-xl p-1"
      >
        {Object.entries(groups).map(([group, items]) => (
          <SelectGroup key={group}>
            <SelectLabel className="px-2 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide">
              {group}
            </SelectLabel>
            {items.map(([key, Icon]) =>
              key === pair[1 - index] ? null : (
                <SelectItem
                  key={key}
                  value={key}
                  textValue={metricNames[key]}
                  className="min-h-9 cursor-pointer rounded-lg focus:bg-action-subtle focus:text-accent data-[state=checked]:bg-action-subtle data-[state=checked]:text-accent"
                >
                  <Icon aria-hidden="true" />
                  {metricNames[key]}
                </SelectItem>
              ),
            )}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
