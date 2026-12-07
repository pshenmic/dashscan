import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { apiGroups } from "@/lib/api/reference";

it("documents each registered HTTP method and path exactly once", () => {
  const routes = readFileSync(new URL("../../../api/src/routes.ts", import.meta.url), "utf8");
  const registered = Array.from(routes.matchAll(/path:\s*'([^']+)',\s*method:\s*'([^']+)'/g),
    ([, path, method]) => `${method.toUpperCase()} ${path}`);
  const documented = Object.values(apiGroups).flat().map(({method, path}) => `${method} ${path}`);
  expect(documented.sort()).toEqual(registered.sort());
});
