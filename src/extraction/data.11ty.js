module.exports = class {
  data() {
    return { permalink: '/extraction/data.json', eleventyExcludeFromCollections: true };
  }
  render() {
    const data = require('../../lib/load-extraction.cjs').loadExtraction();
    return JSON.stringify({
      ...data,
      overview: require('../../lib/extraction-deployment.cjs').addDeployment(
        require('../../lib/extraction-index.cjs').buildIndex(data),
        data.deployment
      )
    });
  }
};
