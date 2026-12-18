import { afterEach, describe, it, expect, vi } from "vitest";
import { execute } from "@/lib/ask.server";
import { ask } from "@/lib/ask";
import { connect, disconnect, respond, RouterError } from "@/lib/openrouter";

vi.mock("@/lib/ask", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ask")>()),
  ask: vi.fn(),
}));
const signal = new AbortController().signal;
afterEach(() => {
  disconnect();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("DashScan tools", () => {
  it("retains the country, type and status filters", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ pagination: { total: 42 } }));
    vi.stubGlobal("fetch", fetcher);
    const card = await execute({
      name: "masternodes",
      country: "DE",
      type: "Evo",
      status: "enabled",
    });
    expect(card?.value).toBe("42");
    expect(Object.fromEntries(fetcher.mock.calls[0][0].searchParams)).toEqual({
      country: "DE",
      type: "Evo",
      status: "ENABLED",
      limit: "1",
    });
  });
  it("does not turn a missing interval into zero or a false decline", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-18T10:00:00Z"));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json([
          {
            timestamp: "2026-12-11T00:00:00.000Z",
            data: { hashRate: "2000" },
          },
        ]),
      ),
    );
    const card = await execute({
      name: "history",
      days: 7,
      metric: "hashRate",
      previous: false,
    });
    expect(card?.series).toHaveLength(7);
    expect(card?.series?.[0].value).toBe(2000);
    expect(card?.series?.[1].value).toBeNull();
    expect(card?.details.flat()).not.toContain("Change");
  });
  it("distinguishes height and count", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ latestHeight: 42 })),
    );
    expect((await execute({ name: "lookup", metric: "height" }))?.value).toBe(
      "#42",
    );
    expect(
      (await execute({ name: "lookup", metric: "blockCount" }))?.value,
    ).toBe("43");
  });
});

const call = (id: string, name = "lookup", args = { metric: "tps" }) => ({
  id,
  type: "function",
  function: { name, arguments: JSON.stringify(args) },
});
async function setup(message: unknown) {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: {} }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }));
  vi.stubGlobal("fetch", fetcher);
  await connect("sk-or-" + "x".repeat(25), signal);
  return fetcher;
}

describe("Ask AI orchestration", () => {
  it.each(
    [
      [call("one", "shell")],
      [call("one", "lookup", { metric: "unsupported" })],
      [call("one"), call("one")],
      [call("one"), call("two"), call("three"), call("four")],
    ].map((calls) => ({ calls })),
  )("rejects invalid plans before executing any call", async ({ calls }) => {
    await setup({ tool_calls: calls });
    await expect(
      respond("Compare network stats", [], signal, vi.fn()),
    ).rejects.toThrow(RouterError);
    expect(ask).not.toHaveBeenCalled();
  });
  it("links parallel results to their calls and streams the explanation", async () => {
    const fetcher = await setup({
      tool_calls: [call("rate"), call("pool", "lookup", { metric: "mempool" })],
    });
    fetcher.mockResolvedValueOnce(
      new Response(
        'data: {"choices":[{"delta":{"content":"Checked."}}]}\n\ndata: [DONE]\n\n',
      ),
    );
    vi.mocked(ask).mockImplementation(async ({ data }) => ({
      title: data.name,
      value: "5",
      path: "/statistics",
      action: "View",
      details: [],
    }));
    const update = vi.fn();
    await respond("Compare network stats", [], signal, update);
    expect(fetcher).toHaveBeenCalledTimes(3);
    const second = JSON.parse(fetcher.mock.calls[2][1].body);
    expect(second.messages.slice(-2)).toMatchObject([
      { role: "tool", tool_call_id: "rate" },
      { role: "tool", tool_call_id: "pool" },
    ]);
    expect(update).toHaveBeenCalledWith({ text: "Checked." });
  });
  it("does not relay identifiers to OpenRouter or retain them", async () => {
    const fetcher = await setup({});
    vi.mocked(ask).mockResolvedValue(null);
    expect(
      await respond("tx " + "a".repeat(64), [], signal, vi.fn()),
    ).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("stops an aborted lookup", async () => {
    await expect(
      respond("Сколько блоков?", [], AbortSignal.abort(), vi.fn()),
    ).rejects.toThrow();
    expect(ask).not.toHaveBeenCalled();
  });
  it("does not display invented totals from plain model text", async () => {
    await setup({ content: "There are 999999 peers." });
    const update = vi.fn();
    await respond("How many peers?", [], signal, update);
    expect(JSON.stringify(update.mock.calls)).not.toContain("999999");
  });
});
