const { loadExtraction, prepareReport } = require('../../lib/load-extraction.cjs');
module.exports = () => {
  const data = loadExtraction();
  return {
    ...data,
    reports: [data.overview, ...data.variants, ...data.reports].map(prepareReport)
  };
};
