import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { getBaseUrl } from "@/lib/api/client";
import { apiGroups, type Endpoint } from "@/lib/api/reference";
import { defaultNetwork } from "@/lib/store";
import { CopyButton } from "@/themes/dash/components/copy-button";
import { EndpointBody } from "@/themes/dash/components/endpoint-body";
import { PageHeading } from "@/themes/dash/components/page-heading";

export const Route = createFileRoute("/api")({
  head: () => ({ meta: [{ title: "API reference | DashScan" }] }),
  component: ApiReference,
});

function EndpointRow({
  endpoint,
  baseUrl,
}: {
  endpoint: Endpoint;
  baseUrl: string;
}) {
  const [open, setOpen] = useState(false);
  const post = endpoint.method === "POST";
  return (
    <details
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group/endpoint overflow-clip rounded-xl border border-border bg-card"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span
          className={`rounded-md px-2 py-1 text-xs font-semibold ${post ? "bg-action-subtle text-accent" : "bg-positive-brand/10 text-success"}`}
        >
          {endpoint.method}
        </span>{" "}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{endpoint.description}</span>
          <code className="break-all text-sm font-medium">{endpoint.path}</code>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground motion-safe:transition-transform group-open/endpoint:rotate-180"
        />
      </summary>
      <EndpointBody endpoint={endpoint} baseUrl={baseUrl} highlight={open} />
    </details>
  );
}

const total = Object.values(apiGroups).reduce(
  (sum, endpoints) => sum + endpoints.length,
  0,
);
const sectionId = (group: string) => `api-${group.split(" ")[0].toLowerCase()}`;

function ApiReference() {
  const linksId = useId();
  const [current, setCurrent] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const baseUrl = getBaseUrl(defaultNetwork);
  const groups = useMemo(
    () =>
      Object.entries(apiGroups)
        .map(([group, endpoints]) => ({
          group,
          endpoints: endpoints.filter((endpoint) =>
            [group, endpoint.method, endpoint.path, endpoint.description]
              .join(" ")
              .toLowerCase()
              .includes(term),
          ),
        }))
        .filter((group) => group.endpoints.length),
    [term],
  );
  const count = groups.reduce((sum, group) => sum + group.endpoints.length, 0);
  const active =
    groups.find(({ group }) => group === current)?.group ?? groups[0]?.group;
  useEffect(() => {
    const elements = groups
      .map(({ group }) => document.getElementById(sectionId(group)))
      .filter((element) => element !== null);
    if (!elements.length) return;
    const update = () => {
      const bottom =
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 2;
      const visible = bottom
        ? elements.at(-1)
        : (elements
            .filter((element) => element.getBoundingClientRect().top <= 100)
            .at(-1) ?? elements[0]);
      setCurrent(visible?.dataset.apiGroup ?? "");
    };
    let frame = 0;
    const schedule = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          update();
        });
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [groups]);
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <PageHeading label="API">Reference</PageHeading>
        <div className="group min-w-0 max-w-full">
          <p className="mb-1 text-sm text-muted-foreground">
            Base URL · {defaultNetwork}
          </p>
          <div className="flex items-center gap-2">
            <code className="break-all">{baseUrl}</code>
            <CopyButton value={baseUrl} label="Copy base URL" />
          </div>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6">
        <nav
          aria-label="Endpoint groups"
          className="rounded-xl border border-border bg-card p-2 lg:sticky lg:top-24"
        >
          <div className="hidden items-baseline justify-between px-3 py-2 lg:flex">
            <span className="font-semibold">Endpoints</span>
            <span className="text-sm tabular-nums text-muted-foreground">
              {term ? `${count} of ${total}` : total}
            </span>
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls={linksId}
            disabled={!count}
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
          >
            Sections <span className="font-semibold">{active}</span>
            <span className="ml-auto tabular-nums text-muted-foreground">
              {term ? `${count} of ${total}` : total}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`size-4 ${menuOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div
            id={linksId}
            className={`${menuOpen ? "grid" : "hidden"} gap-1 lg:grid`}
          >
            {groups.map(({ group, endpoints }) => (
              <a
                key={group}
                href={`#${sectionId(group)}`}
                aria-current={active === group ? "location" : undefined}
                onClick={() => {
                  setCurrent(group);
                  setMenuOpen(false);
                }}
                className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 text-sm hover:bg-secondary aria-[current=location]:bg-action-subtle aria-[current=location]:font-semibold focus-visible:outline-2 focus-visible:outline-ring"
              >
                {group}
                <span className="text-xs font-normal tabular-nums text-muted-foreground">
                  {endpoints.length}
                </span>
              </a>
            ))}
          </div>
        </nav>
        <div className="min-w-0 space-y-8">
          <label className="block">
            <span className="sr-only">Search API endpoints</span>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setMenuOpen(false);
              }}
              placeholder="Search endpoints…"
              className="min-h-11 w-full rounded-xl border border-border bg-card px-4 text-sm focus-visible:outline-2 focus-visible:outline-ring"
            />
          </label>
          <output
            className={
              count ? "sr-only" : "block text-sm text-muted-foreground"
            }
          >
            {count ? `${count} endpoints` : "No matching endpoints"}
          </output>
          {groups.map(({ group, endpoints }) => (
            <section
              id={sectionId(group)}
              data-api-group={group}
              tabIndex={-1}
              key={group}
              className="scroll-mt-2 space-y-2"
            >
              <h2 className="mb-3 flex items-baseline gap-2 text-xl font-semibold">
                {group}
                <span className="text-sm font-normal tabular-nums text-muted-foreground">
                  {endpoints.length}
                </span>
              </h2>
              {endpoints.map((endpoint) => (
                <EndpointRow
                  key={endpoint.path}
                  endpoint={endpoint}
                  baseUrl={baseUrl}
                />
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
