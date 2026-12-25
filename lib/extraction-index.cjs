const assert = require('node:assert/strict');
const { pctRanks } = require('../src/assets/js/ranking.js');

// A panel is one metric from one execution report. Rank before joining tools across studies.
function panel(report, metric) {
  const index = report.columns.findIndex((column) => column.id === metric);
  assert(index >= 0, 'Unknown index metric ' + report.id + '/' + metric);
  const column = report.columns[index];
  const rows = report.rows.filter((row) => row.tool && Number.isFinite(row.values[index]));
  const cohort = rows.map((row) => ({
    model: { id: row.tool },
    obs: { value: row.values[index] }
  }));
  assert.equal(
    new Set(rows.map((row) => row.tool)).size,
    rows.length,
    'Duplicate tool in ' + report.id
  );
  if (rows.length < 2) return [];
  const points = pctRanks(cohort, { direction: column.lower ? 'lower' : 'higher' }, true);
  return rows.map((row) => ({
    tool: row.tool,
    report: report.id,
    tab: report.tab,
    url: report.url,
    operator: report.operator,
    name: row.name,
    config: row.config,
    attribution: row.attribution,
    metric: column.label,
    score: row.values[index].toFixed(column.decimals) + '%',
    percentile: points.get(row.tool),
    peers: rows.length
  }));
}

function buildIndex(data) {
  const { families, minimum } = data.index;
  assert(
    Number.isInteger(minimum) && minimum >= 2 && minimum <= families.length,
    'Invalid minimum dataset count'
  );
  assert.equal(new Set(families.map((f) => f.id)).size, families.length, 'Duplicate index family');
  const seen = new Set(),
    tools = new Map();
  for (const family of families) {
    assert(family.id && family.label && family.description && family.sources.length);
    for (const [id, metric] of family.sources) {
      const report = data.reports.find((r) => r.id === id);
      assert(report, 'Unknown index report ' + id);
      const key = id + '/' + metric;
      assert(!seen.has(key), 'Repeated index panel ' + key);
      seen.add(key);
      for (const entry of panel(report, metric)) {
        if (!tools.has(entry.tool)) tools.set(entry.tool, new Map());
        const evidence = tools.get(entry.tool);
        // Sources are in priority order. Neither the score nor the cohort size breaks ties.
        if (!evidence.has(family.id)) evidence.set(family.id, { ...entry, family: family.label });
      }
    }
  }
  const rows = Array.from(tools, ([name, byFamily]) => {
    const evidence = [...byFamily.values()];
    const reports = new Set(evidence.map((e) => e.report)).size;
    const count = evidence.length;
    const mean =
      count >= minimum ? evidence.reduce((sum, e) => sum + e.percentile, 0) / count : null;
    const scope =
      reports === 1
        ? evidence[0].attribution === 'Author'
          ? '1 report · self-tested'
          : '1 report'
        : reports + ' reports';
    const config = count < minimum ? 'Single dataset' : scope;
    return {
      name,
      config,
      evidence,
      searchText: evidence.map((e) => e.name + ' ' + e.config).join(' '),
      values: [mean, count, ...families.map((f) => byFamily.get(f.id)?.percentile ?? null)]
    };
  });
  const complete = rows.filter((row) => row.values[1] === families.length);
  return {
    id: 'overview',
    tab: 'Overview',
    title: 'Composite index',
    overview: true,
    summary:
      'The index averages percentiles across at least ' +
      minimum +
      ' datasets. Each dataset counts once. Competitors vary by report.' +
      (complete.length === 1
        ? ' Only ' + complete[0].name + ' has results on all ' + families.length + '.'
        : ''),
    note:
      'The index averages a tool’s percentiles on at least ' +
      minimum +
      ' datasets. Each percentile compares it with the eligible tools in the same report, using the midpoint for ties. Missing results carry no penalty. Different reports can have different competitors and software versions. A small lead or a single report is weak evidence of a general advantage.',
    columns: [
      {
        id: 'index',
        label: 'Index',
        description: 'Mean percentile across measured datasets, out of 100',
        unit: 'points',
        decimals: 1
      },
      {
        id: 'count',
        label: 'Tests',
        description: 'Number of datasets with qualifying results',
        unit: 'count',
        decimals: 0
      },
      ...families.map(({ id, label, description }) => ({
        id,
        label,
        description,
        unit: 'points',
        decimals: 1
      }))
    ],
    rows
  };
}

module.exports = { buildIndex };
