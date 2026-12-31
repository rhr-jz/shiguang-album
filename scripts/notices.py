import sys,shutil
from pathlib import Path
from importlib.metadata import distributions

dest = Path('dist/Shiguang/licenses')
dest.mkdir(exist_ok=True)
shutil.copy(Path(sys.base_prefix)/'LICENSE.txt',dest/'Python.txt')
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
