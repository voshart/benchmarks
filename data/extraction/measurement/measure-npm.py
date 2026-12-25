import pathlib, json, urllib.request, concurrent.futures, hashlib, base64
deps = {}
for file in pathlib.Path('deps').glob('*/package-lock.json'):
    pkgs = json.loads(file.read_bytes())['packages']
    deps[file.parent.name] = {p['resolved']: p['integrity'] for k, p in pkgs.items() if k and (file.parent / k).is_dir()}

def size(item):
    url, integrity = item
    assert url.startswith('https://registry.npmjs.org/')
    data = urllib.request.urlopen(url, timeout=30).read()
    assert 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode() == integrity
    return (url, len(data))
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    sizes = dict(pool.map(size, {u: v for z in deps.values() for u, v in z.items()}.items()))
result = {k: {u: sizes[u] for u in z} for k, z in deps.items()}
pathlib.Path('npm-sizes.json').write_text(json.dumps(result, indent=2))
print({k: sum(z.values()) for k, z in result.items()})
