import { activitySeries, chainStats } from './statistics';
import { listObjects, lookupObject } from './objects';
import { peers } from './peers';
import { governance } from './governance';
import { runSql } from './runSql';
import { createChart, ToolResult } from './charts';
import { searchDocs, DocsContext } from './docs';

const tools: Record<string, any> = {
  activity_series: activitySeries,
  chain_stats: chainStats,
  list_objects: listObjects,
  lookup_object: lookupObject,
  peers: peers,
  governance: governance,
  run_sql: runSql,
  create_chart: createChart,
  search_docs: searchDocs,
};

const EXPLORER_TOOLS = Object.entries(tools).map(([name, { description, properties, required }]) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: { type: 'object', properties, ...(required ? { required } : {}) },
  },
}));

const DOCS_TOOLS = EXPLORER_TOOLS.filter(tool => tool.function.name === 'search_docs');

// Tools without dataAccess compose the answer from results already retrieved.
const COMPOSITION_TOOLS = EXPLORER_TOOLS.filter(tool => !tools[tool.function.name].dataAccess);

const runExplorerTool = async (service: any, name: string, args: any, results?: Map<string, ToolResult>) => {
  if (typeof name !== 'string' || !Object.hasOwn(tools, name)) {
    throw new Error(`unknown explorer tool: ${name}`);
  }

  // Pass only the DAOs the tool declares, not the whole service.
  const { handler, deps = [] } = tools[name];
  const scope = Object.fromEntries(deps.map(key => [key, service[key]]));

  return handler(scope, args ?? {}, results);
};

export { EXPLORER_TOOLS, COMPOSITION_TOOLS, DOCS_TOOLS, DocsContext, runExplorerTool };
