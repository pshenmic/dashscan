import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import DocsService from '../src/services/DocsService';
import { downloadDocs } from '../scripts/download-docs';

const release = { tag_name: 'v24.0.0', draft: false, prerelease: false };

const tempIndex = async (context) => {
  const dir = await mkdtemp(join(tmpdir(), 'dash-docs-'));
  context.after(() => rm(dir, { recursive: true, force: true }));

  return join(dir, 'index.json');
};

const buildDocs = async (context) => {
  const file = await tempIndex(context);
  const zip = zipSync({
    'docs-24.0.0/LICENSE': strToU8('MIT License'),
    'docs-24.0.0/docs/user/wallets/index.md': strToU8('# Wallets\nExcludedUserDocs'),
    'docs-24.0.0/docs/core/api/ai-prompt.md': strToU8('# AI prompt\nExcludedMaintainerPrompt'),
    'docs-24.0.0/docs/core/guide/masternodes.md': strToU8(
      '# Masternodes\n## Overview\nThe second tier of the Dash network.'
    ),
    'docs-24.0.0/docs/core/guide/coinjoin.md': strToU8(
      '# CoinJoin\n## Overview\nOptional privacy mixing.'
    ),
    'docs-24.0.0/docs/core/reference/masternodes.md': strToU8(
      '# Masternodes\n## Masternode Payments\nSpecific rules for masternode payments.'
    ),
    'docs-24.0.0/docs/core/reference/transactions-special-transactions.md': strToU8(
      '# Special Transactions\n## ProUpSharedRegTx\nThe Provider Update Shared Registrar updates the operator key of a shared masternode.'
    ),
    'docs-24.0.0/docs/core/api/remote-procedure-calls-blockchain.md': strToU8([
      '# Blockchain RPCs', '```shell', '# Use base64', '```',
      '## getblockhash', 'Returns the **hash** of the block at height.',
      '```json', '{"example":"SampleResponse"}', '```',
      '## getblock', 'Returns block data.', 'x'.repeat(5000)
    ].join('\n')),
    'docs-24.0.0/docs/core/api/remote-procedure-calls.md': strToU8([
      '# RPC quick reference', '| Code | Error |', '| --- | --- |',
      ...Array.from({ length: 280 }, (_, i) => `| ${1000 + i} | ExampleError |`),
      '| 10251 | InvalidParameterError |'
    ].join('\n'))
  });
  const responses = new Map([
    ['https://api.github.com/repos/dashpay/docs/releases/latest', Response.json(release)],
    ['https://codeload.github.com/dashpay/docs/zip/refs/tags/v24.0.0', new Response(zip)]
  ]);
  context.mock.method(global, 'fetch', async (url) => responses.get(url) ?? new Response(null, { status: 404 }));
  await downloadDocs(file);

  return new DocsService(file);
};

describe('DocsService', () => {
  it('should find RPC methods by name or keywords and preserve Markdown and source lines', async (context) => {
    const docs = await buildDocs(context);
    const [rpc] = docs.search('getblockhash');

    assert.equal(rpc.version, release.tag_name);
    assert.match(rpc.title, /Blockchain RPCs.*getblockhash/);
    assert.equal(rpc.url, 'https://docs.dash.org/en/v24.0.0/docs/core/api/remote-procedure-calls-blockchain.html');
    assert.equal(rpc.text, 'Returns the **hash** of the block at height.\n```json\n{"example":"SampleResponse"}\n```');
    // CamelCase headings are indexed both whole and as separate words.
    assert.match(docs.search('coin join')[0].title, /CoinJoin/);
    assert.ok(docs.search('getblock').every(hit => hit.text.length <= 1600));
    assert.deepEqual(docs.search('ExcludedUserDocs'), []);
    assert.deepEqual(docs.search('ExcludedMaintainerPrompt'), []);
  });

  it('should prefer the guide overview for broad queries and reference rules for specific ones', async (context) => {
    const docs = await buildDocs(context);

    assert.equal(docs.search('masternodes')[0].text, 'The second tier of the Dash network.');
    assert.match(docs.search('masternode payments')[0].title, /Masternode Payments/);
  });

  it('should match identifiers exactly and via stemming of their parts', async (context) => {
    const docs = await buildDocs(context);

    // Exact CamelCase identifier still resolves precisely.
    assert.match(docs.search('ProUpSharedRegTx')[0].title, /ProUpSharedRegTx/);
    // A spaced, non-stemmed query ("share" vs "shared") still finds it.
    assert.match(docs.search('pro share reg tx')[0].title, /ProUpSharedRegTx/);
    assert.match(docs.search('shared registrar')[0].title, /ProUpSharedRegTx|Registrar/);
  });

  it('should find errors at the end of long tables using the cached index', async (context) => {
    const docs = await buildDocs(context);
    const matches = docs.search('ExampleError');
    await rm((docs as any).file);

    const [error] = docs.search('10251');

    assert.equal(matches.length, 3);
    assert.match(error.text, /10251.*InvalidParameterError/);
    assert.ok(error.text.length <= 1600);
  });

  it('should keep the previous index on pre-releases or failed downloads', async (context) => {
    const file = await tempIndex(context);
    await writeFile(file, 'previous');
    context.mock.method(global, 'fetch', async () => new Response(null, { status: 503 }));

    await assert.rejects(downloadDocs(file, { ...release, prerelease: true }), /stable/);
    await assert.rejects(downloadDocs(file, { ...release, draft: true }), /stable/);
    await assert.rejects(downloadDocs(file, release), /503/);
    assert.equal(await readFile(file, 'utf8'), 'previous');
  });
});
