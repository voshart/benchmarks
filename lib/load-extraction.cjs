const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildRatings } = require('./extraction-index.cjs');
const { addDeployment, prepareDeployment } = require('./extraction-deployment.cjs');

function validateExtraction(data) {
  assert.equal(data.unit, 'percent');
  assert.match(data.snapshot_date, /^\d{4}-\d{2}-\d{2}$/);
  const seen = new Set(['overview']);
  assert(data.reports.length);
  for (const report of data.reports) {
    const { id, columns, rows } = report;
    assert.match(id, /^[a-z][a-z-]*$/);
    assert(!seen.has(id), 'Duplicate report ' + id);
    seen.add(id);
    for (const field of ['tab', 'title', 'summary', 'note', 'operator', 'location'])
      assert(report[field]?.trim(), id + ' missing ' + field);
    assert.equal(new URL(report.url).protocol, 'https:');
    assert(columns.length && rows.length, 'Empty report ' + id);
    assert.equal(
      new Set(columns.map((c) => c.id)).size,
      columns.length,
      'Duplicate metric in ' + id
    );
    assert.equal(
      new Set(rows.map((r) => JSON.stringify([r.name, r.config]))).size,
      rows.length,
      'Duplicate configuration in ' + id
    );
    columns.forEach((column, i) => {
      assert(column.id && column.label && column.description && typeof column.lower === 'boolean');
      assert([1, 2].includes(column.decimals));
      assert(
        rows.some((r) => Number.isFinite(r.values[i])),
        'Empty column ' + column.id
      );
    });
    for (const row of rows) {
      assert(row.name && row.config && row.attribution, 'Missing identity in ' + id);
      assert(
        [
          'Author',
          'Independent',
          'Published baseline',
          'Competitor baseline',
          'Additional published result'
        ].includes(row.attribution),
        'Unknown extraction attribution in ' + id
      );
      if (row.tool !== undefined)
        assert(typeof row.tool === 'string' && row.tool.trim(), 'Invalid tool in ' + id);
      assert.equal(row.values.length, columns.length, 'Wrong metric count in ' + id);
      assert(row.values.some(Number.isFinite));
      if (report.spread) assert.equal(row.sd?.length, columns.length);
      else assert.equal(row.sd, undefined);
      for (const value of [...row.values, ...(row.sd || [])])
        assert(
          value === null || (Number.isFinite(value) && value >= 0 && value <= 100),
          'Invalid percent in ' + id
        );
    }
  }
  assert.equal(data.index.method, 'Bradley–Terry');
  assert(Number.isFinite(data.index.prior) && data.index.prior > 0);
  const ratings = buildRatings(data);
  const deployments = prepareDeployment(
    data.deployment,
    new Set(ratings[0].rows.map((row) => row.name))
  );
  for (const report of ratings.slice(1))
    assert(!seen.has(report.id), 'Duplicate report ' + report.id);
  return ratings.map((r) => addDeployment(r, data.deployment, deployments));
}

function loadExtraction() {
  const data = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/extraction/results.json'), 'utf8')
  );
  data.deployment = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../data/extraction/deployment.json'), 'utf8')
  );
  const [overview, ...variants] = validateExtraction(data);
  return { ...data, overview, variants };
}

// Keep ranks and shading tied to a complete, single-source column even when rows are filtered.
function prepareReport(report) {
  const columns = report.columns.map((column, i) => {
    const scores = report.rows
      .map((r) => r.values[i])
      .filter(Number.isFinite)
      .sort((a, b) => (column.lower ? a - b : b - a));
    return { ...column, scores };
  });
  const rows = report.rows.map((row) => {
    const cells = row.values.map((value, i) => {
      const { scores, decimals, unit } = columns[i];
      if (value === null) return { value: null, label: '—', rank: null };
      if (unit === 'bytes') {
        return {
          value,
          label: (row.deployment.kind === 'Rust' ? '≈ ' : '') + row.deployment.download,
          resource: true
        };
      }
      if (unit === 'speed') {
        const d = row.deployment;
        return {
          value,
          label: d.normalized.toFixed(1),
          measured: d.measured.toFixed(1),
          resource: true,
          partial: d.empty + d.errors > 0
        };
      }
      const best = scores[0],
        worst = scores.at(-1);
      return {
        value,
        label: value.toFixed(decimals) + (!unit || unit === 'rate' ? '%' : ''),
        rank: scores.indexOf(value) + 1,
        shade:
          unit === 'count'
            ? 0
            : unit === 'points' || unit === 'rate'
              ? Math.round(0.3 * value)
              : best === worst
                ? 0
                : Math.round((30 * (value - worst)) / (best - worst)),
        sd: row.sd?.[i]?.toFixed(decimals)
      };
    });
    return { ...row, cells, rank: cells[0].rank };
  });
  rows.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name));
  return { ...report, rows };
}

module.exports = { loadExtraction, validateExtraction, prepareReport };
