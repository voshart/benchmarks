const test = require('node:test');
const assert = require('node:assert/strict');
const { loadExtraction, prepareReport, validateExtraction } = require('../lib/load-extraction.cjs');
const { compareResults } = require('../src/assets/js/extraction-page.js');

test('one cohort per metric, shared ranks, true zeros and absent observations', () => {
  const sample = {
    columns: [
      { lower: true, decimals: 1 },
      { lower: false, decimals: 2 }
    ],
    rows: [
      { name: 'A', values: [null, 0] },
      { name: 'B', values: [5, 90] },
      { name: 'C', values: [0, 90] },
      { name: 'D', values: [0, 95] }
    ]
  };
  const { rows } = prepareReport(sample);
  assert.deepEqual(
    rows.map((r) => [r.name, r.rank, r.cells[1].rank]),
    [
      ['C', 1, 2],
      ['D', 1, 1],
      ['B', 3, 2],
      ['A', null, 4]
    ]
  );
  assert.equal(rows[0].cells[0].shade, 30);
  assert.equal(rows[0].cells[0].label, '0.0%');
  assert.equal(rows.at(-1).cells[0].label, '—');
  assert.equal(rows.at(-1).cells[1].label, '0.00%');
  assert.equal(sample.rows[0].name, 'A');
  for (const direction of ['ascending', 'descending']) {
    const sorted = [null, 10, 0, 5, null].sort((a, b) => compareResults(a, b, direction));
    assert.deepEqual(
      sorted,
      direction === 'ascending' ? [0, 5, 10, null, null] : [10, 5, 0, null, null]
    );
  }
});

test('reject ambiguous identities, missing columns, invalid units and out-of-range scores', () => {
  for (const change of [
    (d) => d.reports.push(d.reports[0]),
    (d) => d.reports[0].rows.push(d.reports[0].rows[0]),
    (d) => d.reports[0].rows[0].values.pop(),
    (d) => (d.unit = 'ratio'),
    (d) => (d.reports[0].rows[0].values[0] = 101),
    (d) => (d.reports[0].url = 'invalid')
  ]) {
    const data = loadExtraction();
    change(data);
    assert.throws(() => validateExtraction(data));
  }
});

test('published evidence retains versions, source disagreements and metric order', () => {
  const data = loadExtraction();
  const report = (id) => data.reports.find((r) => r.id === id);
  function check(id, name, config, expected) {
    const source = report(id);
    const row = source.rows.find((r) => r.name === name && r.config === config);
    assert.ok(row, id + ' · ' + name + ' · ' + config);
    for (const [key, value] of Object.entries(expected)) {
      const i = source.columns.findIndex((c) => c.id === key);
      assert.notEqual(i, -1);
      assert.equal(row.values[i], value);
    }
    return row;
  }
  check('mixed', 'WebforAI', '5.2 · default', {
    wcxb: 87.9,
    main: 86.1,
    wcxbLoss: 4.5,
    mainLoss: 5,
    mainMiss: 2.7
  });
  check('mixed', 'WebforAI', '5.2 · comments', { wcxbLoss: null });
  check('mixed', 'Defuddle', '0.19.6 · linkedom 0.18.13, sync', { mainLoss: 11.5, wceb: 82 });
  const news = check('news', 'Fundus', 'Publisher-specific rules', {
    f1: 97.69,
    precision: 99.89,
    recall: 96.75
  });
  assert.deepEqual(news.sd, [9.75, 0.57, 12.75]);
  check('articles', 'Mozilla Readability', '0.6.0', { recall: 98.2, exact: 16.6 });
  check('wcxb', 'rs-trafilatura', 'Rule+ML · website', { test: 90.3, forums: 79.2 });
  check('wcxb-repo', 'rs-trafilatura', 'Rule+ML · repository', { test: 89.3, forums: 80.8 });
  check('mineru', 'MinerU-HTML', 'v1.1 · Qwen3.5-0.8B', { rouge: 90.42 });
  check('mineru', 'Readability', 'Version unreported', { rouge: 65.42 });
  check('difficulty', 'Readability', 'Html+MD', { all: 65.43, hard: 56.52 });
  check('structure', 'resiliparse', '0.14.5', { teds: 0, code: 4.22, table: 0 });
});
