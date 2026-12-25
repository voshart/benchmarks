const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const id = process.argv[2];
const pkg = createRequire(path.resolve('deps', id, 'package.json'));
const urls = fs.readFileSync('run/urls.txt', 'utf8').trim().split('\n');
const pages = urls.map((_, i) => fs.readFileSync('run/' + i + '.html', 'utf8'));
global.fetch = () => {
  throw Error('Offline test');
};
async function main() {
  let extract;
  if (id === 'webforai') {
    const { htmlToMarkdown } = pkg('webforai');
    extract = (html, url) => htmlToMarkdown(html, { url, baseUrl: url });
  } else if (id === 'defuddle') {
    const { parseHTML } = pkg('linkedom');
    const { Defuddle } = await import(
      pathToFileURL(path.resolve('deps/defuddle/node_modules/defuddle/dist/node.js'))
    );
    extract = async (html, url) =>
      (await Defuddle(parseHTML(html).document, url, { markdown: true, useAsync: false })).content;
  } else {
    let turndown;
    if (id !== 'mozilla') {
      turndown = new (pkg('turndown'))({
        headingStyle: 'atx',
        codeBlockStyle: 'fenced',
        bulletListMarker: '-'
      });
      turndown.use(pkg('turndown-plugin-gfm').gfm);
    }
    if (id === 'turndown') extract = (html) => turndown.turndown(html);
    else {
      const { JSDOM, VirtualConsole } = pkg('jsdom');
      const { Readability } = pkg('@mozilla/readability');
      const virtualConsole = new VirtualConsole();
      extract = (html, url) => {
        const { window } = new JSDOM(html, { url, virtualConsole });
        try {
          const a = new Readability(window.document).parse();
          return !a ? '' : turndown ? turndown.turndown(a.content) : a.textContent;
        } finally {
          window.close();
        }
      };
    }
  }
  const results = [];
  for (let r = 0; r <= 3; r++) {
    let blanks = 0,
      errors = 0;
    const start = performance.now();
    for (let i = 0; i < pages.length; i++) {
      try {
        const result = await extract(pages[i], urls[i]);
        if (!result?.trim()) blanks++;
      } catch (e) {
        if (errors++ === 0) console.error(String(e).slice(0, 180));
      }
      await new Promise((resolve) => setImmediate(resolve));
    }
    const record = [Number((performance.now() - start).toFixed(3)), blanks, errors];
    console.log(id, r, record);
    if (r > 0) results.push(record);
  }
  fs.writeFileSync('run/' + id + '.json', JSON.stringify(results));
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
