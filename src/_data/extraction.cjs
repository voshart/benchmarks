const { loadExtraction, prepareReport } = require('../../lib/load-extraction.cjs');
module.exports = () => {
  const data = loadExtraction();
  return { ...data, reports: data.reports.map(prepareReport) };
};
