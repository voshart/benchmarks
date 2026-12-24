const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Estimates = require('../src/assets/js/speech-estimates.js');
const Speech = require('../src/assets/js/speech.js');
const loadData = require('../src/_data/stt.cjs');
const data = loadData();
const model = data.models.find((m) => m.id === 'stt-openai-whisper-large-v3');
const size = Speech.selectSize(data, model.id);

test('exact upstream proxy retains observations, clip span and reciprocal cost', () => {
  const before = JSON.stringify(data);
  const result = Estimates.getDeployment(data, model, size, { hourlyRate: 2 });
  assert.equal(result.status, 'assumed');
  assert.equal(result.speed.proxy, true);
  assert.equal(result.speed.model, 'stt-handy-whisper-large-v3-q8-0');
  assert.deepEqual([result.speed.low, result.speed.high], [14.76, 19.74]);
  assert.equal(result.speed.confidence_interval, false);
  assert.equal(result.cost.low, 2 / 19.74);
  assert.equal(result.cost.high, 2 / 14.76);
  assert.equal(result.cost.market_price, false);
  assert.equal(result.memory.fp16_weights_gb, size.parameters_million * 0.002);
  assert.equal(result.memory.runtime_extra, true);
  assert.equal(result.memory.documented_vram.gb, 10);
  assert.equal(JSON.stringify(data), before);
});

test('same exact Q8 model is observed span, with only cost/memory assumed', () => {
  const id = 'stt-handy-whisper-large-v3-q8-0';
  const result = Estimates.getDeployment(data, id, Speech.selectSize(data, id));
  assert.equal(result.status, 'observed');
  assert.equal(result.speed.proxy, false);
  assert.equal(result.cost.status, 'assumed');
  assert.equal(result.memory.documented_vram, null);
});

test('closed API, unknown model and fuzzy HF aliases do not receive speed proxies', () => {
  assert.equal(Estimates.getDeployment(data, { ...model, access: 'closed' }, size), null);
  assert.equal(Estimates.getDeployment(data, 'absent', size), null);
  for (const id of [
    'niagara-9m-batch-en',
    'stt-google-gemma-4-e4b-it',
    'stt-thestageai-thewhisper-large-v3-turbo'
  ]) {
    const result = Estimates.getDeployment(data, id, Speech.selectSize(data, id));
    assert.equal(result?.speed ?? null, null, id);
  }
});

test('matching is case insensitive but otherwise exact; no conflicting conversion selection', () => {
  assert.ok(
    Estimates.getDeployment(data, { ...model, hub_id: model.hub_id.toUpperCase() }, size).speed
  );
  const duplicate = {
    ...data.models.find((m) => m.id === 'stt-handy-whisper-large-v3-q8-0'),
    id: 'duplicate'
  };
  assert.equal(
    Estimates.getDeployment({ ...data, models: [...data.models, duplicate] }, model, size).speed,
    null
  );
});

test('panel rejects incomplete, wrong hardware, runtime, batch, assumed and mixed revision clips', () => {
  for (const change of [
    { hardware: 'm5' },
    { runtime: 'other' },
    { batch_size: 128 },
    { status: 'assumed' },
    { engine_sha: 'other' },
    { rtfx: 0 },
    { load_time_included: true }
  ]) {
    const throughput = data.throughput
      .filter((r) => r.hardware === 'm4-max' && r.runtime.includes('metal'))
      .map((r) =>
        r.model === 'stt-handy-whisper-large-v3-q8-0' && r.sample === 'jfk'
          ? { ...r, ...change }
          : r
      );
    assert.equal(
      Estimates.getDeployment({ ...data, throughput }, model, size).speed,
      null,
      JSON.stringify(change)
    );
  }
});

