import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ComposableMap,
  Marker,
  useZoomPanContext,
  ZoomableGroup,
} from "react-simple-maps";
import Supercluster from "supercluster";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ApiMasternode } from "@/lib/api/types";
import { metricNumber } from "@/themes/dash/lib/home-metrics";
import {
  masternodeCountries,
  masternodeLocation,
} from "@/themes/dash/lib/masternode-metrics";

const initialCenter: [number, number] = [0, 25];
const atlasWidth = 742;
const mapHeight = 207;

function getMasternodeId(node: ApiMasternode) {
  return node.proTxHash;
}

function FixedSizeMarker({ children }: { children: ReactNode }) {
  const { k: zoom } = useZoomPanContext();
  return <g transform={`scale(${1 / zoom})`}>{children}</g>;
}

function isPoSeBanned(node: ApiMasternode) {
  if (node.status === "POSE_BANNED") return true;
  if (node.status === "ENABLED") return false;
  return null;
}

export function HomeMasternodeMap({
  showBans = false,
  nodes,
  onSelect,
  selectedHashes,
  onSelectCountry,
}: {
  showBans?: boolean;
  nodes: ApiMasternode[];
  onSelect: (hashes: string[]) => void;
  selectedHashes: Set<string> | null;
  onSelectCountry: (code: string) => void;
}) {
  return (
    <HomeNodeMap
      nodes={nodes}
      markerStatus={showBans ? "banned" : undefined}
      getStatusMatch={showBans ? isPoSeBanned : undefined}
      onSelect={onSelect}
      selectedHashes={selectedHashes}
      onSelectCountry={onSelectCountry}
      label="masternodes"
      getId={getMasternodeId}
      getLocation={masternodeLocation}
      getCountries={masternodeCountries}
    />
  );
}

