"""Copy annotations and compatible indexes only for already imported, identical ordinary files."""
import argparse
import json
import os
from pathlib import Path
import sqlite3
from contextlib import closing


def transfer(old, new, apply=False):
    source = (old / 'data/photos.db').resolve()
    dest = (new / 'album.db').resolve()
    if source == dest or not source.is_file() or not dest.is_file():
        raise ValueError('请检查旧 library 目录与已导入文件的新资料库目录')
    output = {'matched':0,'new_marks':0,'vectors':0,'ocr':0}
    mode = 'rw' if apply else 'ro'
    with closing(sqlite3.connect(source.as_uri()+'?mode=ro',uri=True)) as src, \
         closing(sqlite3.connect(dest.as_uri()+'?mode='+mode,uri=True)) as dst, dst:
        src.execute('PRAGMA query_only=ON')
        src.execute('BEGIN')
        current = dict(dst.execute("""SELECT media.id, marks.value FROM media LEFT JOIN marks USING(id)
                   WHERE NOT coalesce(json_extract(value,'$.private'),0)
                   AND NOT coalesce(json_extract(value,'$.hidden'),0)"""))
        for key,star,pin,note in src.execute('SELECT sha,star,pin,note FROM public_library_v1 WHERE hidden=0'):
            if key not in current:
                continue
            output['matched'] += 1
            if not current[key] and (star or pin or note):
                output['new_marks'] += 1
                if apply:
                    marks=dict(star=bool(star),pin=bool(pin),note=note or '')
                    dst.execute('INSERT OR IGNORE INTO marks VALUES(?,?)',(key,json.dumps(marks)))
            row = src.execute("SELECT vec FROM features WHERE sha=? AND model='cnclip-f269048-v1'", (key,)).fetchone()
            text = src.execute('SELECT content FROM ocr_text WHERE sha=?',(key,)).fetchone()
            vector = row[0] if row and row[0] and len(row[0])==2048 else None
            ocr = text[0] if text else None
            output['vectors'] += int(vector is not None)
            output['ocr'] += int(ocr is not None)
            if apply and (vector or ocr is not None):
                dst.execute("""INSERT INTO features(id,vec,ocr) VALUES(?,?,?)
                   ON CONFLICT(id) DO UPDATE SET vec=coalesce(features.vec,excluded.vec),ocr=coalesce(features.ocr,excluded.ocr)""",
                   (key,vector,ocr))
    return output


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('old_library',type=Path)
    parser.add_argument('--data',type=Path,default=Path(os.getenv('LOCALAPPDATA',Path.home()))/'ShiguangAlbum')
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    print('已执行' if args.apply else '仅预检，未写入',transfer(args.old_library,args.data,args.apply))
