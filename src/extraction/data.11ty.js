module.exports = class {
  data() {
    return { permalink: '/extraction/data.json', eleventyExcludeFromCollections: true };
  }
  render() {
    return JSON.stringify(require('../../lib/load-extraction.cjs').loadExtraction());
  }
};
