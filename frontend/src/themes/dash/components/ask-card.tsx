import {
  A2uiSurface,
  createComponentImplementation,
  type ReactCatalogComponent,
} from "@a2ui/react";
import { Catalog, MessageProcessor } from "@a2ui/web_core";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod3";
import type { ResultCard } from "@/lib/ask";

function Trend({ points }: { points: NonNullable<ResultCard["series"]> }) {
  const [selected, setSelected] = useState(points.length - 1);
  const current = points[selected] ?? points[points.length - 1];
  const values = points.flatMap((point) =>
    point.value === null ? [] : [point.value],
  );
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  const x = (index: number) => (index * 300) / (points.length - 1);
  const y = (value: number) => (span ? 68 - ((value - min) / span) * 64 : 36);
  const line = points
    .map(({ value }, index) =>
      value === null
        ? ""
        : `${(points[index - 1]?.value == null ? "M" : "L") + x(index)},${y(value)}`,
    )
    .join(" ");
  return (
    <div className="relative my-2 px-2">
      <div className="flex justify-between gap-2 text-xs tabular-nums">
        <span>{current.date} UTC</span>
        <strong>{current.label}</strong>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 300 72"
        preserveAspectRatio="none"
        className="mt-1 h-20 w-full text-accent"
      >
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        {points.map(({ value, date }, index) =>
          value === null ? null : (
            <circle
              key={date}
              cx={x(index)}
              cy={y(value)}
              r={selected === index ? 3 : 1.3}
              fill="currentColor"
            />
          ),
        )}
        <path d={`M${x(selected)},0v72`} stroke="currentColor" opacity=".4" />
      </svg>
      <input
        type="range"
        min={0}
        max={points.length - 1}
        value={selected}
        aria-label="Inspect daily data"
        aria-valuetext={`${current.date} UTC: ${current.label}`}
        onChange={(event) => setSelected(event.target.valueAsNumber)}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const bounds = event.currentTarget.getBoundingClientRect();
          setSelected(
            Math.round(
              Math.min(
                1,
                Math.max(0, (event.clientX - bounds.left) / bounds.width),
              ) *
                (points.length - 1),
            ),
          );
        }}
        className="absolute inset-0 h-full w-full cursor-crosshair opacity-0"
      />
    </div>
  );
}

const trend = createComponentImplementation(
  {
    name: "DashTrend",
    schema: z.object({
      points: z.array(
        z.object({
          date: z.string(),
          value: z.number().nullable(),
          label: z.string(),
        }),
      ),
    }),
  },
  ({ props }) => (
    <div className="rounded-lg focus-within:ring-2 focus-within:ring-ring">
      <Trend points={props.points} />
    </div>
  ),
);

const comparison = createComponentImplementation(
  {
    name: "DashComparison",
    schema: z.object({ rows: z.array(z.tuple([z.string(), z.string()])) }),
  },
  ({ props }) => (
    <table className="w-full text-sm">
      <caption className="sr-only">DashScan comparison</caption>
      <tbody>
        {props.rows.map(([label, value]) => (
          <tr key={label} className="border-b border-border">
            <th scope="row" className="py-2 text-left font-medium">
              {label}
            </th>
            <td className="text-right font-semibold tabular-nums text-accent">
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  ),
);

const summary = createComponentImplementation(
  {
    name: "DashSummary",
    schema: z.object({
      title: z.string(),
      value: z.string(),
      details: z.array(z.tuple([z.string(), z.string()])),
    }),
  },
  ({ props }) => (
    <div className="rounded-xl bg-action-subtle px-4 py-3">
      <p className="text-sm font-medium">{props.title}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-accent">
        {props.value}
      </p>
      {props.details.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3">
          {props.details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  ),
);
const catalog = new Catalog<ReactCatalogComponent>(
  "https://dashscan.org/catalog/search/v1",
  "1.0",
  [summary, trend, comparison],
);

function Surface({
  component,
}: {
  component: Record<string, unknown> & { component: string };
}) {
  const surface = useMemo(() => {
    const processor = new MessageProcessor([catalog]);
    const surfaceId = "answer";
    processor.processMessages([
      { version: "1.0", createSurface: { surfaceId, catalogId: catalog.id } },
      {
        version: "1.0",
        updateComponents: {
          surfaceId,
          components: [
            {
              id: "root",
              ...component,
            },
          ],
        },
      },
    ]);
    return processor.model.surfacesMap.get(surfaceId);
  }, [component]);
  return surface ? <A2uiSurface surface={surface} /> : null;
}

export default function AskCard({
  cards,
  onNavigate,
}: {
  cards: ResultCard[];
  onNavigate: () => void;
}) {
  const components = useMemo(() => {
    if (cards.length > 1 && cards.every((card) => card.comparison)) {
      const rows = cards.map((card) => [card.title, card.value]);
      const first = cards[0].comparison;
      const second = cards[1].comparison;
      if (cards.length === 2 && first && second && first.unit === second.unit) {
        const [global, local] = first.worldwide
          ? [first, second]
          : [second, first];
        if (global.worldwide && global.value > 0)
          rows.push([
            "Share of network",
            `${((local.value / global.value) * 100).toFixed(2)}%`,
          ]);
        else
          rows.push([
            "Difference",
            Math.abs(first.value - second.value).toLocaleString("en-US"),
          ]);
      }
      return [
        { key: "comparison", props: { component: "DashComparison", rows } },
      ];
    }
    return cards.flatMap((card) => [
      {
        key: `summary:${card.title}`,
        props: {
          component: "DashSummary",
          title: card.title,
          value: card.value,
          details: card.details,
        },
      },
      ...(card.series
        ? [
            {
              key: `trend:${card.title}`,
              props: { component: "DashTrend", points: card.series },
            },
          ]
        : []),
    ]);
  }, [cards]);
  return (
    <div className="space-y-2 motion-safe:animate-in motion-safe:fade-in">
      {components.map(({ key, props }) => (
        <Surface key={key} component={props} />
      ))}
      <div className="flex flex-wrap gap-x-3">
        {[...new Map(cards.map((card) => [card.path, card])).values()].map(
          (card) => (
            <Link
              key={card.path}
              to={card.path}
              onClick={onNavigate}
              className="inline-flex items-center gap-1 py-2 text-sm font-semibold text-accent hover:underline"
            >
              {card.action}
              <ArrowUpRight className="size-4" />
            </Link>
          ),
        )}
      </div>
    </div>
  );
}
