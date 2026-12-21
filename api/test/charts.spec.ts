import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createChart } from '../src/ai/tools/charts';

const chart = { type: 'line', title: 'Transactions', source: 'activity_series', label: 'timestamp', value: 'value' };
const render = (rows: any[], options: any = {}) => createChart.handler({}, {
  ...chart, source: 'run_sql', label: 'name', ...options,
}, new Map([['call_1', { name: 'run_sql', args: {}, payload: rows }]]));

describe('createChart', () => {
  it('should require the call id when a source tool ran several times', async () => {
    const rows = (value: number) => ({ rows: [{ timestamp: '2026-01-01', value }, { timestamp: '2026-01-02', value: value + 1 }] });
    const results = new Map([
      ['call_tx', { name: 'activity_series', args: { metric: 'transactions' }, payload: rows(100) }],
      ['call_id', { name: 'activity_series', args: { metric: 'identities' }, payload: rows(9207) }],
    ]);

    await assert.rejects(createChart.handler({}, chart, results), /matches 2 calls/);
    assert.match(await createChart.handler({}, { ...chart, source: 'call_tx' }, results), /line \[100, 101\]/);
  });

  it('should chart numeric database strings, signed values and shares', async () => {
    const bar = await render([{ name: 'A', value: '-1.5' }, { name: 'B', value: '3' }], { type: 'bar' });
    assert.match(bar, /bar \[-1.5, 3\]/);

    const data = { transactions: [{ transactionType: 'BATCH', count: 10 }, { transactionType: 'TRANSFER', count: 3 }] };
    const pie = await createChart.handler({}, {
      type: 'pie', source: 'chain_stats', title: 'Transactions', label: 'transactionType', value: 'count',
    }, new Map([['call_1', { name: 'chain_stats', args: {}, payload: data }]]));
    assert.match(pie, /pie showData title Transactions\n\s*"BATCH" : 10\n\s*"TRANSFER" : 3/);
  });

  it('should use row order for transfers, relationships and events', async () => {
    const edges = [{ name: 'Alice', to: 'Bob', value: 5 }, { name: 'Bob', to: 'Carol', value: 3 }];
    const diagram = (type: string) => render(edges, { type, target: 'to' });
    assert.match(await diagram('sankey'), /"Alice","Bob",5\n"Bob","Carol",3/);
    assert.match(await diagram('flowchart'), /flowchart[\s\S]*Alice[\s\S]*Bob[\s\S]*Carol/);
    assert.match(await diagram('sequence'), /sequenceDiagram[\s\S]*->>.*: 5[\s\S]*->>.*: 3/);
    assert.match(await render([{ name: 'Block 7', value: 'Created' }], { type: 'timeline' }), /Block 7 : Created/);
  });

  it('should reject unsafe labels, missing or misleading values and invalid diagrams', async () => {
    const rows = [{ name: 'A', value: 2 }, { name: 'B', value: 3 }];
    await assert.rejects(render(rows, { type: 'constructor' }), /type/);
    await assert.rejects(render(rows, { title: 'a\n```' }), /label|title/);
    await assert.rejects(render(rows, { label: 'constructor' }), /field|column/);
    await assert.rejects(render(rows, { value: 'unknown' }), /field|column/);
    await assert.rejects(render([]), /rows/);
    await assert.rejects(render(Array(101).fill(rows[0])), /rows/);
    for (const name of ['bad"label', '%%{init}%%', '<script>', 'x\nclick n0']) {
      await assert.rejects(render([{ name, value: 1 }], { type: 'bar' }), /label/);
    }
    for (const value of [null, '', NaN, Infinity, false, '1, 2']) {
      await assert.rejects(render([{ name: 'A', value }], { type: 'bar' }), /numeric|number/);
    }
    await assert.rejects(render([{ name: 'A', value: -1 }], { type: 'pie' }), /positive/);
    await assert.rejects(render([rows[0], rows[0]], { type: 'pie' }), /unique|duplicate/);
    await assert.rejects(render([
      { name: 'A', to: 'B', value: 1 }, { name: 'B', to: 'A', value: 1 },
    ], { type: 'sankey', target: 'to' }), /cycle/);
  });
});
