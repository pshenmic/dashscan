import OpenAI from 'openai';
import DocsService from '../services/DocsService';
import { searchDocs, DocsContext } from './tools/docs';
import { CHAT_PROMPT, DOCS_PROMPT, MODERATION_PROMPT, REFUSAL_PROMPT, TRUNCATION_PROMPT } from './prompts';
import { OPENAI_API_KEY, OPENAI_BASE_URL, AI_SEARCH_MODEL, AI_SEARCH_MAX_ROUNDS, AI_SEARCH_MAX_TOKENS } from '../constants';

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

const DOCS_TOOLS = [{
  type: 'function',
  function: {
    name: 'search_docs',
    description: searchDocs.description,
    parameters: { type: 'object', properties: searchDocs.properties, required: searchDocs.required },
  },
}];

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
    let lastError: string | null = null;

    for (let round = 0; round < AI_SEARCH_MAX_ROUNDS; round++) {
      const tools = mode === 'docs' ? DOCS_TOOLS : undefined;
      let toolChoice: OpenAI.Chat.ChatCompletionToolChoiceOption | undefined;

      if (mode === 'docs') {
        if (!docs.calls) {
          toolChoice = { type: 'function', function: { name: 'search_docs' } };
        } else if (docs.exhausted) {
          toolChoice = 'none';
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
        const answer = message.content || message.refusal || '';
        if (!answer) {
          throw new Error('Assistant: empty model response');
        }
        return docs.cite(answer);
      }

      // Independent read-only lookups: run them concurrently, keep the reply order.
      const calls = await Promise.all(message.tool_calls.map(async ({ id, function: call }) => {
        try {
          // The model may call a tool it was not offered; never execute it.
          if (call.name !== 'search_docs') {
            throw new Error(`${call.name} is not available; compose the answer from the documentation already retrieved`);
          }

          docs.reserve();
          const args = JSON.parse(call.arguments);
          const payload = searchDocs.handler({ docsService: this.docsService }, args);
          return { id, content: docs.excerpts(payload) };
        } catch (e) {
          lastError = e.message; // feed the error back so the model can recover
          return { id, content: `ERROR: ${e.message}` };
        }
      }));

      for (const { id, content } of calls) {
        messages.push({ role: 'tool', tool_call_id: id, content });
      }
    }

    throw new Error(`Assistant exceeded the round limit${lastError ? `: ${lastError}` : ''}`);
  }
}
