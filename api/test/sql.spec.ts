import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertReadOnlySql, assertCheapPlan } from '../src/dao/AssistantDAO';
import { runSql } from '../src/ai/tools/runSql';
import { AI_SEARCH_MAX_ROWS } from '../src/constants';

describe('assertReadOnlySql()', () => {
  it('should accept a single select or with statement', () => {
    assert.equal(assertReadOnlySql('SELECT 1;'), 'SELECT 1');
    assert.equal(assertReadOnlySql('  with x as (select 1) select * from x  '), 'with x as (select 1) select * from x');
  });

  it('should reject writes, multiple statements and server-side functions', () => {
    for (const sql of [
      'DELETE FROM blocks',
      'UPDATE blocks SET height = 0',
      'DROP TABLE blocks',
      'SELECT 1; DELETE FROM blocks',
      "SELECT pg_read_file('/etc/passwd')",
      'SELECT lo_import(1)',
      "SELECT pg_sleep(100)",
      'SELECT pg_terminate_backend(1)',
      "SELECT set_config('statement_timeout', '0', false)",
    ]) {
      assert.throws(() => assertReadOnlySql(sql), /single SELECT/);
    }
  });

  it('should reject recursive CTEs', () => {
    assert.throws(() => assertReadOnlySql('WITH RECURSIVE t AS (SELECT 1 UNION ALL SELECT n+1 FROM t) SELECT * FROM t'), /WITH RECURSIVE/);
  });

  it('should reject leading-wildcard LIKE patterns that force a full scan', () => {
    for (const sql of [
      "SELECT hash FROM transactions WHERE hash LIKE '%abc'",
      "SELECT hash FROM transactions WHERE hash LIKE '____'",
      "SELECT hash FROM transactions WHERE hash NOT LIKE '%abc'",
      // Circumvention: a literal prefix does not make inner wildcards index-usable.
      "SELECT hash FROM transactions WHERE hash LIKE 'a____%'",
      "SELECT address FROM addresses WHERE address ILIKE '%abc'",
    ]) {
      assert.throws(() => assertReadOnlySql(sql), /LIKE patterns/);
    }

    for (const sql of [
      "SELECT hash FROM transactions WHERE hash LIKE 'ABC%'",
      "SELECT hash FROM transactions WHERE hash LIKE 'ABC'",
    ]) {
      assert.equal(assertReadOnlySql(sql), sql);
    }
  });
});

describe('assertCheapPlan()', () => {
  const plan = (node: any) => [{ Plan: node }];

  it('should accept a cheap indexed lookup', () => {
    assertCheapPlan(plan({
      'Node Type': 'Limit', 'Total Cost': 120, 'Plan Rows': 100,
      Plans: [{ 'Node Type': 'Index Scan', 'Relation Name': 'transactions', 'Total Cost': 100, 'Plan Rows': 100 }],
    }));
  });

  it('should accept a cheap sequential scan regardless of table size', () => {
    // A sub-second scan is fine even on a big table; only multi-second plans are blocked.
    assertCheapPlan(plan({ 'Node Type': 'Seq Scan', 'Relation Name': 'blocks', 'Total Cost': 25_000, 'Plan Rows': 100_000 }));
  });

  it('should reject an expensive root plan', () => {
    assert.throws(() => assertCheapPlan(plan({ 'Node Type': 'Aggregate', 'Total Cost': 5_000_000, 'Plan Rows': 1 })), /too expensive/);
  });

  it('should reject huge intermediate row estimates even under a small root', () => {
    assert.throws(() => assertCheapPlan(plan({
      'Node Type': 'Aggregate', 'Total Cost': 40_000, 'Plan Rows': 1,
      Plans: [{ 'Node Type': 'Index Scan', 'Relation Name': 'transactions', 'Total Cost': 30_000, 'Plan Rows': 5_000_000 }],
    })), /estimates 5000000 rows/);
  });
});

describe('run_sql tool', () => {
  it('should convert duff columns to DASH and clamp the rows', async () => {
    const rows = [{ height: 1, amount: '150000000', value: 100000000, balance: '0', fees: 1000 }];
    const assistantDAO = { executeSql: async () => rows };

    const result = await runSql.handler({ assistantDAO } as any, { sql: 'SELECT 1' });

    assert.equal(result[0].amount_dash, 1.5);
    assert.equal(result[0].value_dash, 1);
    assert.equal(result[0].balance_dash, 0);
    assert.equal(result[0].fees_dash, 0.00001);
    assert.equal(result[0].height, 1);
    assert.equal(result[0].height_dash, undefined);

    const many = Array.from({ length: AI_SEARCH_MAX_ROWS + 50 }, (_, height) => ({ height }));
    const clamped = await runSql.handler({ assistantDAO: { executeSql: async () => many } } as any, { sql: 'SELECT 1' });
    assert.equal(clamped.length, AI_SEARCH_MAX_ROWS);
  });
});