test('M4 fallbacks retain their documented workload and leave reference cost empty', () => {
  const variant = 'stt-handy-whisper-large-v3-q8-0';
  const throughput = data.throughput.filter((record) => record.hardware === 'm4');
  const base = Estimates.getDeployment({ ...data, throughput }, variant, null);
  assert.equal(base.speed.hardware_label, 'M4');
  assert.equal(base.speed.proxy, false);
  assert.equal(base.cost, null);

  const cohere = Estimates.getDeployment(data, 'stt-cohere-transcribe-2-fast-gpu', null);
  assert.equal(cohere.speed.status, 'assumed');
  assert.equal(cohere.speed.hardware_label, 'M4 Pro');
  assert.equal(cohere.speed.low, 86);
  assert.equal(cohere.speed.high, 86);
  assert.equal(cohere.speed.model, 'stt-fonia-cohere-transcribe-2-int8');
  assert.equal(cohere.cost, null);

  const nano = Estimates.getDeployment(data, 'stt-cohere-transcribe-2-nano-fast-gpu', null);
  assert.equal(nano.speed.hardware_label, 'M4 Pro');
  assert.ok(nano.speed.approximate);
  assert.ok(
    nano.speed.records.every((record) => record.source_id === 'tidy-parrot-m4-pro-warm-clips')
  );
});

test('additional M4 catalog cells preserve exact revision, hardware, backend and wall timings', () => {
  const snapshot = require('../data/stt/evidence/handy-m4-catalog-followup.json');
  const models = new Map(data.models.map((record) => [record.id, record]));
  for (const entry of snapshot.entries) {
    const model = models.get(entry.model);
    assert.equal(model.upstream_commit, entry.upstream_commit);
    assert.equal(data.sources[entry.source_id].revision, snapshot.revision);
    const timing = data.throughput.filter((record) => record.source_id === entry.source_id);
    assert.equal(timing.length, entry.cells.length);
    for (const record of timing) {
      const cell = entry.cells.find(
        (item) =>
          item.machine === record.hardware &&
          item.sample === record.sample &&
          record.runtime === `transcribe.cpp ${item.backend} / Q8_0`
      );
      assert.equal(record.rtfx, cell.xrt_wall);
      assert.equal(record.wall_ms, cell.wall_ms);
      assert.equal(record.engine_sha, cell.engine_sha);
    }
  }
});

test('GPU-derived M4 estimates stay conditional and yield to a measured workload', () => {
  const inputs = data.m4Estimates;
  const table = Speech.build(data, { compact: true });
  const observedAnchor = [36.16, 44.31];
  for (const [id, input] of Object.entries(inputs.models)) {
    const row = table.rows.find((item) => item.id === id);
    const speed = row.deployment.speed;
    assert.equal(speed.status, 'assumed');
    assert.equal(speed.kind, 'm4_projection');
    assert.equal(speed.hardware_label, 'M4 Max');
    assert.equal(row.deployment.cost, null);
    assert.equal(speed.source_id, input.source);
    assert.deepEqual([speed.anchor.low, speed.anchor.high], observedAnchor);
    assert.equal(speed.low, speed.estimate / input.range_factor);
    assert.equal(speed.high, speed.estimate * input.range_factor);
    const midpoint = (observedAnchor[0] + observedAnchor[1]) / 2;
    const ratios = Object.entries(inputs.reference_gpu_rtfx)
      .map(([split, value]) => input.gpu_rtfx[split] / value)
      .sort((a, b) => a - b);
    assert.equal(speed.estimate, ratios[2] * midpoint);
    const html = Speech.renderRows({ ...table, rows: [row] }, data);
    assert.match(html, /M4 Max · estimate/);
    assert.match(html, /Low-confidence estimate/);
    assert.match(html, /Qwen CSV omits hardware details/);
  }
  const id = Object.keys(inputs.models)[0];
  const anchorRows = data.throughput.filter(
    (record) =>
      record.model === inputs.reference_model &&
      record.hardware === 'm4-max' &&
      record.runtime.includes('metal')
  );
  const newMeasurement = {
    ...data,
    throughput: [...data.throughput, ...anchorRows.map((record) => ({ ...record, model: id }))]
  };
  assert.equal(Estimates.getDeployment(newMeasurement, id, null).speed.status, 'observed');
  const missingAnchor = {
    ...data,
    throughput: data.throughput.filter((record) => record.model !== inputs.reference_model)
  };
  assert.equal(Estimates.getDeployment(missingAnchor, id, Speech.selectSize(data, id)).speed, null);
});

