const assert = require('node:assert/strict');

function downloadLabel(bytes) {
  for (const [unit, scale] of [
    ['GB', 1e9],
    ['MB', 1e6],
    ['KB', 1e3]
  ]) {
    if (bytes >= scale) return (bytes / scale).toFixed(bytes >= scale * 10 ? 1 : 2) + ' ' + unit;
  }
  return bytes + ' B';
}

function prepareDeployment(data, tools) {
  const { pages, anchor, referencePagesPerSecond, entries } = data;
  assert(
    Number.isInteger(pages) &&
      pages > 0 &&
      Number.isFinite(referencePagesPerSecond) &&
      referencePagesPerSecond > 0
  );
  const deployments = new Map();
  for (const entry of entries) {
    const { tool, kind, bytes, rounds } = entry;
    assert(tools.has(tool) && !deployments.has(tool), 'Unmatched or duplicate deployment ' + tool);
    assert(
      entry.version && entry.runtime && entry.method && new URL(entry.url).protocol === 'https:'
    );
    assert(['npm', 'Python', 'Rust', 'Weights'].includes(kind));
    assert(Number.isSafeInteger(bytes) && bytes > 0, 'Invalid download ' + tool);
    const output = { ...entry, download: downloadLabel(bytes) };
    if (rounds) {
      assert.equal(rounds.length, 3);
      for (const [ms, empty, errors] of rounds) {
        assert(Number.isFinite(ms) && ms > 0, 'Invalid elapsed time');
        assert(
          Number.isInteger(empty) &&
            Number.isInteger(errors) &&
            empty >= 0 &&
            errors >= 0 &&
            errors <= pages / 10 &&
            empty + errors < pages,
          'Invalid attempts'
        );
      }
      const median = [...rounds].sort((a, b) => a[0] - b[0])[1];
      output.measured = (pages * 1000) / median[0];
      output.msPerPage = median[0] / pages;
      output.empty = median[1];
      output.errors = median[2];
    }
    deployments.set(tool, output);
  }
  const baseline = deployments.get(anchor)?.measured;
  assert(baseline, 'Missing reference timing');
  for (const entry of deployments.values()) {
    if (entry.measured) entry.normalized = (entry.measured / baseline) * referencePagesPerSecond;
  }
  return deployments;
}

// Join after scoring. Neither throughput nor archive bytes change the quality cohorts.
function addDeployment(
  report,
  profile,
  mapped = prepareDeployment(profile, new Set(report.rows.map((row) => row.name)))
) {
  const columns = [
    {
      id: 'download',
      label: 'Download',
      unit: 'bytes',
      lower: true,
      resource: true,
      description: 'Compressed package, native build estimate (≈) or weights only'
    },
    {
      id: 'speed',
      label: 'Pages/s',
      unit: 'speed',
      lower: false,
      resource: true,
      description: 'Pages attempted per second on one warm CPU worker'
    }
  ];
  return {
    ...report,
    columns: [...report.columns.slice(0, 2), ...columns, ...report.columns.slice(2)],
    rows: report.rows.map((row) => {
      const deployment = mapped.get(row.name);
      const values = [
        ...row.values.slice(0, 2),
        deployment?.bytes ?? null,
        deployment?.normalized ?? null,
        ...row.values.slice(2)
      ];
      return { ...row, values, deployment };
    })
  };
}

module.exports = { prepareDeployment, addDeployment, downloadLabel };
