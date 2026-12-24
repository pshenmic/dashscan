import { describe, expect, it } from "vitest";
import type { ApiChainHistoryEntry } from "@/lib/api/types";
import { comparisonPair, statisticsSearch } from "@/lib/dashboard";
import { DAY_MS } from "@/lib/time";
import {
  axisLabels,
  comparisonRows,
  comparisonRange,
  comparisonValue,
  zoomRange,
} from "@/themes/dash/lib/comparison";

describe("network comparison", () => {
  it("keeps the full timeline when swapping metrics with unequal histories", () => {
    const entries = [null, null, 0, 3].map((peers, index) => ({
      timestamp: new Date(index * DAY_MS).toISOString(),
      data: { peers, transactionsPerSecond: 1 },
    })) as ApiChainHistoryEntry[];
    const rows = comparisonRows(entries, ["peers", "transactionsPerSecond"], 4 * DAY_MS);
    const swapped = comparisonRows(entries, ["transactionsPerSecond", "peers"], 4 * DAY_MS);
    expect(rows.map((row) => row.values[0])).toEqual([null, null, 0, 3]);
    expect(swapped).toEqual(rows.map((row) => ({ ...row, values: [...row.values].reverse() })));
  });

  it("keeps adjacent large values distinguishable on the axis",()=>{
    const format=axisLabels([24744289,24744290],"utxoCount");
    expect(format(24744289)).not.toEqual(format(24744290));
    expect(format(-1e-18)).toBe("0");
  });

  it("retains a valid zoom window with or without explicit metrics",()=>{
    const from=Date.UTC(2025,2,1);
    const to=from+DAY_MS;
    const search={compare:"mining",range:"all",from,to};
    expect(statisticsSearch(search)).toEqual(search);
    expect(statisticsSearch({...search,to:from})).toEqual({compare:"mining",range:"all"});
    expect(statisticsSearch({from,to})).toEqual({from,to});
  });
  it("only accepts named presets or two distinct metrics", () => {
    expect(comparisonPair("mining")).toEqual(["hashRate", "difficulty"]);
    expect(comparisonPair("fees,peers")).toEqual(["fees", "peers"]);
    for (const invalid of ["toString", "fees,fees", "hashRate,invalid", "fees,peers,hashRate"]) {
      expect(statisticsSearch({ compare: invalid })).toEqual({});
    }
    expect(statisticsSearch({ days: 365 })).toEqual({ days: 365 });
    expect(statisticsSearch({ days: 1 })).toEqual({ days: 1 });
    expect(statisticsSearch({ days: 365, compare: "utxo" })).toEqual({ days: 365, compare: "utxo" });
  });

  it.each([[1, 24], [7, 84], [30, 30], [90, 90], [365, 73]])(
    "splits %i days into %i UTC intervals",
    (days, count) => {
      expect(comparisonRange(0, days * DAY_MS).intervalsCount).toBe(count);
    },
  );

  it("only requests finer detail and stops at hourly data", () => {
    expect(zoomRange(0, 30 * DAY_MS, DAY_MS, 4 * DAY_MS)).toEqual({
      start: DAY_MS,
      end: 4 * DAY_MS,
    });
    expect(zoomRange(0, 30 * DAY_MS, 0, 11 * DAY_MS)).toBeUndefined();
    expect(zoomRange(0, DAY_MS, 0, DAY_MS / 4)).toBeUndefined();
  });

  it("distinguishes DASH, duffs, missing snapshots and zero", () => {
    const entry = {
      data: { hashRate: "3000000000000000", fees: 100000000, utxoAmount: 0, peers: null, creditPoolBalance: 350 },
    } as ApiChainHistoryEntry;
    expect(comparisonValue(entry, "fees")).toBe(1);
    expect(comparisonValue(entry, "creditPoolBalance")).toBe(350);
    expect(comparisonValue(entry, "peers")).toBeNull();
    expect(comparisonValue(entry, "utxoAmount")).toBe(0);
    expect(comparisonValue(entry, "hashRate")).toBe(3000000000000000);
  });
});
