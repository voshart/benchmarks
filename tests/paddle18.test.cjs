const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadOCR } = require('../lib/load.cjs');
const { build } = require('../lib/ranking.cjs');
const { deployment } = require('../src/assets/js/ocr-comparison.js');

const data = loadOCR();
const id = 'paddleocr-vl-1-8';
const paper = 'paddle18-paper-v1';
const fromReport = (test) =>
  data.resultsByKey[id + '|' + test].find((row) => row.source_id === paper);

test('PaddleOCR-VL-1.8 enters the Paddle lineage on release and retains both OmniDoc sources', () => {
  const at = (date) => build(data, date).rows.filter((r) => r.id.startsWith('paddleocr-vl'));
  assert.deepEqual(
    at('2026-12-02').map((r) => r.id),
    ['paddleocr-vl-1-6']
  );
  const rows = at('2026-12-03');
  assert.deepEqual(
    rows.map((r) => r.id),
    [id]
  );
  const official = rows[0].scores['omnidoc-v16'];
  assert.equal(official.source_id, 'paddle18-omnidoc-20261207');
  assert.deepEqual(official.metrics, {
    overall: 97.43,
    text_edit: 0.0259,
    formula: 98.2547,
    tables: 96.6264,
    table_structure: 98.3333,
    reading_order_edit: 0.1129
  });
  assert.equal(fromReport('omnidoc-v16').value, 97.44);
  assert.equal(fromReport('omnidoc-v16').metrics.text_edit, 0.0258);
});

test('Baidu’s reported panels preserve their splits, units and eligibility', () => {
  const mdp = fromReport('mdp-baidu-2810');
  assert.deepEqual([mdp.value, mdp.metrics.digital, mdp.metrics.photo], [91.02, 93.51, 90.08]);
  assert.equal(fromReport('wild-v15-baidu').value, 91.18);
  assert.equal(fromReport('cmlocrbench-baidu').value, 0.868);
  assert.equal(fromReport('cmlocrbench-baidu').evidence, 'vendor_internal');
  for (const panel of ['mdp-baidu-2810', 'wild-v15-baidu', 'cmlocrbench-baidu']) {
    assert.equal(fromReport(panel).comparable, false);
    assert.equal(data.tests.find((t) => t.id === panel).aggregate_eligible, false);
  }
  for (const panel of ['mdp-private', 'mdp-public', 'wild']) {
    assert.ok(!data.resultsByKey[id + '|' + panel]?.some((row) => row.source_id === paper));
  }
  const real = fromReport('real5').metrics;
  assert.deepEqual(
    [real.overall, real.scanning, real.warping, real.screen_photo, real.illumination, real.skew],
    [94.67, 95.08, 94.58, 94.53, 94.38, 94.78]
  );
});

test('PaddleOCR-VL-1.8 Table 8 binds each A100 throughput to page concurrency', () => {
  const records = data.throughput.filter((r) => r.model === id && r.source_id === paper);
  assert.deepEqual(
    records.map((r) => [r.concurrency, r.pages_per_second]).sort((a, b) => a[0] - b[0]),
    [
      [16, 3.22],
      [100, 3.87],
      [160, 4.34]
    ]
  );
  assert.ok(records.every((r) => r.hardware.includes('A100') && !r.cost_eligible));
  const d = deployment(
    { throughput: records },
    data.models.find((m) => m.id === id)
  );
  assert.equal(d.speed.concurrency, 160);
  assert.equal(d.cost.value, null);
});
