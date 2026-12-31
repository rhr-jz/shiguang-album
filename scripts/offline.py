"""Generate a standalone local page with a hash-authorized script, no network loads."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

BASE=Path(__file__).resolve().parents[1]
DOC=BASE/'docs'

def uri(path,mime):
    return 'data:'+mime+';base64,'+base64.b64encode(path.read_bytes()).decode('ascii')


def build(esbuild):
    dest=BASE/'dist'
    dest.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        temp=Path(work)/'code.js'
        subprocess.run([esbuild,'docs/main.js','--bundle','--format=esm','--target=es2022','--minify',
                        '--legal-comments=inline','--outfile='+str(temp)],cwd=BASE,check=True)
        js=temp.read_text('utf8')
    template=(DOC/'index.html').read_text('utf8')
    template=template.replace('<link rel="stylesheet" href="./portal.css">','')
    css=(DOC/'font/wenkai.css').read_text('utf8').replace('./wenkai.woff',uri(DOC/'font/wenkai.woff','font/woff'))
    css+='\n'+(DOC/'style.css').read_text('utf8')
    mark=uri(DOC/'mark.svg','image/svg+xml')
    bundle=dict(mark=mark,photos={p.stem:uri(p,'image/jpeg') for p in sorted((DOC/'demo').glob('*.jpg'))},
                earth=json.loads((DOC/'modules/map-earth.json').read_text('utf8')))
    script='globalThis.sgBundle='+json.dumps(bundle,separators=(',',':'))+';\n'+js.replace('./mark.svg',mark)
    script=re.sub(r'</script',r'<\\/script',script,flags=re.I)
    key=base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    policy=("default-src 'none'; script-src 'sha256-"+key+"'; style-src 'unsafe-inline'; "
            "font-src data:; img-src blob: data:; media-src blob:; connect-src blob: data:; "
            "worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'")
    template=re.sub(r'(<meta http-equiv="Content-Security-Policy" content=")[^"]*"',r'\g<1>'+policy+'"',template)
    template=re.sub('<link rel="stylesheet" [^>]+><link rel="stylesheet" [^>]+>',lambda m:'<style>'+css+'</style>',template)
    template=re.sub('<meta property="og:[^>]+>', '', template)
    template=template.replace('./mark.svg',mark).replace('<script type="module" src="./entry.js"></script>',
            '<script type="module">'+script+'</script>')
    template=template.replace('<title>拾光相册</title>','<title>拾光相册 · 离线版</title>')
    html=dest/'Shiguang.html'
    html.write_bytes(template.encode())
    with zipfile.ZipFile(dest/'Shiguang-Offline.zip','w',zipfile.ZIP_DEFLATED) as z:
        z.write(html,html.name)
        for name in ['README.md','preview.jpg','TESTING.md','LOCAL_AI.md','PROMPTS.md','app/director.py','app/__init__.py','scripts/color_order.py']:
            z.write(BASE/name,name)
        z.write(DOC/'demo/credits.txt','credits.txt')
        z.write(DOC/'font/OFL.txt','licenses/OFL.txt')
        for f in (DOC/'vendor').glob('*LICENSE'):
            z.write(f,'licenses/'+f.name)
        z.writestr('README.txt','拾光离线版\n解压后用新版浏览器打开 Shiguang.html。请先将手机文件复制到电脑，或直接用系统文件选择器选择照片。无需安装、账号或 AI。关闭或刷新后临时图库清空，操作前请保管原件，离开前导出选片和整理记录。分享副本会重新编码画面，仍需检查画面内容。')
    print('Built',html.name,html.stat().st_size)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--esbuild',default='esbuild')
    build(parser.parse_args().esbuild)
