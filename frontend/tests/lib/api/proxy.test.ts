import { describe, expect, it } from "vitest";
import { apiPath } from "@/server/api-path";

describe("API proxy routing", () => {
  it.each(["/api", "/api/", "/api//", "/apis/status"])(
    "leaves %s to the frontend",
    (path) => {
      expect(apiPath.test(path)).toBe(false);
    },
  );

  it.each(["status", "blocks", "transactions/mempool"])(
    "forwards /api/%s without the prefix",
    (path) => {
      expect(apiPath.exec(`/api/${path}`)?.[1]).toBe(path);
    },
  );
});
