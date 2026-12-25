const { loadExtraction, prepareReport } = require('../../lib/load-extraction.cjs');
const { buildIndex } = require('../../lib/extraction-index.cjs');
module.exports = () => {
  const data = loadExtraction();
  return { ...data, reports: [buildIndex(data), ...data.reports].map(prepareReport) };
};