test('memory is a parameter floor, never file-size VRAM; exact Whisper documentation only', () => {
  const noSize = Estimates.getDeployment(data, model, { download_mb: 999 });
  assert.equal(noSize.memory, null);
  const turbo = Estimates.getDeployment(data, 'whisper-large-v3-turbo', {
    parameters_million: 809
  });
  assert.equal(turbo.memory.documented_vram.gb, 6);
  const distil = Estimates.getDeployment(
    data,
    { ...model, hub_id: 'distil-whisper/distil-large-v3.5' },
    { parameters_million: 800 }
  );
  assert.equal(distil.memory.documented_vram, null);
  assert.equal(Estimates.getDeployment(data, model, size, { hourlyRate: -1 }).cost, null);
  assert.equal(Estimates.getDeployment(data, model, size, { hourlyRate: Infinity }).cost, null);
});

test('browser UMD export matches CommonJS deployment calculations', () => {
  const context = {};
  vm.runInNewContext(
    fs.readFileSync(require.resolve('../src/assets/js/speech-estimates.js'), 'utf8'),
    context
  );
  assert.equal(typeof context.BenchmarkSpeechEstimates.getDeployment, 'function');
  const actual = Estimates.getDeployment(data, model, size);
  const browser = context.BenchmarkSpeechEstimates.getDeployment(data, model, size);
  assert.equal(JSON.stringify(browser), JSON.stringify(actual));
});

test('three reviewed HF lineages add alternate deployments, never measured HF speed', () => {
  const cases = [
    ['qwen3-asr-0-6b-hf', 61.54, 72.46],
    ['qwen3-asr-1-7b-hf', 36.16, 44.31],
    ['stt-funaudiollm-fun-asr-nano-2512-hf', 72.05, 79.98]
  ];
  const before = JSON.stringify(data);
  for (const [id, low, high] of cases) {
    const m = data.models.find((m) => m.id === id),
      result = Estimates.getDeployment(data, m, Speech.selectSize(data, id));
    assert.equal(result.speed.status, 'assumed');
    assert.equal(result.speed.proxy, true);
    assert.deepEqual([result.speed.low, result.speed.high], [low, high]);
    assert.ok(result.speed.lineage.sources.length >= 2);
    assert.match(result.speed.lineage.note, /unverified/);
    assert.equal(result.cost.high, 1 / low);
    assert.equal(result.speed.records.length, 2);
    const html = Speech.renderRows(
      {
        ...Speech.build(data, { compact: true }),
        rows: Speech.build(data).rows.filter((r) => r.id === id)
      },
      data
    );
    assert.match(html, /Deployment lineage/);
    assert.match(html, /Official model card/);
    assert.equal(Estimates.getDeployment(data, { ...m, id: 'unreviewed-copy' }, null), null);
    assert.equal(
      Estimates.getDeployment(data, { ...m, hub_id: m.hub_id + '-fine-tuned' }, null),
      null
    );
  }
  assert.equal(JSON.stringify(data), before);
  const noLineages = structuredClone(data);
  for (const m of noLineages.models)
    if (cases.some(([id]) => id === m.id)) m.hub_id += '-unreviewed';
  const rank = (r) => r.rows.map((x) => [x.id, x.benchmarkRank, x.benchmarkValue]);
  assert.deepEqual(rank(Speech.build(data)), rank(Speech.build(noLineages)));
});
