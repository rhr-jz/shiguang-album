import sys,shutil,sysconfig
from pathlib import Path
from importlib.metadata import distributions

dest = Path('dist/Shiguang/licenses')
dest.mkdir(exist_ok=True)
license=next((p for p in (Path(sys.base_prefix)/'LICENSE.txt',Path(sysconfig.get_path('stdlib'))/'LICENSE.txt') if p.exists()),None)
if license:
    shutil.copy(license,dest/'Python.txt')
else:
    import pydoc
    (dest/'Python.txt').write_text(pydoc.render_doc('license'),encoding='utf8')
for dist in distributions():
    name = dist.metadata['Name']
    if name.lower().replace('_','-') in {'pillow-heif','imageio-ffmpeg','pip','pyinstaller','pyinstaller-hooks-contrib','pefile','altgraph','pywin32-ctypes','huggingface-hub','hf-xet'}:
        continue
    out = dest / name
    for f in dist.files or []:
        if any(key in f.name.lower() for key in ('license','notice','copying','copyright')) and f.suffix not in ['.py','.pyc']:
            out.mkdir(exist_ok=True)
            shutil.copy(dist.locate_file(f),out/f.name)
    if not out.exists():
        (dest/(name+'.txt')).write_text(str(dist.metadata.get('License') or dist.metadata.get('License-Expression') or '')+'\n'+(dist.metadata.get('Home-page') or ''),encoding='utf8')
