module.exports = class {
  data() {
    return { permalink: '/extraction/data.json', eleventyExcludeFromCollections: true };
  }
  render() {
    const data = require('../../lib/load-extraction.cjs').loadExtraction();
    return JSON.stringify(data);
  }
};
