import gzip, pathlib, json
p = pathlib.Path('run')
p.mkdir(exist_ok=True)
urls = []
ground = json.loads(pathlib.Path('corpus/ground-truth.json').read_text('utf8'))
for i, f in enumerate(sorted(pathlib.Path('corpus/html').glob('*.html.gz'))):
    urls.append(ground[f.name.split('.')[0]]['url'] or 'https://example.org/')
    (p / f'{i}.html').write_bytes(gzip.decompress(f.read_bytes()))
assert len(urls) == 181
(p / 'urls.txt').write_bytes(('\n'.join(urls) + '\n').encode())
print(len(urls), sum((f.stat().st_size for f in p.glob('*.html'))))
