import { EventSourceParserStream } from "eventsource-parser/stream";
import { z } from "zod";
import {
  ask,
  countTool,
  identifierTool,
  isQuestion,
  localTool,
  offlinePlan,
  type ResultCard,
  type Tool,
  tools,
} from "./ask";

let apiKey = "";

export function hasKey() {
  return Boolean(apiKey);
}

export function disconnect() {
  apiKey = "";
}

export class RouterError extends Error {}

async function request(
  path: string,
  key: string,
  signal: AbortSignal,
  body?: object,
) {
  let response: Response;
  try {
    response = await fetch(`https://openrouter.ai/api/v1/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      referrerPolicy: "no-referrer",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new RouterError("Could not reach OpenRouter. Check your connection.");
  }
  if (!response.ok) {
    const errors: Record<number, string> = {
      401: "Invalid OpenRouter key. Check your key in settings.",
      402: "OpenRouter credit or key limit reached.",
      403: "OpenRouter denied access. Check your key permissions.",
      429: "OpenRouter rate limit reached. Try again later.",
    };
    throw new RouterError(
      errors[response.status] ?? "OpenRouter is unavailable. Try again later.",
    );
  }
  return response;
}

export async function connect(key: string, signal: AbortSignal) {
  if (!/^sk-or-[a-zA-Z0-9_-]{20,}$/.test(key))
    throw new RouterError("Enter an OpenRouter API key.");
  const result = await (await request("key", key, signal)).json();
  if (!result?.data) throw new RouterError("Could not verify this key.");
  if (!signal.aborted) apiKey = key;
}

const model = {
  model: "deepseek/deepseek-v4.1-flash",
  reasoning: { enabled: false },
  max_tokens: 450,
};
const descriptions: Record<keyof typeof tools, string> = {
  lookup:
    "Current DashScan figures. blockCount includes genesis; height is latest indexed height. transactionCount = estimated total, transactions24h = last day, tps = rate. largest means largest by bytes among latest 100 only. budget = DAO cycle summary. peers = indexed, not reachable.",
  masternodes:
    "Count masternodes. Optional ISO alpha-2 country. Enabled is a network status, not reachability. Omit country for worldwide. Use separate calls for comparisons.",
  history:
    "Daily network series for complete UTC days. previous=true selects the preceding equal window. Use two calls to compare windows.",
  block:
    "Look up a specific block by height, including transaction count and size.",
};
const definitions = Object.entries(tools).map(([name, schema]) => ({
  type: "function",
  function: {
    name,
    description: descriptions[name as keyof typeof tools],
    parameters: z.toJSONSchema(schema, { target: "draft-7" }),
  },
}));

const callsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(200),
      type: z.literal("function"),
      function: z.object({
        name: z.enum(["lookup", "history", "masternodes", "block"]),
        arguments: z.string().max(512),
      }),
    }),
  )
  .min(1)
  .max(3);
export type Turn = { question: string; tools: Tool[] };
export type Update = {
  cards?: ResultCard[];
  text?: string;
  stage?: string;
  error?: string;
  scope?: boolean;
};
const instructions =
  "You are the DashScan explorer. Use tools for data, at most three calls, preserving every filter and time window. Reuse previous arguments only for follow-ups. For unsupported questions call lookup unavailable. Never substitute global totals for filters, rates for counts or last 100 for all time. Only answer directly for conceptual Dash questions, in the user's language. Never request secrets. No advice, URLs or markdown. Keep replies under three short sentences. When given tool results explain the comparison or trend qualitatively without digits, quantities, predictions or unsupported causes. The app displays exact values.";

function parseCalls(raw: unknown) {
  try {
    const calls = callsSchema.parse(raw);
    if (new Set(calls.map((call) => call.id)).size !== calls.length)
      throw Error();
    const plan = calls.map((call) => {
      const { name, arguments: args } = call.function;
      const parsed = tools[name].parse(JSON.parse(args));
      return { call, tool: { ...parsed, name } as Tool };
    });
    if (
      new Set(plan.map((item) => JSON.stringify(item.tool))).size !==
      plan.length
    )
      throw Error();
    return plan;
  } catch {
    throw new RouterError(
      "Invalid tool request. Try a more specific question.",
    );
  }
}

async function explain(
  messages: unknown[],
  signal: AbortSignal,
  update: (value: Update) => void,
) {
  const response = await request("chat/completions", apiKey, signal, {
    ...model,
    messages,
    stream: true,
    max_tokens: 180,
  });
  if (!response.body) throw new RouterError("No explanation received.");
  const reader = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
    .getReader();
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done || value.data === "[DONE]") break;
      const event = JSON.parse(value.data);
      if (event.error) throw new RouterError("Explanation interrupted.");
      text += event.choices?.[0]?.delta?.content ?? "";
      if (/\p{N}|https?:|sk-or-/iu.test(text) || text.length > 900) {
        update({ text: "" });
        return;
      }
      update({ text });
    }
  } finally {
    await reader.cancel();
  }
}

export async function respond(
  question: string,
  history: Turn[],
  signal: AbortSignal,
  update: (value: Update) => void,
): Promise<Turn | undefined> {
  const russian = /[а-яё]/iu.test(question);
  const local = identifierTool(question);
  if (!isQuestion(question)) return;
  const count = countTool(question);
  const fallback = localTool(question);
  const unavailable = (): undefined => {
    update({
      text: russian
        ? "Этот запрос недоступен. Уточните показатель или период."
        : "No matching data. Try another metric or time range.",
    });
  };
  const scope = (): undefined => {
    update({
      scope: true,
      text: russian
        ? "Рекорд за всю историю недоступен. Сравнить последние 100 блоков по размеру?"
        : "All-time record unavailable. Compare the latest 100 blocks by size?",
    });
  };
  if (fallback === "scope" && !local) return scope();
  const messages: unknown[] = [
    { role: "system", content: instructions },
    ...history.slice(-3).flatMap((turn) => [
      { role: "user", content: turn.question },
      { role: "assistant", content: JSON.stringify(turn.tools) },
    ]),
    { role: "user", content: question },
  ];
  let plan: Tool[];
  let calls: ReturnType<typeof parseCalls> = [];
  if (local) plan = [local];
  else if (count) plan = [{ name: "lookup", metric: count }];
  else if (!hasKey()) {
    plan = offlinePlan(question, history.at(-1)?.tools);
    if (!plan.length) {
      update({
        text: russian
          ? "Подключите OpenRouter для свободных вопросов или выберите пример."
          : "Connect OpenRouter for open-ended questions or choose an example.",
      });
      return;
    }
  } else {
    update({ stage: "Choosing data sources…" });
    const response = await request("chat/completions", apiKey, signal, {
      ...model,
      messages,
      tools: definitions,
      tool_choice: "auto",
    });
    const message = (await response.json()).choices?.[0]?.message;
    if (!message?.tool_calls?.length) {
      const text = message?.content;
      if (
        typeof text === "string" &&
        text.trim() &&
        /^(что такое|объясни|как работает|what (is|are)|explain|how does)/iu.test(
          question,
        ) &&
        !/\p{N}|https?:|sk-or-/iu.test(text)
      ) {
        update({ text: text.slice(0, 900) });
        return { question, tools: [] };
      }
      return unavailable();
    }
    calls = parseCalls(message.tool_calls);
    plan = calls.map((item) => item.tool);
  }
  if (
    plan.some(
      (tool) =>
        tool.name === "lookup" &&
        (tool.metric === "scope" ||
          (tool.metric === "largest" && fallback !== "largest")),
    )
  )
    return scope();
  if (
    plan.some((tool) => tool.name === "lookup" && tool.metric === "unavailable")
  )
    return unavailable();
  signal.throwIfAborted();
  update({ stage: "Reading DashScan…" });
  const results: (ResultCard | null)[] = plan.map(() => null);
  const visible = () =>
    results.filter((result): result is ResultCard => result !== null);
  const outcomes = await Promise.allSettled(
    plan.map(async (tool, index) => {
      const card = await ask({ data: tool, signal });
      signal.throwIfAborted();
      results[index] = card;
      if (card) update({ cards: visible() });
    }),
  );
  signal.throwIfAborted();
  if (outcomes.some((item) => item.status === "rejected"))
    throw new RouterError("Some DashScan data could not be loaded.");
  if (results.includes(null)) return unavailable();
  if (calls.length && (calls.length > 1 || plan[0].name === "history")) {
    update({ stage: "Comparing results…" });
    messages.push({
      role: "assistant",
      content: null,
      tool_calls: calls.map((item) => item.call),
    });
    calls.forEach(({ call }, index) => {
      const card = results[index];
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify({
          title: card?.title,
          value: card?.value,
          details: card?.details,
          points: card?.series?.map((point) => point.value),
        }),
      });
    });
    try {
      await explain(messages, signal, update);
    } catch {
      signal.throwIfAborted();
      update({
        text: "",
        error: "Data loaded, but the AI explanation was unavailable.",
      });
    }
  }
  if (!local) return { question, tools: plan };
}
