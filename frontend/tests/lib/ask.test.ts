import { describe, expect, it } from "vitest";
import {
  countTool,
  examples,
  identifierTool,
  isQuestion,
  localTool,
  offlinePlan,
  tools,
} from "@/lib/ask";

describe("Ask AI", () => {
  it("uses canonical country codes even for historical aliases", () => {
    expect(offlinePlan("Compare masternodes in Germany and France")).toMatchObject([
      { country: "DE" },
      { country: "FR" },
    ]);
    expect(offlinePlan("Masternodes in FX")).toMatchObject([{ country: "FR" }]);
  });
  it.each(examples)(
    "can run the suggested query without a key: %s",
    (question) => {
      expect(offlinePlan(question).length).toBeGreaterThan(0);
    },
  );
  it("supports regional queries beyond the examples", () => {
    expect(offlinePlan("How many enabled masternodes in Canada?")).toEqual([
      { name: "masternodes", country: "CA", status: "enabled", type: "all" },
    ]);
  });
  it.each([
    "Сколько мастернод в Германии?",
    "How many blocks last week?",
    "How many enabled masternodes in Atlantis?",
    "TPS yesterday",
    "Hashrate over 100 days",
    "Сколько эвонод было вчера?",
  ])("does not replace filters with global figures: %s", (question) => {
    expect(offlinePlan(question)).toEqual([]);
  });
  it.each([7, 14, 30, 90])("keeps the previous window of %i days", (days) => {
    const prior = offlinePlan(`Хешрейт за ${days} дней`);
    expect(offlinePlan("А сложность?", prior)).toEqual([
      { name: "history", metric: "difficulty", days, previous: false },
    ]);
  });
  it.each(["US/../", "de", "Germany", "DE&limit=5", ""])(
    "rejects malformed countries: %s",
    (country) => {
      expect(
        tools.masternodes.safeParse({ country, status: "enabled", type: "all" })
          .success,
      ).toBe(false);
    },
  );
  it("only accepts explicit public identifier commands", () => {
    const hash = "a".repeat(64);
    expect(identifierTool("tx " + hash)).toEqual({
      name: "transaction",
      id: hash,
    });
    expect(isQuestion("tell me about " + hash)).toBe(false);
    expect(
      identifierTool("balance XjszN1jZJthEoaQDhGthRkaHL9AqaG3Vzw")?.name,
    ).toBe("address");
  });
  it.each([
    ["Сколько блоков в сети?", "blockCount"],
    ["Сколько всего блоков?", "blockCount"],
    ["How many blocks are there?", "blockCount"],
    ["Сколько транзакций?", "transactionCount"],
    ["А сколько транзакций за всю историю?", "transactionCount"],
    ["How many transactions in the last 24 hours?", "transactions24h"],
    ["Сколько транзакций за сутки?", "transactions24h"],
    ["Сколько транзакций в секунду?", "tps"],
    ["Сколько транзакций в мемпуле?", "mempool"],
    ["Сколько транзакций в блоке 123?", undefined],
    ["Сколько блоков за неделю?", undefined],
  ])("distinguishes counts and rates: %s", (text, metric) => {
    expect(countTool(text)).toBe(metric);
  });

  it.each([
    ["Сколько мастернод в сети?", "registered"],
    ["Сколько активных эвонод?", "enabledEvo"],
    ["How many masternodes are enabled?", "enabled"],
    ["Что такое мастернода?", "unavailable"],
    ["Сколько было вчера в мемпуле?", "unavailable"],
    ["Largest of the last 100 blocks", "largest"],
    ["Как посмотреть самый тяжёлый блок за всю историю?", "scope"],
    ["Current TPS?", "tps"],
  ])("routes %s", (text, metric) => {
    expect(isQuestion(text)).toBe(true);
    expect(localTool(text)).toBe(metric);
  });

  it("does not offer to forward identifiers or likely credentials", () => {
    for (const text of [
      "2590768",
      "a".repeat(64),
      "My private key",
      "check sk-or-not-a-real-key",
      "word ".repeat(12).trim(),
    ])
      expect(isQuestion(text)).toBe(false);
  });
});
