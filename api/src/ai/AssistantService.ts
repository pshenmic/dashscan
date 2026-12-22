import OpenAI from 'openai';
import { Knex } from 'knex';
import Redis from 'ioredis';
import { createHash } from 'crypto';
import BlocksDAO from '../dao/BlocksDAO';
import TransactionsDAO from '../dao/TransactionsDAO';
import AddressesDAO from '../dao/AddressesDAO';
import MasternodesDAO from '../dao/MasternodesDAO';
import SearchDAO from '../dao/SearchDAO';
import AssistantDAO, { QueryTooExpensiveError } from '../dao/AssistantDAO';
import PeersDAO from '../dao/PeersDAO';
import GovernanceDAO from '../dao/GovernanceDAO';
import GeoIPService from '../services/GeoIPService';
import DocsService from '../services/DocsService';
import { DashCoreRPC } from '../dashcoreRPC';
import { Cache } from '../cache';
import { EXPLORER_TOOLS, COMPOSITION_TOOLS, DOCS_TOOLS, DocsContext, runExplorerTool } from './tools';
import { ToolResult } from './tools/charts';
import { buildSystemPrompt, CHAT_PROMPT, DOCS_PROMPT, MODERATION_PROMPT, REFUSAL_PROMPT, TRUNCATION_PROMPT } from './prompts';
import { OPENAI_API_KEY, OPENAI_BASE_URL, AI_SEARCH_MODEL, AI_SEARCH_MAX_ROUNDS, AI_SEARCH_FORCE_ANSWER_ROUND, AI_SEARCH_MAX_TOKENS, AI_SEARCH_CACHE_LIFE_TIME } from '../constants';

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export default class AssistantService {
  blocksDAO: BlocksDAO;
  transactionsDAO: TransactionsDAO;
  addressesDAO: AddressesDAO;
  masternodesDAO: MasternodesDAO;
  searchDAO: SearchDAO;
  assistantDAO: AssistantDAO;
  peersDAO: PeersDAO;
  governanceDAO: GovernanceDAO;
  docsService: DocsService;
  private cache: Cache;
  private client: OpenAI | null = null;
  private composition = new Set(COMPOSITION_TOOLS.map(tool => tool.function.name));

  constructor(knex: Knex, geoIPService: GeoIPService, redis: Redis, dashCoreRPC: DashCoreRPC, cache: Cache) {
    this.blocksDAO = new BlocksDAO(knex);
    this.transactionsDAO = new TransactionsDAO(knex);
    this.addressesDAO = new AddressesDAO(knex);
    this.masternodesDAO = new MasternodesDAO(knex, geoIPService);
    this.searchDAO = new SearchDAO(knex);
    this.assistantDAO = new AssistantDAO(knex);
    this.peersDAO = new PeersDAO(redis, geoIPService);
    this.governanceDAO = new GovernanceDAO(knex, redis, dashCoreRPC, this.masternodesDAO, cache);
    this.docsService = new DocsService();
    this.cache = cache;
  }

  // Data tools reuse the controllers' Redis cache so repeated questions don't
  // re-run heavy queries. Composition tools (docs, charts) are request-scoped
  // and never cached. Errors propagate before anything is cached.
  private cachedTool = async (name: string, args: any, results: Map<string, ToolResult>) => {
    if (this.composition.has(name)) {
      return runExplorerTool(this, name, args, results);
    }

    const key = `assistant:${name}:${createHash('sha256').update(JSON.stringify(args ?? {})).digest('hex')}`;
    const cached = await this.cache.get(key);
    if (cached != null) {
      return cached;
    }

    const payload = await runExplorerTool(this, name, args, results);
    if (payload != null) {
      await this.cache.set(key, payload, AI_SEARCH_CACHE_LIFE_TIME);
    }

    return payload;
  };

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
    if (mode === 'ok') {
      prompt = buildSystemPrompt(await this.assistantDAO.getSchema());
    } else if (mode === 'docs') {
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
    const results = new Map<string, ToolResult>();
    const charts = new Set<string>();
    let lastError: string | null = null;
    // A cost-rejected query ends in a plain "cannot do this", not a retry loop.
    let forceText = false;

    for (let round = 0; round < AI_SEARCH_MAX_ROUNDS; round++) {
      let tools = mode === 'ok' ? EXPLORER_TOOLS : mode === 'docs' ? DOCS_TOOLS : undefined;
      let toolChoice: OpenAI.Chat.ChatCompletionToolChoiceOption | undefined;

      if (mode === 'docs') {
        if (!docs.calls) {
          toolChoice = { type: 'function', function: { name: 'search_docs' } };
        } else if (docs.exhausted) {
          toolChoice = 'none';
        }
      } else if (mode === 'ok' && results.size > 0 && round + 1 >= AI_SEARCH_FORCE_ANSWER_ROUND) {
        // Block further data queries but keep composition tools (charts, docs).
        tools = COMPOSITION_TOOLS;
      }

      // Last round: compel a text answer instead of looping into a round-limit error.
      // A cost-rejected query also forces a plain failure message with no retry.
      if (forceText || round === AI_SEARCH_MAX_ROUNDS - 1) {
        toolChoice = 'none';
      }

      const offered = new Set((tools ?? []).map(tool => tool.function.name));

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
          if (!offered.has(call.name)) {
            throw new Error(`${call.name} is not available in this round; compose the answer from the data already retrieved`);
          }

          if (call.name === 'search_docs') {
            docs.reserve();
          }

          const args = JSON.parse(call.arguments);
          const payload = await this.cachedTool(call.name, args, results);

          if (call.name === 'search_docs') {
            return { id, content: docs.excerpts(payload) };
          }
          if (call.name === 'create_chart') {
            return { id, chart: payload, content: 'Chart attached. Reply with text only.' };
          }
          return { id, name: call.name, args, payload, content: JSON.stringify(payload) };
        } catch (e) {
          if (e instanceof QueryTooExpensiveError) {
            // Too heavy to run: ask for a plain, localized failure with no
            // technical detail and no retry, instead of leaking the error.
            forceText = true;
            return { id, content: 'QUERY_TOO_EXPENSIVE: this query cannot be run. Do not retry. Reply to the user in their language with a short, polite refusal: you cannot perform this task. Do NOT give any technical reason or detail — no SQL, indexes, sorting, table or row counts, cost, scans or database internals. You may suggest narrowing the request (a period, a specific object). Keep it to 1-2 sentences.' };
          }
          lastError = e.message; // feed the error back so the model can fix the query
          return { id, content: `ERROR: ${e.message}` };
        }
      }));

      // Publish results only after the round, in call order even if queries raced.
      // Keyed by call id: the same tool may run several times and a chart must
      // address the intended result, not the latest one.
      for (const { id, name, args, payload, chart, content } of calls) {
        if (chart) charts.add(chart);
        if (payload != null) results.set(id, { name, args, payload });
        messages.push({ role: 'tool', tool_call_id: id, content });
      }
    }

    // Exhausted rounds without a clean answer: degrade gracefully instead of a 500.
    if (lastError) {
      console.error('Assistant round limit:', lastError);
    }
    return 'I could not complete this within the step limit. Try narrowing the question or asking for a smaller piece of data.';
  }
}
