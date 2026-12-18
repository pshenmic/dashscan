import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const examples = [
  "Hashrate over 7 days",
  "DAO budget",
  "Largest of the last 100 blocks",
  "Compare masternodes in Germany and France",
];

const address = /^[X7y8][1-9A-HJ-NP-Za-km-z]{25,33}$/;
const tx = /^[a-f0-9]{64}$/i;

export function identifierTool(text: string): Tool | undefined {
  const parts = text.split(/\s+/);
  if (parts.length !== 2) return;
  const [name, id] = parts;
  if (/^(balance|баланс|utxo)$/iu.test(name) && address.test(id))
    return { name: "address", id, outputs: name.toLowerCase() === "utxo" };
  if (/^(tx|transaction|транзакция)$/iu.test(name) && tx.test(id))
    return { name: "transaction", id: id.toLowerCase() };
}

export function isQuestion(text: string) {
  if (identifierTool(text)) return true;
  if (
    !text ||
    text.length > 300 ||
    /[\r\n]|[a-z0-9]{26,}|sk-or-|seed phrase|private key|mnemonic|приватн|сид.фраз/iu.test(
      text,
    )
  )
    return false;
  if (/(?:\b[a-z]+\s+){11}[a-z]+\b/i.test(text)) return false;
  return (
    text === "?" ||
    (/\p{L}/u.test(text) &&
      (/\s|\?/u.test(text) ||
        /^(dash|instantSend|chainlocks?|coinjoin|utxo|masternodes?|evonodes?|hashrate|tps|mempool|мастернод\S*|хешрейт|хешрэйт|хэшрейт|мемпул)$/iu.test(
          text,
        )))
  );
}

export const metrics = z.enum([
  "enabled",
  "registered",
  "regular",
  "evo",
  "enabledRegular",
  "enabledEvo",
  "network",
  "blockCount",
  "transactionCount",
  "transactions24h",
  "hashrate",
  "height",
  "tps",
  "mempool",
  "difficulty",
  "latest",
  "largest",
  "budget",
  "peers",
  "scope",
  "unavailable",
]);
export type Metric = z.infer<typeof metrics>;

export const tools = {
  lookup: z.strictObject({ metric: metrics }),
  masternodes: z.strictObject({
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    status: z.enum(["enabled", "registered"]),
    type: z.enum(["Regular", "Evo", "all"]),
  }),
  history: z.strictObject({
    metric: z.enum([
      "hashRate",
      "difficulty",
      "transactionsPerSecond",
      "utxoCount",
      "peers",
    ]),
    days: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)]),
    previous: z.boolean(),
  }),
  block: z.strictObject({ height: z.number().int().min(1).max(99999999) }),
};

const tool = z.discriminatedUnion("name", [
  tools.lookup.extend({ name: z.literal("lookup") }),
  tools.masternodes.extend({ name: z.literal("masternodes") }),
  tools.history.extend({ name: z.literal("history") }),
  tools.block.extend({ name: z.literal("block") }),
  z.strictObject({
    name: z.literal("address"),
    id: z.string().regex(address),
    outputs: z.boolean(),
  }),
  z.strictObject({ name: z.literal("transaction"), id: z.string().regex(tx) }),
]);

export type Tool = z.infer<typeof tool>;
export type ResultCard = {
  title: string;
  value: string;
  details: string[][];
  path: string;
  action: string;
  series?: { date: string; value: number | null; label: string }[];
  comparison?: { unit: string; value: number; worldwide: boolean };
};

export function countTool(question: string): Metric | undefined {
  const text = question
    .toLowerCase()
    .replace(/[?.!]+$/u, "")
    .trim();
  const match = text.match(
    /^(?:(?:а )?сколько|количество|how many|(?:what is the )?total(?: number of)?)\s+(?:(?:всего|сейчас|в сети|в блокчейне|total|indexed|dash)\s+)*(блоков|блков|blocks|транзакций|transactions|txs)(?:\s+(.+))?$/u,
  );
  if (!match) return;
  const blocks = /^(бл|block)/u.test(match[1]);
  const scope = match[2] ?? "";
  if (!blocks) {
    if (/^(в секунду|per second)$/u.test(scope)) return "tps";
    if (/^(в мемпуле|in (the )?mempool)$/u.test(scope)) return "mempool";
    if (
      /^(за (последние )?(сутки|24 часа)|in the last 24 hours|24h)$/u.test(
        scope,
      )
    )
      return "transactions24h";
  }
  if (
    scope &&
    !/^(?:всего|сейчас|за всю историю|в (?:сети|блокчейне|цепочке)(?: dash)?|(?:are there )?in (?:the )?(?:dash )?(?:network|blockchain|chain)|are there|in total|all time)$/u.test(
      scope,
    )
  )
    return;
  return blocks ? "blockCount" : "transactionCount";
}

