import { mkdir, readFile, rename, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { unzipSync, strFromU8 } from 'fflate';
import MiniSearch from 'minisearch';
import { processTerm } from '../src/services/docsTerms';
import { DOCS_INDEX_PATH } from '../src/constants';

const RELEASE_URL = 'https://api.github.com/repos/dashpay/docs/releases/latest';
// Core docs are Markdown; user docs are reStructuredText and are not indexed.
const DOC_FILE = /^[^/]+\/docs\/core\/[\w/-]+\.md$/;
// Maintainer prompts for AI doc tooling, not user-facing documentation.
const EXCLUDED = /\/ai-prompt\.md$/;
const LICENSE = /^[^/]+\/LICENSE$/;
const MAX_LENGTH = 1600;

interface Chunk {
  id: number;
  path: string;
  line: number;
  title: string;
  text: string;
}

const request = async (url: string) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });

  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status} ${response.statusText}`);
  }

  return response;
};

const addSections = (chunks: Chunk[], path: string, markdown: string) => {
  const headings: string[] = [];
  let chunk: Chunk | null = null;

  for (const [i, line] of markdown.split(/\r?\n/).entries()) {
    const heading = line.match(/^(#{1,6})\s+(.+)/);

    // Each page has one H1. Later "# " lines can be shell comments.
    if (heading && (!headings.length || heading[1] !== '#')) {
      headings.length = heading[1].length - 1;
      headings.push(heading[2]);
      chunk = null;
      continue;
    }

    if (!headings.length || !line.trim()) {
      continue;
    }

    for (let offset = 0; offset < line.length; offset += MAX_LENGTH) {
      const part = line.slice(offset, offset + MAX_LENGTH);

      if (!chunk || chunk.text.length + 1 + part.length > MAX_LENGTH) {
        chunk = { id: chunks.length, path, line: i + 1, title: headings.join(' / '), text: part };
        chunks.push(chunk);
      } else {
        chunk.text += '\n' + part;
      }
    }
  }
};

export const downloadDocs = async (file: string, release?: any) => {
  const { tag_name: version, draft, prerelease } = release ?? await (await request(RELEASE_URL)).json();

  if (draft !== false || prerelease !== false || !/^v?\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Expected a stable Dash documentation release');
  }

  const archive = await request(`https://codeload.github.com/dashpay/docs/zip/refs/tags/${version}`);
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()), {
    filter: ({ name }) => (DOC_FILE.test(name) && !EXCLUDED.test(name)) || LICENSE.test(name),
  });
  const chunks: Chunk[] = [];
  let license;

  for (const [name, bytes] of Object.entries(files)) {
    if (LICENSE.test(name)) {
      license = strFromU8(bytes);
    } else {
      addSections(chunks, name.slice(name.indexOf('/') + 1), strFromU8(bytes));
    }
  }

  if (!chunks.length || !license) {
    throw new Error('Incomplete Dash documentation archive');
  }

  const index = new MiniSearch({
    fields: ['title', 'text'],
    storeFields: ['title', 'text', 'path', 'line'],
    processTerm,
  });
  index.addAll(chunks);

  const tmp = `${file}.${process.pid}.tmp`;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(tmp, JSON.stringify({ version, license, index }));
  await rename(tmp, file);

  console.log(`Dash docs ${version}: ${chunks.length} sections saved to ${file}`);
};

const main = async () => {
  const release = process.argv[2] && JSON.parse(await readFile(process.argv[2], 'utf8'));
  await downloadDocs(DOCS_INDEX_PATH, release);
};

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
