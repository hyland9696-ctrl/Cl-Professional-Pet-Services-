"""One address per gift deal: /gift/<name>/ for every deal listed in DEALS in
gift/index.html. Each is a plain copy of that file; the page reads which
deal to show from its own address. Run after editing gift/index.html or
adding a deal:   python3 tools/gift-pages.py"""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'gift' / 'index.html').read_text()
block = re.search(r'var DEALS = \{(.*?)\n\};', src, re.S).group(1)
names = re.findall(r'^\s{2}([a-z0-9-]+):\s*\{', block, re.M)
for n in names:
    d = root / 'gift' / n; d.mkdir(exist_ok=True)
    (d / 'index.html').write_text(src)
print('gift pages:', ', '.join(names))
