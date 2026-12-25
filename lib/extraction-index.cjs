const assert = require('node:assert/strict');
const { graph, fit, sigmoid } = require('../src/assets/js/pairwise-ranking.js');

const policies = {
  all: () => true,
  external: (row) => row.attribution !== 'Author',
  independent: (row) => row.attribution === 'Independent'
};

// Treat each report/metric as a separate protocol. Filtering precedes pair selection.
function protocols(data, families, accept) {
  const tests = new Map(),
    tools = new Set();
  for (const family of families) {
    assert(family.id && family.label && family.description && family.sources.length);
    family.sources.forEach(([id, metric], priority) => {
      const report = data.reports.find((r) => r.id === id);
      assert(report, 'Unknown index report ' + id);
      const key = id + '/' + metric;
      assert(!tests.has(key), 'Repeated index panel ' + key);
      const i = report.columns.findIndex((c) => c.id === metric);
      assert(i >= 0, 'Unknown index metric ' + key);
      const column = report.columns[i],
        observations = new Map();
      for (const row of report.rows) {
        if (!row.tool || !Number.isFinite(row.values[i]) || !accept(row)) continue;
        assert(!observations.has(row.tool), 'Duplicate tool in ' + id);
        observations.set(row.tool, {
          value: row.values[i],
          report: id,
          family: family.label,
          url: report.url,
          operator: report.operator,
          name: row.name,
          config: row.config,
          attribution: row.attribution,
          metric: column.label,
          score: row.values[i].toFixed(column.decimals) + '%'
        });
      }
      if (observations.size >= 2) for (const name of observations.keys()) tools.add(name);
      tests.set(key, {
        id: key,
        family: family.id,
        core: true,
        aggregate_priority: priority,
        direction: column.lower ? 'lower' : 'higher',
        observations
      });
    });
  }
  return graph(
    { tests: [...tests.values()], sources: {} },
    Array.from(tools, (id) => ({ id })),
    (_, name, key) => tests.get(key).observations.get(name)
  );
}

function buildIndex(data, { articles = false, policy = 'all' } = {}) {
  const config = data.index;
  assert(Object.hasOwn(policies, policy));
  assert.equal(
    new Set(config.families.map((f) => f.id)).size,
    config.families.length,
    'Duplicate index family'
  );
  const families = articles
    ? config.families.filter((f) => config.articleFamilies.includes(f.id))
    : config.families;
  if (articles)
    assert.equal(families.length, config.articleFamilies.length, 'Invalid article families');
  const minimum = articles ? config.articleMinimum : config.minimum;
  assert(
    Number.isInteger(minimum) && minimum >= (articles ? 1 : 2) && minimum <= families.length,
    'Invalid minimum dataset count'
  );
  const g = protocols(data, families, policies[policy]);
  const { strengths } = fit(g, config.prior);
  const connected = new Set(g.components[0]);
  const rows = g.nodes.map(({ id: name }, i) => {
    const panels = new Map(),
      opponents = new Set(),
      results = new Map();
    for (const edge of g.adjacent[i]) {
      const first = edge.a === i,
        other = g.nodes[first ? edge.b : edge.a].id;
      const outcome = first ? edge.outcome : 1 - edge.outcome;
      opponents.add(other);
      const family = edge.family;
      if (!results.has(family)) results.set(family, []);
      results.get(family).push(outcome);
      const key = edge.test.id;
      if (!panels.has(key))
        panels.set(key, {
          ...edge.observations[first ? 0 : 1],
          wins: 0,
          losses: 0,
          ties: 0,
          opponents: []
        });
      const panel = panels.get(key);
      panel[outcome === 1 ? 'wins' : outcome === 0 ? 'losses' : 'ties']++;
      panel.opponents.push({ name: other, outcome, weight: edge.weight });
    }
    const evidence = families.flatMap((f) =>
      f.sources.map(([report, metric]) => panels.get(report + '/' + metric)).filter(Boolean)
    );
    const count = results.size,
      reports = new Set(evidence.map((e) => e.report)).size;
    const selfOnly = evidence.every((e) => e.attribution === 'Author');
    // Discard numerical solver noise so symmetric records share a rank.
    const rating =
      count >= minimum && connected.has(i)
        ? Number((100 * sigmoid(strengths[i])).toFixed(6))
        : null;
    const provisional = rating !== null && (selfOnly || count === 1);
    const scope = reports + (reports === 1 ? ' report' : ' reports');
    const config = (provisional ? 'Provisional · ' : '') + (selfOnly ? 'self-tested' : scope);
    return {
      name,
      config,
      evidence,
      provisional,
      selfOnly,
      connected: connected.has(i),
      reports,
      searchText: evidence.map((e) => e.name + ' ' + e.config).join(' '),
      values: [
        rating,
        count,
        opponents.size,
        ...families.map((f) => {
          const scores = results.get(f.id);
          return scores ? (100 * scores.reduce((a, b) => a + b, 0)) / scores.length : null;
        })
      ]
    };
  });
  const scope = articles ? 'article-rating' : 'overview';
  const title = articles ? 'News and article rating' : 'Web extraction rating';
  const summary = articles
    ? 'News stories and article bodies only. Ratings based on one dataset or self-tests alone are provisional.'
    : 'Ratings require two datasets. Tools with only self-reported scores are marked provisional.';
  return {
    id: scope + (policy === 'all' ? '' : '-' + policy),
    scope,
    policy,
    overview: true,
    minimum,
    tab: articles ? 'News & articles' : 'Overview',
    title,
    summary: summary + ' Dataset columns show head-to-head win rates. Ties count half.',
    note: 'Bradley–Terry estimates relative strength from shared opponents. Each pair counts once per dataset under the first protocol both share. A common prior pulls sparse results toward 50. The 0–100 rating is a relative estimate. It does not measure accuracy. Unreported results never count as losses.',
    columns: [
      {
        id: 'rating',
        label: 'Rating',
        description: 'Estimated strength against a reference tool rated 50',
        unit: 'points',
        decimals: 1
      },
      {
        id: 'count',
        label: 'Tests',
        description: 'Distinct datasets with shared comparisons',
        unit: 'count',
        decimals: 0
      },
      {
        id: 'opponents',
        label: 'Opponents',
        description: 'Distinct tools compared directly across all selected datasets',
        unit: 'count',
        decimals: 0
      },
      ...families.map(({ id, label, description }) => ({
        id,
        label,
        description: description + ' · direct win rate',
        unit: 'rate',
        decimals: 1
      }))
    ],
    rows
  };
}

function buildRatings(data) {
  return [false, true].flatMap((articles) =>
    Object.keys(policies).map((policy) => buildIndex(data, { articles, policy }))
  );
}
module.exports = { buildIndex, buildRatings };
