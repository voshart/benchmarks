/* Deployment scenarios, never observations of the accuracy-tested configuration.
 * No estimated value is written to source records or used in quality ranking.
 */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BenchmarkSpeechEstimates = api;
})(globalThis, () => {
  const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
  const hub = (value) => (typeof value === 'string' ? value.toLowerCase() : '');
  const reference = Object.freeze({
    hardware: 'm4-max',
    runtime: 'transcribe.cpp metal / Q8_0',
    batch_size: 1
  });
  const m4Names = { 'm4-max': 'M4 Max', 'm4-pro': 'M4 Pro', m4: 'M4' };
  const whisperSource = 'https://github.com/openai/whisper#available-models-and-languages';

  // Reviewed format conversions only; never strip suffixes or infer family identity.
  const reviewedLineages = {
    'qwen/qwen3-asr-0.6b-hf': {
      model: 'qwen3-asr-0-6b-hf',
      upstream_hub_id: 'Qwen/Qwen3-ASR-0.6B',
      verified_on: '2026-10-22',
      sources: [
        'https://huggingface.co/Qwen/Qwen3-ASR-0.6B-hf',
        'https://github.com/huggingface/transformers/blob/main/src/transformers/models/qwen3_asr/convert_qwen3_asr_to_hf.py'
      ],
      note: 'Official Transformers-native conversion of the original Qwen3-ASR-0.6B release. Alternate original-checkpoint Q8 deployment, not measured HF speed. Exact evaluated revision/tensor identity is unverified; precision, engine and prompts differ.'
    },
    'qwen/qwen3-asr-1.7b-hf': {
      model: 'qwen3-asr-1-7b-hf',
      upstream_hub_id: 'Qwen/Qwen3-ASR-1.7B',
      verified_on: '2026-10-22',
      sources: [
        'https://huggingface.co/Qwen/Qwen3-ASR-1.7B-hf',
        'https://github.com/huggingface/transformers/blob/main/src/transformers/models/qwen3_asr/convert_qwen3_asr_to_hf.py'
      ],
      note: 'Official Transformers-native conversion of the original Qwen3-ASR-1.7B release. Alternate original-checkpoint Q8 deployment, not measured HF speed. Exact evaluated revision/tensor identity is unverified; precision, engine and prompts differ.'
    },
    'funaudiollm/fun-asr-nano-2512-hf': {
      model: 'stt-funaudiollm-fun-asr-nano-2512-hf',
      upstream_hub_id: 'FunAudioLLM/Fun-ASR-Nano-2512',
      verified_on: '2026-10-22',
      sources: [
        'https://huggingface.co/FunAudioLLM/Fun-ASR-Nano-2512-hf',
        'https://github.com/huggingface/transformers/blob/main/src/transformers/models/fun_asr_nano/convert_fun_asr_nano_to_hf.py',
        'https://github.com/handy-computer/transcribe.cpp/blob/9f102d1ab18d01c0e21f9b3465531360c888251d/docs/porting/families/funasr_nano.md'
      ],
      note: 'Official HF conversion of Fun-ASR-Nano-2512. Both this HF export and the measured Q8 port omit auxiliary CTC inference and generate transcription through the LLM. Alternate deployment only: exact evaluated revision/tensor identity is unverified; precision, engine and prompts differ. Not an estimate for CTC timestamps or diarization.'
    }
  };

  function documentedVram(model) {
    // Exact upstream models only. Not distillations, conversions, fine-tunes,
    // hosted APIs or alternative engines whose allocation may differ.
    if (model.configuration_kind === 'runtime_conversion') return null;
    const match =
      /^openai\/whisper-(tiny(?:\.en)?|base(?:\.en)?|small(?:\.en)?|medium(?:\.en)?|large-v3|large-v3-turbo)$/.exec(
        hub(model.hub_id)
      );
    if (!match) return null;
    const name = match[1];
    const gb =
      name === 'large-v3-turbo'
        ? 6
        : name === 'large-v3'
          ? 10
          : { tiny: 1, base: 1, small: 2, medium: 5 }[name.split('.')[0]];
    return {
      gb,
      source_url: whisperSource,
      runtime: 'OpenAI PyTorch',
      approximate: true,
      status: 'author_reported',
      note: 'Approximate upstream runtime requirement, not measured Q8/Metal memory.'
    };
  }

  function measure(model, records, { reference = false, clipSpan = false } = {}) {
    const first = records[0];
    return {
      low: Math.min(...records.map((record) => record.rtfx)),
      high: Math.max(...records.map((record) => record.rtfx)),
      unit: 'rtfx',
      model: model.id,
      records,
      hardware: first.hardware,
      hardware_label: m4Names[first.hardware],
      runtime: first.runtime,
      batch_size: first.batch_size,
      engine_sha: first.engine_sha,
      kind: clipSpan ? 'two_clip_span' : 'published_m4_workload',
      reference,
      approximate: records.some((record) => record.approximate),
      confidence_interval: false,
      load_time_included: false,
      note: clipSpan ? 'Observed span of two short clips.' : first.note
    };
  }

  function measuredM4(data, model) {
    const records = (data.throughput || []).filter(
      (r) =>
        r.model === model.id &&
        Object.hasOwn(m4Names, r.hardware) &&
        r.batch_size === 1 &&
        r.status === 'observed' &&
        r.evidence !== 'assumed' &&
        r.load_time_included === false &&
        r.feature_extraction_included === true &&
        positive(r.rtfx)
    );
    for (const hardware of ['m4-max', 'm4']) {
      for (const backend of ['metal', 'cpu']) {
        const runtime = `transcribe.cpp ${backend} / Q8_0`;
        const clips = records.filter(
          (r) =>
            r.test_id === 'handy-single-clip-speed' &&
            r.hardware === hardware &&
            r.runtime === runtime
        );
        if (
          clips.length !== 2 ||
          !clips[0].engine_sha ||
          clips[0].engine_sha !== clips[1].engine_sha
        )
          continue;
        // A pair is the reference clips, or one explicit catalog language's short/long pair.
        const samples = clips
          .map((r) => r.sample)
          .sort()
          .join('/');
        const standard = samples === 'dots/jfk';
        if (!standard && !/^([a-z-]+)-long\/\1-short$/.test(samples)) continue;
        return measure(model, clips, {
          reference: standard && hardware === reference.hardware && runtime === reference.runtime,
          clipSpan: true
        });
      }
    }
    for (const test of data.tests || []) {
      if (test.m4_deployment !== true) continue;
      const timings = records.filter((r) => r.test_id === test.id && r.source_id === test.source);
      const first = timings[0];
      if (
        first &&
        timings.every(
          (r) =>
            r.runtime === first.runtime &&
            r.hardware === first.hardware &&
            r.engine_sha === first.engine_sha
        )
      )
        return measure(model, timings);
    }
    return null;
  }

  function projectedM4(data, model) {
    const inputs = data.m4Estimates;
    const target = inputs?.models[model.id];
    if (!target) return null;
    const anchor = measuredM4(data, { id: inputs.reference_model });
    if (!anchor?.reference) return null;
    const ratios = Object.entries(inputs.reference_gpu_rtfx)
      .map(([split, rtfx]) => target.gpu_rtfx[split] / rtfx)
      .sort((a, b) => a - b);
    const ratio = ratios[Math.floor(ratios.length / 2)];
    const estimate = ((anchor.low + anchor.high) / 2) * ratio;
    return {
      low: estimate / target.range_factor,
      high: estimate * target.range_factor,
      estimate,
      model: model.id,
      kind: 'm4_projection',
      status: 'assumed',
      approximate: true,
      hardware_label: anchor.hardware_label,
      runtime: 'Hypothetical optimized single-stream Mac runtime',
      source_id: target.source,
      reference_gpu_source: inputs.reference_gpu_source,
      anchor,
      ratio,
      range_factor: target.range_factor,
      note: target.note
    };
  }

  function getDeployment(data, model, size, { hourlyRate = 1 } = {}) {
    if (typeof model === 'string') model = (data.models || []).find((m) => m.id === model);
    if (!model || model.access !== 'open') return null;
    let speed = measuredM4(data, model);
    if (speed) speed = { ...speed, status: 'observed', proxy: false };
    else if (model.configuration_kind !== 'runtime_conversion' && hub(model.hub_id)) {
      const reviewed = reviewedLineages[hub(model.hub_id)];
      const lineage = reviewed?.model === model.id ? reviewed : null;
      const upstream = hub(lineage?.upstream_hub_id || model.hub_id);
      const candidates = (data.models || []).filter(
        (m) =>
          m.access === 'open' &&
          m.configuration_kind === 'runtime_conversion' &&
          hub(m.upstream_hub_id) === upstream &&
          (!model.model_revision ||
            (m.upstream_commit &&
              model.model_revision.toLowerCase().startsWith(m.upstream_commit.toLowerCase())))
      );
      if (candidates.length === 1) {
        const span = measuredM4(data, candidates[0]);
        if (span)
          speed = {
            ...span,
            status: 'assumed',
            proxy: true,
            upstream_hub_id: candidates[0].upstream_hub_id,
            upstream_commit: candidates[0].upstream_commit || null,
            lineage: lineage ? { ...lineage, sources: lineage.sources.slice() } : null,
            note: span.note
          };
      }
    }
    if (!speed && model.m4_deployment_id) {
      const alternate = (data.models || []).find((m) => m.id === model.m4_deployment_id);
      const upstream = hub(model.upstream_hub_id || model.hub_id);
      if (
        upstream &&
        alternate?.access === 'open' &&
        alternate.configuration_kind === 'runtime_conversion' &&
        hub(alternate.upstream_hub_id) === upstream
      ) {
        const reported = measuredM4(data, alternate);
        if (reported)
          speed = { ...reported, status: 'assumed', proxy: true, named_upstream_only: true };
      }
    }
    speed ??= projectedM4(data, model);
    const cost =
      speed?.reference && positive(hourlyRate)
        ? {
            status: 'assumed',
            low: hourlyRate / speed.high,
            high: hourlyRate / speed.low,
            hourlyRate,
            unit: 'usd_per_audio_hour',
            utilization: 1,
            market_price: false,
            note: 'Illustrative reference-machine hourly cost at 100% utilization; excludes loading, idle time and rental minimums. Not an API tariff.'
          }
        : null;
    const memory = positive(size?.parameters_million)
      ? {
          status: 'assumed',
          fp16_weights_gb: size.parameters_million * 0.002,
          kind: 'weights_only_floor',
          runtime_extra: true,
          precision: 'FP16',
          unit: 'decimal_GB',
          parameter_record: size.field_records?.parameters_million || size,
          documented_vram: documentedVram(model),
          note: 'Hypothetical FP16 weights only: total parameters × 2 bytes. Runtime, activations and buffers are extra; not total VRAM or actual quantized memory.'
        }
      : null;
    return speed || memory ? { status: speed?.status || 'assumed', speed, cost, memory } : null;
  }
  return { getDeployment, reference };
});
