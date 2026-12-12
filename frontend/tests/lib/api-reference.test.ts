import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { apiGroups } from "@/lib/api/reference";
import { exampleFor } from "@/lib/api/reference-examples";
import { parameterDescription, statusRows } from "@/lib/api/reference-fields";

it("documents each registered HTTP method and path exactly once", () => {
  const routes = readFileSync(new URL("../../../api/src/routes.ts", import.meta.url), "utf8");
  const registered = Array.from(routes.matchAll(/path:\s*'([^']+)',\s*method:\s*'([^']+)'/g),
    ([, path, method]) => `${method.toUpperCase()} ${path}`);
  const documented = Object.values(apiGroups).flat().map(({method, path}) => `${method} ${path}`);
  expect(documented.sort()).toEqual(registered.sort());
});

it("documents inputs, requests and success examples on both networks", () => {
  for (const endpoint of Object.values(apiGroups).flat()) {
    for (const name of [...endpoint.params, ...Array.from(endpoint.path.matchAll(/:(\w+)/g), ([, name]) => name)]) {
      expect(parameterDescription(endpoint.path, name)).toBeTruthy();
    }
    expect(statusRows(endpoint).map(([code]) => code)).toContain("200");
    for (const network of ["mainnet", "testnet"] as const) {
      const sample = exampleFor(network, endpoint.path);
      expect(sample.target).not.toMatch(/:\w+|<[^>]+>/);
      expect(sample.response).toBeDefined();
      expect(Boolean(sample.body)).toBe(endpoint.method === "POST");
    }
  }
});
