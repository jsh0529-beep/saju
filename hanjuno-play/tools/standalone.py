"""Build a portable offline HTML file with Python 3 and the standard library."""
import base64
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'hanjuno-play.html'


def read(path):
    return (root / path).read_text(encoding='utf-8')


def data_uri(path):
    mime = 'image/png' if path.suffix == '.png' else 'font/woff2'
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()


assets = root / 'assets'
pictures = {
    path.relative_to(assets).with_suffix('').as_posix(): data_uri(path)
    for path in sorted(assets.rglob('*.png'))
}
page = read('index.html')
# Drop version suffixes on local assets before embedding the files.
page = re.sub(r'((?:href|src)="[\w./-]+)\?v=\d+(?=")', r'\1', page)
page = page.replace('<link rel="stylesheet" href="style.css">', '<style>' + read('style.css') + '</style>')
scripts = re.findall(r'<script defer src="([^"]+)"></script>', page)
page = re.sub(r'  <script defer src="[^"]+"></script>\n', '', page)
js = '\n'.join(read(path) for path in scripts)
js = js.replace("window.graphic = name => 'assets/' + name + '.png';",
                'const pictures = ' + json.dumps(pictures) + ';\nwindow.graphic = name => pictures[name];')
page = page.replace('</body>', '<script>\n' + js + '\n</script>\n</body>')
page = re.sub(r'assets/([\w/-]+)\.png', lambda match: pictures[match[1]], page)
page = page.replace('assets/neodgm.woff2', data_uri(assets / 'neodgm.woff2'))
page = page.replace('</head>', '<!--\n' + read('assets/OFL.txt') + '\n-->\n</head>')
assert 'assets/' not in page
out.write_text(page, encoding='utf-8')
print(out)
