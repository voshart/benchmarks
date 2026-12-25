import sys, time, json, logging
from pathlib import Path
tool = sys.argv[1]
sys.path.insert(0, str((Path('deps') / tool / 'packages').resolve()))

def offline(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('offline test')
sys.addaudithook(offline)
logging.disable(logging.CRITICAL)
urls = Path('run/urls.txt').read_bytes().decode().splitlines()
pages = [Path(f'run/{i}.html').read_bytes().decode() for i in range(len(urls))]
assert len(pages) == 181

if tool == 'traf':
    import trafilatura

    def extract(html, url):
        return trafilatura.extract(html, url=url, output_format='markdown')

elif tool == 'jus':
    import justext
    stop = justext.get_stoplist('English')

    def extract(html, url):
        return ' '.join((p.text for p in justext.justext(html, stop, 50, 200, 0.1, 0.2, 0.2, 200, True) if not p.is_boilerplate))

elif tool == 'resili':
    from resiliparse.extract.html2text import extract_plain_text

    def extract(html, url):
        return extract_plain_text(html, main_content=True)

elif tool == 'html2text':
    import html2text

    def extract(html, url):
        h = html2text.HTML2Text()
        h.ignore_links = h.ignore_images = True
        return h.handle(html)

elif tool == 'lxml':
    from readability import Document

    def extract(html, url):
        return Document(html, url=url).summary(html_partial=True)

elif tool == 'boiler':
    from boilerpy3 import extractors
    ex = extractors.ArticleExtractor()

    def extract(html, url):
        return ex.get_content(html)

elif tool == 'soup':
    from bs4 import BeautifulSoup

    def extract(html, url):
        return BeautifulSoup(html, 'html.parser').get_text()

elif tool == 'inscriptis':
    from inscriptis import get_text

    def extract(html, url):
        return get_text(html)

elif tool == 'htmltext':
    import html_text

    def extract(html, url):
        return html_text.extract_text(html)

elif tool == 'goose':
    from goose3 import Goose
    g = Goose({'enable_image_fetching': False})

    def extract(html, url):
        return g.extract(raw_html=html).cleaned_text

elif tool == 'news':
    from newsplease import NewsPlease

    def extract(html, url):
        return NewsPlease.from_html(html, url=None, fetch_images=False).maintext

elif tool == 'magic':
    from magic_html import GeneralExtractor
    ex = GeneralExtractor()

    def extract(html, url):
        return ex.extract(html, base_url=url)['html']
else:
    raise ValueError(tool)

results = []
for r in range(4):
    empty = errors = 0
    start = time.perf_counter()
    for html, url in zip(pages, urls):
        try:
            text = extract(html, url)
            if not text or not text.strip():
                empty += 1
        except Exception as e:
            if not errors:
                print(type(e).__name__, str(e)[:120])
            errors += 1
    elapsed = round(1000 * (time.perf_counter() - start), 3)
    print(tool, r, elapsed, empty, errors, flush=True)
    if r:
        results.append([elapsed, empty, errors])
Path(f'run/{tool}.json').write_text(json.dumps(results))
