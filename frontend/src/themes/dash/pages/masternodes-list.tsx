import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useStore } from "@tanstack/react-store";
import { useMemo, useState } from "react";
import { allMasternodesQueryOptions } from "@/lib/api/masternodes";
import type { ApiMasternode } from "@/lib/api/types";
import type { PageSize } from "@/lib/pagination";
import { appStore, type Network } from "@/lib/store";
import { HomeMasternodeMap } from "@/themes/dash/components/home-masternode-map";
import {
  type MasternodeFilters,
  MasternodesTable,
} from "@/themes/dash/components/masternodes-table";
import { NodeMapLegend } from "@/themes/dash/components/node-map-legend";
import { PageHeading } from "@/themes/dash/components/page-heading";
import {
  masternodeCountry,
  masternodeLocation,
} from "@/themes/dash/lib/masternode-metrics";

const EMPTY_NODES: ApiMasternode[] = [];
const emptyFilters: MasternodeFilters = {
  country: "all",
  ip: "",
  hash: undefined,
  type: "all",
  status: "all",
};

export default function MasternodesListPage(props: {
  page: number;
  limit: PageSize;
}) {
  const network = useStore(appStore, (state) => state.network);
  return <MasternodesList key={network} network={network} {...props} />;
}

function MasternodesList({
  network,
  page,
  limit,
}: {
  network: Network;
  page: number;
  limit: PageSize;
}) {
  const navigate = useNavigate({ from: "/masternodes/" });
  const query = useQuery({
    ...allMasternodesQueryOptions({ network }),
    refetchInterval: 60_000,
  });
  const [group, setGroup] = useState<Set<string> | null>(null);
  const [filters, setFilters] = useState<MasternodeFilters>(emptyFilters);
  const nodes = query.data;
  const hasLocations = useMemo(() => nodes?.some(masternodeLocation), [nodes]);
  const { country } = filters;
  const filtered = useMemo(
    () =>
      (nodes ?? []).filter(
        (node) =>
          (country === "all" || masternodeCountry(node) === country) &&
          (!group || group.has(node.proTxHash)) &&
          (!filters.hash || node.proTxHash.toLowerCase() === filters.hash) &&
          (!filters.ip ||
            node.address.toLowerCase().includes(filters.ip.toLowerCase())) &&
          (filters.type === "all" || node.type === filters.type) &&
          (filters.status === "all" || node.status === filters.status),
      ),
    [nodes, country, group, filters],
  );
  const hasFilters =
    country !== "all" ||
    group !== null ||
    filters.ip !== "" ||
    filters.hash !== undefined ||
    filters.type !== "all" ||
    filters.status !== "all";
  const selectedHashes = useMemo(
    () => (hasFilters ? new Set(filtered.map((node) => node.proTxHash)) : null),
    [hasFilters, filtered],
  );
  const resetPage = () => {
    if (page !== 1)
      void navigate({ search: { page: 1, limit }, resetScroll: false });
  };
  const selectCountry = (value: string) => {
    setFilters((current) => ({ ...current, country: value }));
    setGroup(null);
    resetPage();
  };
  const selectGroup = (hashes: string[]) => {
    const selected = new Set(hashes);
    const codes = new Set(
      nodes
        ?.filter((node) => selected.has(node.proTxHash))
        .map(masternodeCountry),
    );
    setFilters({
      ...emptyFilters,
      country: codes.size === 1 ? [...codes][0] : "all",
    });
    setGroup(selected);
    resetPage();
  };

  return (
    <main className="mx-auto max-w-[1440px] isolate flex flex-col gap-6 px-4 pb-12 pt-6 sm:px-8 sm:pt-8">
      {query.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-card p-4 text-sm"
        >
          <p>
            {nodes
              ? "Updates are unavailable. Showing the last loaded data."
              : "Could not load masternodes."}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-accent underline"
          >
            Retry
          </button>
        </div>
      )}
      <section
        aria-label="Masternode locations"
        className="dash-list-overview relative isolate overflow-x-clip overflow-y-visible pt-[max(1rem,calc(15%_-_6.5rem))]"
      >
        <PageHeading
          label="Masternodes"
          className="dash-list-inset pointer-events-none relative z-10 sm:absolute sm:top-0 sm:left-0"
        >
          Stats
        </PageHeading>
        <div className="relative h-[207px] [&_fieldset>svg]:overflow-visible">
          <div className="absolute inset-0" aria-busy={query.isPending}>
            {query.isPending || hasLocations ? (
              <HomeMasternodeMap
                showBans
                nodes={nodes ?? EMPTY_NODES}
                selectedHashes={selectedHashes}
                onSelect={selectGroup}
                onSelectCountry={selectCountry}
              />
            ) : (
              <p className="grid h-full place-items-center text-sm text-muted-foreground">
                {nodes ? "No masternode locations" : "Map unavailable"}
              </p>
            )}
          </div>
          {(query.isPending || hasLocations) && (
            <NodeMapLegend loading={query.isPending} />
          )}
        </div>
      </section>
      <MasternodesTable
        nodes={filtered}
        allNodes={nodes ?? []}
        page={page}
        limit={limit}
        fetching={query.isFetching}
        failed={!nodes && query.isError}
        filters={filters}
        selectionKey={group ? [...group].join(",") : ""}
        onClearGroup={() => {
          selectCountry("all");
        }}
        onFiltersChange={(value) => {
          setFilters(value);
          setGroup(null);
          resetPage();
        }}
      />
    </main>
  );
}