export function localTool(text: string): Metric {
  if (
    /^(что такое|объясни|как работает|what (is|are)|explain|how does)/iu.test(
      text,
    ) &&
    !/how many|сколько|current|сейчас|largest|latest|последн/iu.test(text)
  )
    return "unavailable";
  if (
    /блок|block/iu.test(text) &&
    /largest|biggest|heaviest|тяж|крупн|больш/iu.test(text)
  )
    return /\b100\b/u.test(text) && !/истори|all.time|ever/iu.test(text)
      ? "largest"
      : "scope";
  if (
    /истори|yesterday|вчера|last week|прошл|дней|days|за год|неактив|disabled|banned|онлайн|online/iu.test(
      text,
    )
  )
    return "unavailable";
  const enabled = /актив|включ|enabled/iu.test(text);
  if (/evonode|эвоно|эвод|эво-|эво /iu.test(text))
    return enabled ? "enabledEvo" : "evo";
  if (/мастернод|мастер-нод|masternode/iu.test(text)) {
    if (/regular|обычн/iu.test(text))
      return enabled ? "enabledRegular" : "regular";
    return enabled ? "enabled" : "registered";
  }
  if (/latest block|последн\S* блок/iu.test(text)) return "latest";
  if (/hash ?rate|х[эе]шр[еэ]йт/iu.test(text)) return "hashrate";
  if (/mempool|мемпул/iu.test(text)) return "mempool";
  if (/tps|в секунду/iu.test(text)) return "tps";
  if (/height|высот/iu.test(text)) return "height";
  if (/difficulty|сложност/iu.test(text)) return "difficulty";
  if (/network stats|статистик\S* сети/iu.test(text)) return "network";
  return "unavailable";
}

const countryCodes = new Map<string, string>();
function countryCode(name: string) {
  if (!countryCodes.size) {
    const names = new Intl.DisplayNames("en", {
      type: "region",
      fallback: "none",
    });
    for (let index = 0; index < 26 * 26; index++) {
      const code = String.fromCharCode(
        65 + Math.floor(index / 26),
        65 + (index % 26),
      );
      const label = names.of(code);
      if (label && code !== "ZZ") {
        const canonical = new Intl.Locale(`en-${code}`).region ?? code;
        countryCodes.set(label.toLowerCase(), canonical);
        countryCodes.set(code.toLowerCase(), canonical);
      }
    }
  }
  return countryCodes.get(name);
}

export function offlinePlan(question: string, previous: Tool[] = []): Tool[] {
  const text = question
    .toLowerCase()
    .replace(/[?.!]+$/, "")
    .trim();
  const prior = previous[0];
  if (
    prior?.name === "history" &&
    /^(а |and )?(сложность|difficulty|hashrate|хешрейт|хэшрейт)$/u.test(text)
  )
    return [
      {
        ...prior,
        metric: /сложность|difficulty/u.test(text) ? "difficulty" : "hashRate",
      },
    ];
  const period = text.match(
    /^(hashrate|х[эе]шрейт|difficulty|сложность|tps) (?:over|за|for) (7|14|30|90) (?:days|дней)$/u,
  );
  if (period)
    return [
      {
        name: "history",
        ...tools.history.parse({
          metric:
            period[1] === "tps"
              ? "transactionsPerSecond"
              : /difficulty|сложность/u.test(period[1])
                ? "difficulty"
                : "hashRate",
          days: Number(period[2]),
          previous: false,
        }),
      },
    ];
  if (/^(dao budget|бюджет dao|бюджет дао)$/u.test(text))
    return [{ name: "lookup", metric: "budget" }];
  const block = text.match(/^(?:block|блок) #?(\d{1,8})$/u);
  if (block && Number(block[1]))
    return [{ name: "block", height: Number(block[1]) }];
  const region = text.match(
    /^(?:compare |how many )?(enabled )?masternodes in (.+)$/u,
  );
  if (region) {
    const codes = [...new Set(region[2].split(" and ").map(countryCode))];
    if (codes.includes(undefined) || codes.length > 3) return [];
    return codes.map((country) => ({
      name: "masternodes",
      country,
      type: "all",
      status: region[1] ? "enabled" : "registered",
    }));
  }
  if (
    !/^(?:сколько |how many |show |current |какой |какая )?(?:активных |enabled |regular |обычных )?(?:мастернод[аы]?|masternodes?|эвонод[аы]?|evonodes?|network stats|статистика сети|х[еэ]шрейт|hashrate|tps|мемпул|mempool|difficulty|сложность|последний блок|latest block|height|высота)(?: в сети| are enabled| сети)?$/u.test(
      text,
    ) &&
    text !== examples[2].toLowerCase()
  )
    return [];
  const metric = localTool(text);
  return metric === "unavailable" ? [] : [{ name: "lookup", metric }];
}

export const ask = createServerFn({ method: "POST" })
  .inputValidator(tool)
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { execute } = await import("./ask.server");
    return execute(data, getRequest().signal);
  });
