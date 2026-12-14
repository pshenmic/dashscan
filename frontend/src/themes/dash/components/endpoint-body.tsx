import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Endpoint } from "@/lib/api/reference";
import { exampleFor } from "@/lib/api/reference-examples";
import { parameterDescription, statusRows } from "@/lib/api/reference-fields";
import { defaultNetwork } from "@/lib/store";
import { CopyButton } from "./copy-button";
import { JsonHighlight } from "./json-highlight";

function ReferenceTable({
  title,
  columns,
  rows,
  statusCodes = false,
}: {
  title: string;
  columns: [string, string];
  rows: string[][];
  statusCodes?: boolean;
}) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="mb-2 text-left font-semibold">{title}</caption>
      <thead className="bg-secondary text-muted-foreground">
        <tr>
          {columns.map((column) => (
            <th scope="col" key={column} className="px-3 py-2">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([key, description]) => (
          <tr key={key} className="border-b border-border">
            <th
              scope="row"
              className="px-3 py-2 align-top font-mono font-medium"
            >
              {statusCodes ? (
                <span
                  className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${key.startsWith("2") ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
                >
                  {key}
                </span>
              ) : (
                key
              )}
            </th>
            <td className="px-3 py-2">{description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function EndpointBody({
  endpoint,
  baseUrl,
  highlight,
}: {
  endpoint: Endpoint;
  baseUrl: string;
  highlight: boolean;
}) {
  const { path, method, params } = endpoint;
  const sample = exampleFor(defaultNetwork, path);
  const target = sample.target;
  const payload = sample.body ? JSON.stringify(sample.body) : undefined;
  const pathParams = [...path.matchAll(/:(\w+)/g)].map(([, name]) => name);
  const [format, setFormat] = useState<"HTTP" | "cURL">("HTTP");
  const [expanded, setExpanded] = useState(false);
  const url = baseUrl.replace(/\/$/, "") + target;
  const accept = "Accept: text/event-stream";
  const headers = sample.event
    ? `\n${accept}`
    : payload
      ? `\nContent-Type: application/json\n\n${payload}`
      : "";
  const options = sample.event
    ? `-N -H '${accept}' `
    : payload
      ? `--json '${payload}' `
      : "";
  const request =
    format === "HTTP"
      ? `${method} ${target}${headers}`
      : `curl ${options}'${url}'`;
  const response = sample.event
    ? `event: ${sample.event}\ndata: ${JSON.stringify(sample.response)}\n\n`
    : JSON.stringify(sample.response, null, 2);
  const lines = response.split("\n");
  const preview =
    lines.length > 9 ? `${lines.slice(0, 9).join("\n")}\n…` : response;
  return (
    <div className="space-y-5 border-t border-border p-4 text-sm">
      {pathParams.length > 0 && (
        <ReferenceTable
          title="Path parameters"
          columns={["Parameter", "Description"]}
          rows={pathParams.map((name) => [
            name,
            parameterDescription(path, name),
          ])}
        />
      )}
      {params.length > 0 && (
        <ReferenceTable
          title={method === "POST" ? "JSON body" : "Query parameters"}
          columns={["Parameter", "Description"]}
          rows={params.map((name) => [name, parameterDescription(path, name)])}
        />
      )}
      <section className="group space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="mr-auto font-semibold">Request</h3>
          {(["HTTP", "cURL"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={format === option}
              onClick={() => setFormat(option)}
              className="rounded-lg px-3 py-2 aria-pressed:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
            >
              {option}
            </button>
          ))}
          <CopyButton value={request} label="Copy request" />
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-lg bg-secondary p-3">
          <code>{request}</code>
        </pre>
      </section>
      <section className="group space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="mr-auto font-semibold">Response example</h3>
          <span className="text-muted-foreground">
            {sample.network} {sample.illustrative ? "example" : "snapshot"}
            {sample.excerpt ? " · excerpt" : ""}
          </span>
          <CopyButton value={response} label="Copy response" />
        </div>
        <div className="space-y-2 has-[details[open]]:[&>pre]:hidden">
          <pre className="whitespace-pre-wrap break-all rounded-lg bg-secondary p-3">
            {highlight && !sample.event ? (
              <JsonHighlight text={preview} />
            ) : (
              <code>{preview}</code>
            )}
          </pre>
          {lines.length > 9 && (
            <details
              className="group/sample"
              onToggle={(event) => setExpanded(event.currentTarget.open)}
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-lg bg-secondary px-3 text-sm font-semibold hover:bg-action-subtle focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span className="group-open/sample:hidden">
                  {sample.excerpt ? "View full example" : "View full response"}
                </span>
                <span className="hidden group-open/sample:inline">
                  Show less
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 motion-safe:transition-transform group-open/sample:rotate-180"
                />
              </summary>
              <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-secondary p-3">
                {highlight && expanded ? (
                  <JsonHighlight text={response} />
                ) : (
                  <code>{response}</code>
                )}
              </pre>
            </details>
          )}
        </div>
        {sample.event && (
          <p className="text-muted-foreground">
            Subscribe before the lock arrives. The stream closes after one
            islock event and does not replay past locks.
          </p>
        )}
        {path === "/blocks" && (
          <p className="text-muted-foreground">
            For unfiltered lists, pagination.total is an estimate. Empty pages
            return −1.
          </p>
        )}
        {path === "/supply" && (
          <p className="text-muted-foreground">
            totalSupply is a string in duffs (100 million duffs = 1 DASH).
          </p>
        )}
        {path === "/xpub/transactions" && (
          <p className="text-muted-foreground">
            Pass pagination.nextCursor as cursor for the next request. A null
            cursor means this is the last page.
          </p>
        )}
      </section>
      <ReferenceTable
        title="Status codes"
        statusCodes
        columns={["Status", "Meaning"]}
        rows={statusRows(endpoint)}
      />
    </div>
  );
}
