const { loadExtraction, prepareReport } = require('../../lib/load-extraction.cjs');
const { buildIndex } = require('../../lib/extraction-index.cjs');
const { addDeployment } = require('../../lib/extraction-deployment.cjs');
module.exports = () => {
  const data = loadExtraction();
  return {
    ...data,
    reports: [addDeployment(buildIndex(data), data.deployment), ...data.reports].map(prepareReport)
  };
};
