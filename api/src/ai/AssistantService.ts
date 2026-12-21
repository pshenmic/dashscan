import OpenAI from 'openai';
import DocsService from '../services/DocsService';
import { searchDocs, DocsContext } from './tools/docs';
import { createChart, ToolResult } from './tools/charts';
import { CHAT_PROMPT, DOCS_PROMPT, MODERATION_PROMPT, REFUSAL_PROMPT, TRUNCATION_PROMPT } from './prompts';
import { OPENAI_API_KEY, OPENAI_BASE_URL, AI_SEARCH_MODEL, AI_SEARCH_MAX_ROUNDS, AI_SEARCH_MAX_TOKENS } from '../constants';

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

const tool = (name: string, { description, properties, required }: any) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, ...(required ? { required } : {}) },
  },
});

const SEARCH_DOCS = tool('search_docs', searchDocs);
const CREATE_CHART = tool('create_chart', createChart);
const DOCS_TOOLS = [SEARCH_DOCS, CREATE_CHART];

export default class AssistantService {
  private docsService: DocsService;
  private client: OpenAI | null = null;

  constructor(docsService: DocsService) {
    this.docsService = docsService;
  }

  getClient(): OpenAI {
    if (!this.client) {
      if (!OPENAI_API_KEY || !OPENAI_BASE_URL) {
        throw new Error('Assistant is not configured: set OPENAI_API_KEY and OPENAI_BASE_URL');
      }
      this.client = new OpenAI({ apiKey: OPENAI_API_KEY, baseURL: OPENAI_BASE_URL, timeout: 60000, maxRetries: 1 });
    }
    return this.client;
  }

  private async moderate(client: OpenAI, query: string): Promise<string> {
    const completion = await client.chat.completions.create({
      model: AI_SEARCH_MODEL,
      messages: [{ role: 'system', content: MODERATION_PROMPT }, { role: 'user', content: query }],
      max_tokens: 8,
      enable_thinking: false,
    } as any);

    return completion.choices[0].message.content?.trim().toLowerCase();
  }

  async search(query: string, history: HistoryMessage[] = []): Promise<string> {
    const client = this.getClient();
    const mode = await this.moderate(client, query);

    let prompt: string;
    if (mode === 'docs') {
      prompt = DOCS_PROMPT;
    } else if (mode === 'chat') {
      prompt = CHAT_PROMPT;
    } else {
      // Unknown moderation decisions have the same limited context as a refusal.
      prompt = REFUSAL_PROMPT;
      history = [];
    }

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: prompt },
      ...history,
      { role: 'user', content: query },
    ];

    const docs = new DocsContext();
    // Chart inputs are scoped to this request. History is client-supplied.
    // Data tools populate results; create_chart reads them by source.
    const results = new Map<string, ToolResult>();
    const charts = new Set<string>();
    let lastError: string | null = null;

    for (let round = 0; round < AI_SEARCH_MAX_ROUNDS; round++) {
      let tools = mode === 'docs' ? DOCS_TOOLS : undefined;
      let toolChoice: OpenAI.Chat.ChatCompletionToolChoiceOption | undefined;

      if (mode === 'docs') {
        if (!docs.calls) {
          toolChoice = { type: 'function', function: { name: 'search_docs' } };
        } else if (docs.exhausted) {
          // Searches are exhausted; keep chart composition available.
          tools = [CREATE_CHART];
        }
      }

      const completion = await client.chat.completions.create({
        model: AI_SEARCH_MODEL,
        messages,
        tools,
        tool_choice: toolChoice,
        temperature: 0.2,
        max_tokens: AI_SEARCH_MAX_TOKENS,
        enable_thinking: false,
      } as any);
      const { message, finish_reason: finishReason } = completion.choices[0];

      if (mode === 'docs' && !docs.calls && !message.tool_calls?.length) {
        continue;
      }

      messages.push(message);
      // A truncated reply is not an answer: ask for a shorter one.
      if (finishReason === 'length') {
        messages.push({ role: 'user', content: TRUNCATION_PROMPT });
        continue;
      }
      if (!tools || !message.tool_calls?.length) {
        // A model-written diagram could duplicate a chart or change its values.
        const content = message.content || message.refusal || '';
        const answer = content.replace(/(?:`{3,}|~{3,})[ \t]*mermaid\b[\s\S]*?(?:`{3,}|~{3,}|$)/gi, '');
        if (!charts.size && answer !== content) {
          messages.push({ role: 'user', content: 'Use create_chart for diagrams. If unavailable, give a text answer without Mermaid code.' });
          continue;
        }
        if (!answer && !charts.size) {
          throw new Error('Assistant: empty model response');
        }
        const cited = docs.cite(answer);
        return charts.size ? [cited.trim(), ...charts].filter(Boolean).join('\n\n') : cited;
      }

      // Independent read-only calls: run them concurrently, keep the reply order.
      const calls = await Promise.all(message.tool_calls.map(async ({ id, function: call }) => {
        try {
          // The model may call a tool it was not offered; never execute it.
          if (call.name !== 'search_docs' && call.name !== 'create_chart') {
            throw new Error(`${call.name} is not available; compose the answer from the data already retrieved`);
          }

          const args = JSON.parse(call.arguments);

          if (call.name === 'search_docs') {
            docs.reserve();
            const payload = searchDocs.handler({ docsService: this.docsService }, args);
            return { id, content: docs.excerpts(payload) };
          }

          const chart = await createChart.handler({}, args, results);
          return { id, chart, content: 'Chart attached. Reply with text only.' };
        } catch (e) {
          lastError = e.message; // feed the error back so the model can recover
          return { id, content: `ERROR: ${e.message}` };
        }
      }));

      // Publish charts only after the round, in call order even if they raced.
      for (const { id, chart, content } of calls) {
        if (chart) charts.add(chart);
        messages.push({ role: 'tool', tool_call_id: id, content });
      }
    }

    throw new Error(`Assistant exceeded the round limit${lastError ? `: ${lastError}` : ''}`);
  }
}
