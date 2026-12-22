import { readFileSync } from 'fs';
import MiniSearch from 'minisearch';
import { DOCS_INDEX_PATH, DOCS_WEB_URL } from '../constants';
import { processTerm } from './docsTerms';

export interface DocsMatch {
  version: string;
  title: string;
  text: string;
  url: string;
}

export default class DocsService {
  private file: string;
  private index: MiniSearch | null = null;
  private version: string | null = null;

  constructor(file: string = DOCS_INDEX_PATH) {
    this.file = file;
  }

  search(query: string): DocsMatch[] {
    if (!this.index) {
      const { version, index } = JSON.parse(readFileSync(this.file, 'utf8'));
      this.index = MiniSearch.loadJS(index, { fields: ['title', 'text'], processTerm });
      this.version = version;
    }

    // Prefer guide overviews to reference tables that repeat the topic in every heading.
    const topic = query.toLowerCase().replace(/ overview$/, '');
    const matches = this.index.search(query, {
      boost: { title: 3 },
      boostDocument: (_, term, storedFields) => {
        const { path, title } = storedFields as { path: string; title: string };
        const heading = title.toLowerCase().replace(/ \/ overview$/, '');
        return path.startsWith('docs/core/guide/') && heading === topic ? 3 : 1;
      },
    });

    return matches.slice(0, 3).map(({ title, text, path }) => ({
      version: this.version,
      title,
      text,
      url: `${DOCS_WEB_URL}/${this.version}/${path.replace(/\.md$/, '.html')}`,
    }));
  }
}
