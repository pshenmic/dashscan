import DocsService, { DocsMatch } from '../../services/DocsService';

export const searchDocs = {
  description: 'Look up Dash Core definitions, protocol rules, RPC methods, limits and error codes in the stable documentation. Use concise English terms, an exact method name or an error code.',
  properties: { query: { type: 'string', minLength: 1, maxLength: 200 } },
  required: ['query'],
  deps: ['docsService'],
  dataAccess: false,

  handler: ({ docsService }: { docsService: DocsService }, { query }: { query: string }): DocsMatch[] => {
    const { maxLength } = searchDocs.properties.query;
    if (typeof query !== 'string' || !query.trim() || query.length > maxLength) {
      throw new Error(`Use 1-${maxLength} characters of English search terms`);
    }

    try {
      return docsService.search(query.trim());
    } catch {
      throw new Error('Dash documentation is unavailable. Do not guess or retry.');
    }
  },
};

// Parallel and follow-up calls share the same limits for one question.
export class DocsContext {
  calls = 0;
  remainingBytes = 7500;
  sources: { version: string; url: string; title: string }[] = [];

  get exhausted(): boolean {
    return this.calls >= 2 || this.remainingBytes < 2;
  }

  reserve(): void {
    if (this.exhausted) {
      throw new Error('Documentation search limit reached');
    }

    this.calls++;
    // Reserve the JSON brackets before parallel searches start.
    this.remainingBytes -= 2;
  }

  excerpts(matches: DocsMatch[]): string {
    const items: string[] = [];

    for (const { version, title, text, url } of matches) {
      if (this.sources.some(source => source.url === url)) {
        continue;
      }

      const ref = `D${this.sources.length + 1}`;
      const item = JSON.stringify({ ref, version, title, text });
      const bytes = Buffer.byteLength(item) + (items.length ? 1 : 0);

      if (bytes > this.remainingBytes) {
        continue;
      }

      this.remainingBytes -= bytes;
      items.push(item);
      this.sources.push({ version, url, title });
    }

    return `[${items.join(',')}]`;
  }

  cite(answer: string): string {
    if (!this.calls) {
      return answer;
    }

    // Links come from this request's release, never from client-supplied history.
    // Each source is linked once at its first marker, labelled with its title.
    const link = ({ title, url }: { title: string; url: string }) => `[${title}](${url})`;
    const linked = new Set<number>();
    let cited = false;
    const text = answer.replace(/\[D(\d+)\]/g, (_, id) => {
      const source = this.sources[id - 1];

      if (!source) {
        return '';
      }

      cited = true;
      if (linked.has(id)) {
        return '';
      }
      linked.add(id);
      return link(source);
    }).replace(/ +([.,;:!?])/g, '$1');

    return cited || !this.sources.length ? text : `${text}\n\n${link(this.sources[0])}`;
  }
}