export function HomeNodeMap<Node>({
  markerStatus = "available",
  renderDetails,
  getStatusMatch,
  focusLocation,
  onClearHighlight,
  nodes,
  onSelect,
  selectedHashes = null,
  onSelectCountry,
  label,
  getId,
  getLocation,
  getCountries,
}: {
  markerStatus?: "available" | "banned";
  renderDetails?: (
    nodes: Node[],
    close: (afterClose?: () => void) => void,
  ) => ReactNode;
  focusLocation?: { lat: number; lng: number };
  onClearHighlight?: () => void;
  getStatusMatch?: (node: Node) => boolean | null;
  nodes: Node[];
  onSelect?: (ids: string[]) => void;
  selectedHashes?: Set<string> | null;
  onSelectCountry?: (code: string) => void;
  label: string;
  getId: (node: Node) => string;
  getLocation: (node: Node) => { lat: number; lng: number } | undefined;
  getCountries?: (
    nodes: Node[],
  ) => { code: string; name: string; nodes: Node[] }[];
}) {
  const container = useRef<HTMLFieldSetElement>(null);
  const [measuredWidth, setWidth] = useState<number | null>(null);
  const width = measuredWidth ?? atlasWidth;
  const afterDetailsClose = useRef<(() => void) | undefined>(undefined);
  const [position, setPosition] = useState({
    coordinates: initialCenter,
    zoom: 1,
  });
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!focusLocation) return;
    setActive(null);
    setPosition({
      coordinates: [focusLocation.lng, focusLocation.lat],
      zoom: 6,
    });
  }, [focusLocation]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(1, entry.contentRect.width));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const index = useMemo(() => {
    type StatusCounts = { matched: number; other: number };
    const cluster = new Supercluster<{ node: Node }, StatusCounts>({
      radius: 48,
      maxZoom: 16,
      ...(getStatusMatch && {
        map: ({ node }: { node: Node }) => {
          const status = getStatusMatch(node);
          return {
            matched: Number(status === true),
            other: Number(status === null),
          };
        },
        reduce: (sum: StatusCounts, next: StatusCounts) => {
          sum.matched += next.matched;
          sum.other += next.other;
        },
      }),
    });
    cluster.load(
      nodes.flatMap((node) => {
        const location = getLocation(node);
        return location
          ? [
              {
                type: "Feature" as const,
                properties: { node },
                geometry: {
                  type: "Point" as const,
                  coordinates: [location.lng, location.lat],
                },
              },
            ]
          : [];
      }),
    );
    return cluster;
  }, [nodes, getLocation, getStatusMatch]);
  const zoomLevel = Math.max(
    0,
    Math.min(16, Math.floor(Math.log2((width * position.zoom) / 512))),
  );
  const markers = useMemo(
    () =>
      measuredWidth === null
        ? []
        : index.getClusters([-180, -90, 180, 90], zoomLevel),
    [index, measuredWidth, zoomLevel],
  );
  const [markersRevealed, setMarkersRevealed] = useState(false);
  useEffect(() => {
    if (markers.length > 0) setMarkersRevealed(true);
  }, [markers.length]);
  const changeZoom = (factor: number) => {
    setActive(null);
    setPosition((current) => ({
      ...current,
      zoom: Math.max(0.6, Math.min(8, current.zoom * factor)),
    }));
  };

  return (
    <fieldset
      ref={container}
      className="dash-home-node-map relative h-full min-w-0 rounded-[inherit]"
      aria-label={`${label} locations`}
    >
      <ComposableMap
        width={width}
        height={mapHeight}
        preserveAspectRatio="xMidYMid meet"
        projection="geoEqualEarth"
        projectionConfig={{
          scale: width / 5.8,
        }}
        className="absolute top-1/2 left-0 h-auto w-full -translate-y-1/2"
        role="group"
        aria-label="Interactive map: arrow keys to pan; + and − to zoom; 0 to reset"
        tabIndex={0}
        onClick={(event) => {
          if (
            !onClearHighlight ||
            !(event.target instanceof Element) ||
            !event.currentTarget.contains(event.target) ||
            event.target.closest("button")
          )
            return;
          setActive(null);
          onClearHighlight();
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            onClearHighlight &&
            event.target === event.currentTarget
          ) {
            setActive(null);
            onClearHighlight();
          }
          if (event.target !== event.currentTarget) return;
          if (
            ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
              event.key,
            )
          ) {
            event.preventDefault();
            setActive(null);
            setPosition((current) => {
              const step = 15 / current.zoom;
              const [longitude, latitude] = current.coordinates;
              const horizontal =
                event.key === "ArrowLeft"
                  ? -step
                  : event.key === "ArrowRight"
                    ? step
                    : 0;
              const vertical =
                event.key === "ArrowUp"
                  ? step
                  : event.key === "ArrowDown"
                    ? -step
                    : 0;
              return {
                ...current,
                coordinates: [
                  ((longitude + horizontal + 540) % 360) - 180,
                  Math.max(-80, Math.min(80, latitude + vertical)),
                ],
              };
            });
          }
          if (["+", "=", "-", "0"].includes(event.key)) {
            event.preventDefault();
            if (event.key === "0") {
              setPosition({ coordinates: initialCenter, zoom: 1 });
              setActive(null);
            } else changeZoom(event.key === "-" ? 0.5 : 2);
          }
        }}
      >
        <ZoomableGroup
          key={width}
          center={position.coordinates}
          zoom={position.zoom}
          minZoom={0.6}
          maxZoom={8}
          filterZoomEvent={(event) =>
            event.type !== "dblclick" &&
            (event.type === "wheel" ||
              !(
                event.target instanceof Element &&
                event.target.closest("button")
              ))
          }
          onMoveStart={() => setActive(null)}
          onMoveEnd={({ coordinates, zoom }) =>
            setPosition((current) => ({
              coordinates: coordinates ?? current.coordinates,
              zoom: zoom ?? current.zoom,
            }))
          }
        >
          <use
            href="/images/world-equal-earth.svg#countries"
            transform={`translate(0 ${(mapHeight / 2) * (1 - width / atlasWidth)}) scale(${width / atlasWidth})`}
            focusable="false"
            className="dash-node-map-geography"
          />
          <g
            className="dash-node-map-markers"
            opacity={markersRevealed ? 1 : 0}
          >
            {markers.map((feature) => {
              const clusterId =
                "cluster_id" in feature.properties
                  ? feature.properties.cluster_id
                  : null;
              const key =
                "cluster_id" in feature.properties
                  ? `cluster-${clusterId}`
                  : getId(feature.properties.node);
              const members =
                clusterId !== null && (active === key || selectedHashes)
                  ? index
                      .getLeaves(clusterId, Infinity)
                      .map((point) => point.properties.node)
                  : "node" in feature.properties
                    ? [feature.properties.node]
                    : [];
              const count =
                "point_count" in feature.properties
                  ? feature.properties.point_count
                  : 1;
              const matched = getStatusMatch
                ? "cluster_id" in feature.properties
                  ? feature.properties.matched
                  : Number(getStatusMatch(feature.properties.node))
                : null;
              const banned = markerStatus === "banned";
              const other = !banned
                ? 0
                : "cluster_id" in feature.properties
                  ? feature.properties.other
                  : Number(getStatusMatch?.(feature.properties.node) === null);
              const enabled = banned ? count - (matched ?? 0) - other : 0;
              const statusLabel =
                matched === null
                  ? ""
                  : banned
                    ? `${metricNumber(matched, 0)} PoSe-banned · ${metricNumber(enabled, 0)} enabled${other ? ` · ${metricNumber(other, 0)} other` : ""}`
                    : count === 1
                      ? matched
                        ? "Available"
                        : "Unconfirmed"
                      : `${metricNumber(matched, 0)} available · ${metricNumber(count - matched, 0)} unconfirmed`;
              const matching = selectedHashes
                ? members.filter((node) => selectedHashes.has(getId(node)))
                    .length
                : 0;
              const groups =
                active === key && !renderDetails
                  ? (getCountries?.(members) ?? [])
                  : [];
              return (
                <Marker
                  key={key}
                  coordinates={[
                    feature.geometry.coordinates[0],
                    feature.geometry.coordinates[1],
                  ]}
                >
                  <FixedSizeMarker>
                    <foreignObject
                      x={-22}
                      y={-22}
                      width={44}
                      height={44}
                      style={{ overflow: "visible" }}
                    >
                      <Popover
                        open={active === key}
                        onOpenChange={(open) => {
                          if (open) onClearHighlight?.();
                          setActive(open ? key : null);
                        }}
                      >
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={`${renderDetails && count === 1 ? "Inspect peer" : `Inspect group of ${metricNumber(count, 0)} ${label}`}${statusLabel ? `; ${statusLabel}` : ""}${selectedHashes ? `; ${metricNumber(matching, 0)} match the filter` : ""}`}
                            title={statusLabel || undefined}
                            style={
                              matched === null
                                ? undefined
                                : ({
                                    "--green-start": `${banned ? (100 * matched) / count : 0}%`,
                                    "--green-end": `${(100 * (matched + enabled)) / count}%`,
                                  } as CSSProperties)
                            }
                            data-filter-match={
                              selectedHashes ? matching > 0 : undefined
                            }
                            data-located={
                              focusLocation && matching > 0 ? true : undefined
                            }
                            data-marker-status={
                              getStatusMatch ? markerStatus : undefined
                            }
                            data-peer-marker={getStatusMatch ? true : undefined}
                            data-peer-pulse={
                              (banned ? enabled : matched) ? true : undefined
                            }
                            className={`flex size-11 items-center justify-center rounded-full text-xs font-extrabold tabular-nums focus-visible:outline-2 focus-visible:outline-ring data-[filter-match=false]:opacity-40 ${matched === null ? "border-[5px] border-brand/20 bg-action-solid bg-clip-padding text-primary-foreground hover:bg-action-solid" : "text-foreground"} ${active === key || matching > 0 ? "ring-2 ring-brand shadow-md shadow-brand/25" : matched !== null && count === 1 ? "" : "shadow-sm"}`}
                          >
                            <span
                              className={
                                matched !== null
                                  ? "grid size-9 place-items-center rounded-full bg-card"
                                  : undefined
                              }
                            >
                              {!banned && count > 999
                                ? `${Math.floor(count / 1000)}k+`
                                : metricNumber(count, 0)}
                            </span>
                          </button>
                        </PopoverTrigger>
                        {renderDetails ? (
                          <PopoverContent
                            side="top"
                            aria-label="Peer details"
                            onCloseAutoFocus={(event) => {
                              const restoreFocus = afterDetailsClose.current;
                              afterDetailsClose.current = undefined;
                              if (restoreFocus) {
                                event.preventDefault();
                                restoreFocus();
                              }
                            }}
                            className="w-fit max-w-[min(20rem,calc(100vw-2rem))] rounded-2xl p-3"
                          >
                            {active === key &&
                              renderDetails(members, (afterClose) => {
                                afterDetailsClose.current = afterClose;
                                setActive(null);
                              })}
                          </PopoverContent>
                        ) : (
                          <PopoverContent
                            className="w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-4"
                            side="top"
                          >
                            <p className="font-extrabold">
                              {metricNumber(count, 0)} {label}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Geographic group · approximate IP locations
                            </p>
                            {banned && (
                              <p className="mt-1 text-xs">{statusLabel}</p>
                            )}
                            {selectedHashes && (
                              <p className="mt-2 text-xs text-accent">
                                {metricNumber(matching, 0)} of{" "}
                                {metricNumber(count, 0)} nodes match the current
                                filter.
                              </p>
                            )}
                            <ul className="my-3 max-h-32 space-y-1 overflow-y-auto text-sm">
                              {groups.map((group) => (
                                <li key={group.code} className="min-w-0">
                                  {onSelectCountry ? (
                                    <button
                                      type="button"
                                      aria-label={`Filter by ${group.name}`}
                                      className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-2 text-left hover:bg-action-subtle focus-visible:outline-2 focus-visible:outline-ring"
                                      onClick={() => {
                                        onSelectCountry(group.code);
                                        setActive(null);
                                      }}
                                    >
                                      <span className="min-w-0 break-words text-accent">
                                        {group.name}
                                      </span>
                                      <span className="shrink-0 tabular-nums">
                                        {metricNumber(group.nodes.length, 0)}
                                      </span>
                                    </button>
                                  ) : (
                                    <div className="flex items-center justify-between gap-3 py-2">
                                      <span>{group.name}</span>
                                      <span className="tabular-nums">
                                        {metricNumber(group.nodes.length, 0)}
                                      </span>
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ul>
                            {onSelect && (
                              <>
                                <p className="mb-3 text-xs text-muted-foreground">
                                  Choose a country to show all its nodes, or
                                  show only this geographic group.
                                </p>
                                <button
                                  type="button"
                                  className="min-h-10 w-full rounded-xl bg-action-subtle px-3 text-sm text-accent focus-visible:outline-2 focus-visible:outline-ring"
                                  onClick={() => {
                                    onSelect(members.map(getId));
                                    setActive(null);
                                  }}
                                >
                                  Show in list
                                </button>
                              </>
                            )}
                          </PopoverContent>
                        )}
                      </Popover>
                    </foreignObject>
                  </FixedSizeMarker>
                </Marker>
              );
            })}
          </g>
        </ZoomableGroup>
      </ComposableMap>
    </fieldset>
  );
}
