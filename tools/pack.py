"""Build an offline HTML game from the editable source tree."""
from pathlib import Path
import base64,re

root=Path(__file__).resolve().parents[1]
def read(name): return (root/name).read_text(encoding='utf-8')
def font(m):
    return 'url(data:font/woff2;base64,'+base64.b64encode((root/m[1]).read_bytes()).decode()+')'
def code(m):
    return '<script>'+read(m[1]).replace('</script','<\\/script')+'</script>'
style=re.sub(r'url\((art/[^)]+)\)',font,read('game.css'))
doc=read('index.html').replace('<link rel="stylesheet" href="game.css">','<style>'+style+'</style>')
doc=re.sub(r'<script src="([^"]+)"></script>',code,doc)
for name in ('vendor/LICENSE','art/LICENSE'):
    doc=doc.replace('</head>','<!--\n'+read(name).replace('--','- -')+'\n-->\n</head>')
(root/'Dirt Outlaw.html').write_text(doc,encoding='utf-8')
