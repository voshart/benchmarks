const test = require('node:test');
const assert = require('node:assert/strict');
const { loadExtraction, prepareReport, validateExtraction } = require('../lib/load-extraction.cjs');
const { compareResults } = require('../src/assets/js/extraction-page.js');
const { buildIndex } = require('../lib/extraction-index.cjs');

test('composite gives one vote per dataset in source order and preserves ties, zero and sparse rows', () => {
  const panel = (id, values, lower = false) => ({
    id,
    columns: [{ id: 'quality', lower, decimals: 1 }],
    rows: values.map((value, i) => ({
      tool: 'ABCD'[i],
      name: 'ABCD'[i],
      config: 'fixture',
      values: [value]
    }))
  });
  const source = {
    reports: [
      panel('primary', [0, 50, 50, null]),
      panel('alternate', [100, 40, 0, 60]),
      panel('loss', [0, 25, null, null], true)
    ],
    index: {
      minimum: 2,
      families: [
        {
          id: 'a',
          label: 'First',
          description: 'First set',
          sources: [
            ['primary', 'quality'],
            ['alternate', 'quality']
          ]
        },
        { id: 'b', label: 'Second', description: 'Second set', sources: [['loss', 'quality']] }
      ]
    }
  };
  const byName = Object.fromEntries(buildIndex(source).rows.map((r) => [r.name, r]));
  assert.equal(byName.A.evidence[0].report, 'primary');
  assert.equal(byName.A.evidence[0].score, '0.0%');
  assert.equal(byName.A.values[0], (100 / 6 + 75) / 2);
  assert.equal(byName.B.values[2], byName.C.values[2]);
  assert.equal(byName.C.values[0], null);
  assert.equal(byName.D.evidence[0].report, 'alternate');
  assert.deepEqual(byName.D.values, [null, 1, 62.5, null]);
  source.reports[2].rows[1].values[0] = null;
  assert(buildIndex(source).rows.every((r) => r.values[0] === null));
  source.index.families[1].sources.push(['primary', 'quality']);
  assert.throws(() => buildIndex(source), /Repeated index panel/);
});

test('overview keeps independent report identities, excludes overlapping slices and leaves the raw export intact', () => {
  const data = loadExtraction();
  const file = new (require('../src/extraction/data.11ty.js'))();
  const download = JSON.parse(file.render());
  assert.deepEqual(download.reports, data.reports);
  const view = require('../src/_data/extraction.cjs')().reports[0];
  assert.equal(view.id, 'overview');
  const t = download.overview.rows.find((r) => r.name === 'Trafilatura');
  assert.deepEqual(
    t.evidence.map((e) => e.report),
    ['news', 'articles', 'wcxb', 'mineru']
  );
  const web = view.rows.find((r) => r.name === 'WebforAI');
  assert(web.evidence.every((e) => e.config === '5.2 · default' && e.report === 'mixed'));
  assert.equal(web.cells[1].label, '2');
  assert.equal(view.rows.find((r) => r.name === 'Fundus').rank, null);
  assert.equal(view.rows.find((r) => r.name === 'Mozilla Readability').rank, null);
  assert.deepEqual(
    view.rows.find((r) => r.name === 'Readability-lxml').evidence.map((e) => e.report),
    ['articles', 'mineru']
  );
  assert.equal(
    view.rows.find((r) => r.name === 'rs-trafilatura').evidence.find((e) => e.family === 'WCXB')
      .score,
    '90.3%'
  );
  for (const row of download.overview.rows) {
    assert.equal(row.values[1], new Set(row.evidence.map((e) => e.family)).size);
    assert.deepEqual(view.rows.find((r) => r.name === row.name).values, row.values);
  }
});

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
