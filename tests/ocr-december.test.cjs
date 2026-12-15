const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadOCR } = require('../lib/load.cjs');
const Rank = require('../lib/ranking.cjs');
const { graph } = require('../src/assets/js/pairwise-ranking.js');
const { deployment } = require('../src/assets/js/ocr-comparison.js');

const data = loadOCR();
const pb2 = 'parsebench-2-20261210';
const paddle = 'paddleocr-vl-1-8';
const result = (id, panel) => Rank.choose(data, id, panel);
const model = (id) => data.models.find((m) => m.id === id);

test('December 10 ParseBench-2 import matches the selected verified leaderboard rows and six dimensions', () => {
  const source = 'parsebench2-8e35927';
  assert.match(
    data.sources[source].url,
    /8e359277adf6afd2a856aa9aba0372df1fcffa40\/leaderboard-v2\.csv$/
  );
  const csv = fs
    .readFileSync('tests/fixtures/parsebench-2-8e35927.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1);
  const records = data.rawRecords.filter((r) => r.source_id === source && r.benchmark === pb2);
  assert.equal(records.length, csv.length);
  assert.equal(new Set(records.map((r) => r.model)).size, csv.length);
  for (const line of csv) {
    const [name, , overall, text, formatting, tables, charts, grounding, forms, , verified] =
      line.split(',');
    assert.equal(verified, 'yes');
    const entry = records.find((r) => r.source_model_label === name);
    assert.ok(entry, name);
    assert.match(entry.results_revision, /^(?:[a-f0-9]{40}|refs\/pr\/27)$/);
    assert.deepEqual(
      entry.metrics,
      {
        overall: +overall,
        text: +text,
        formatting: +formatting,
        tables: +tables,
        charts: +charts,
        grounding: +grounding,
        forms: +forms
      },
      name
    );
  }
});

test('Published ParseBench-2 rescore and older reports stay separate, with one family comparison per pair', () => {
  assert.equal(result('ocria-1-open', pb2).value, 85.8);
  assert.equal(model('ocria-1-open').ranking_identity, model('ocria-1').ranking_identity);
  assert.equal(model('ocria-1-open').access, 'open');
  assert.equal(model('ocria-1').access, 'closed');
  for (const id of ['ocria-1', 'chandra-2-7-accurate', 'chandra-2-7-balanced'])
    assert.ok(!result(id, pb2));
  assert.equal(result('chandra-2-open', pb2).value, 78.9);
  assert.equal(result(paddle, pb2).value, 74.22);
  assert.equal(result(paddle, 'parsebench-2-v211').value, 74.54);
  for (const panel of ['parsebench-2-v211', 'parsebench-2-v208-rakedoc'])
    assert.equal(data.tests.find((t) => t.id === panel).aggregate_eligible, false);
  const pair = ['chandra-2-open', 'lightonocr-3-4b'];
  for (const id of pair) assert.ok(result(id, 'parsebench-published-9af4102'));
  const { edges } = graph(data, pair.map(model), Rank.choose);
  assert.deepEqual(
    edges.filter((e) => e.family === 'parsebench').map((e) => e.test.id),
    [pb2]
  );
});

test('OmniDocBench confirmed reruns take priority over local scores, even when lower', () => {
  for (const [id, score, issue] of [
    [paddle, 97.43, 283],
    ['ki-ocr-1-3b', 97.27, 281],
    ['minicpm-ocr-1-0', 96.44, 270],
    ['sangfor-ocr', 97.12, 267],
    ['youtu-parsing-omni', 97.11, 271],
    ['ovisocr3', 96.6861, 272]
  ]) {
    const row = result(id, 'omnidoc-v16');
    assert.equal(row.value, score);
    assert.equal(row.evidence, 'official');
    assert.equal(row.measurement_operator, 'OmniDocBench maintainers');
    assert.ok(row.verification_url.includes('/issues/' + issue + '#issuecomment-'));
  }
  assert.ok(!result('ki-ocr-1-3b', 'real5'));
  assert.equal(result('minicpm-ocr-1-0', 'real5').value, 93.75);
  assert.equal(result('minicpm-ocr-1-0', 'wild-openbmb-rotated').comparable, false);
});

test('Hosted modes keep standard pricing separate from training discounts and worker latency', () => {
  for (const [id, overall, standard, discount] of [
    ['chandra-2-7-accurate', 94.4, 10, 7.5],
    ['chandra-2-7-balanced', 93.5, 4, 3],
    ['lumen-parse-flash', 93.6, 1.33, 1]
  ]) {
    assert.equal(
      result(id, id === 'lumen-parse-flash' ? 'omniparse-lumen-flash' : 'omniparse-chandra27')
        .value,
      overall
    );
    assert.equal(deployment(data, model(id)).cost.value, standard);
    assert.ok(
      data.pricing.some(
        (p) => p.model === id && p.comparison_default === false && p.usd_per_1000_pages === discount
      )
    );
  }
  const lumen = deployment(data, model('lumen-parse-flash'));
  assert.equal(lumen.speed, null);
  assert.equal(lumen.records[0].p90_seconds_per_page, 2.66);
  assert.equal(deployment(data, model('ocria-1-5-4b-agentic')).cost.value, 12.5);
  assert.equal(deployment(data, model('ocria-1-5-2b-cost-effective')).cost.value, 3.75);
  assert.equal(result('ocria-nano-1-5', 'olmocr').metrics.old_scans_math, 0);
  for (const [id, pages] of [
    ['granite-docling-v2-500m', 14.2],
    ['granite-docling-v2-2b', 6.8],
    ['minicpm-ocr-1-0', 1.217],
    ['ocria-nano-1-5', 26.4]
  ]) {
    const d = deployment(data, model(id));
    assert.equal(d.speed.pages_per_second, pages);
    assert.equal(d.cost.value, null);
  }
});

test('The Indra CPU comparison with 19 omitted pages remains context only', () => {
  const panel = 'omniparse-indra12-cpu';
  assert.equal(data.tests.find((t) => t.id === panel).aggregate_eligible, false);
  assert.equal(result('indra-ocr-1-2', 'omniparse-indra12').value, 78.9);
  assert.equal(result('indra-ocr-1-2', panel).value, 78.8);
  const other = result('pp-structurev3', panel);
  assert.equal(other.comparable, false);
  assert.match(other.dataset_scope, /19 stalled pages/);
});
