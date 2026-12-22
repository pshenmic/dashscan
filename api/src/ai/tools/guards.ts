import { AI_SEARCH_MAX_ROWS, HEX64_RE } from '../../constants';
import Intervals from '../../enums/Intervals';

// Model-supplied keys and filters must not include LIKE wildcards, quotes or
// spaces. Underscore is allowed: these filters are exact matches, never LIKE.
export const SAFE_TEXT = /^[A-Za-z0-9._-]{0,100}$/;
export const TEXT_ERROR = 'must be at most 100 chars of letters, digits, dot, dash or underscore';

export const iso = (d: any) => d instanceof Date ? d.toISOString() : (d ?? null);

export const lean = (result: any, project?: (row: any) => any) => {
  const map = (row: any) => project && row != null ? project(row) : row;

  if (result?.resultSet) {
    // The DAOs report -1 for an empty page; 0 reads honestly to the model.
    return { total_count: Math.max(0, result.pagination.total), rows: result.resultSet.map(map) };
  }

  if (Array.isArray(result)) {
    return result.map(map);
  }

  return map(result);
};

// Bound the offset scan. Deep pages must narrow filters instead.
const MAX_OFFSET = 1000;

export const pageLimitOrder = ({ page = 1, limit = 20, order = 'desc' }: any): [number, number, string] => {
  const cappedLimit = Math.min(Math.max(Number(limit) || 20, 1), AI_SEARCH_MAX_ROWS);

  return [
    Math.min(Math.max(Number(page) || 1, 1), Math.max(1, Math.floor(MAX_OFFSET / cappedLimit))),
    cappedLimit,
    order === 'asc' ? 'asc' : 'desc',
  ];
};

const DEFAULT_PERIOD_MS = 30 * 86400000;

export const parsePeriod = ({ start, end }: any = {}) => {
  const from = new Date(start ?? Date.now() - DEFAULT_PERIOD_MS);
  const to = new Date(end ?? Date.now());

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    throw new Error('period.start/period.end must be ISO timestamps, e.g. 2026-11-18T00:00:00Z');
  }

  if (from >= to) {
    throw new Error('period.start must be before period.end');
  }

  return [from, to];
};

export const PERIOD_ARG = {
  type: 'object',
  description: 'optional, defaults to the last 30 days',
  properties: {
    start: { type: 'string', description: 'ISO timestamp' },
    end: { type: 'string', description: 'ISO timestamp' },
  },
};

const GRANULARITY: Record<string, [string, number]> = {
  hour: ['PT1H', Intervals.PT1H],
  day: ['P1D', Intervals.P1D],
  week: ['P1W', Intervals.P1W],
  month: ['P1M', Intervals.P1M],
};

export const GRANULARITY_ARG = { type: 'string', enum: Object.keys(GRANULARITY), description: 'bucket size, default day; period/granularity must fit at most 100 buckets' };

const parseGranularity = (granularity = 'day') => {
  const entry = Object.hasOwn(GRANULARITY, granularity) ? GRANULARITY[granularity] : undefined;

  if (!entry) {
    throw new Error(`granularity must be one of: ${Object.keys(GRANULARITY).join(', ')}`);
  }

  return entry;
};

// An unbounded period x granularity would blow up generate_series and its
// lateral subqueries.
const MAX_SERIES_BUCKETS = 100;

export const seriesWindow = (period: any, granularity: any) => {
  const [from, to] = parsePeriod(period);
  const [interval, ms] = parseGranularity(granularity);

  if ((to.getTime() - from.getTime()) / ms > MAX_SERIES_BUCKETS) {
    throw new Error(`period too wide for granularity "${granularity}": at most ${MAX_SERIES_BUCKETS} buckets, narrow the period or coarsen the granularity`);
  }

  return [from, to, interval, ms] as [Date, Date, string, number];
};

export const requireHex = (value: any, label: string): string => {
  if (typeof value !== 'string' || !HEX64_RE.test(value)) {
    throw new Error(`${label} must be a 64-char hex hash`);
  }

  return value.toLowerCase();
};
