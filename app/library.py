"""Append-only original store. All paths are derived from a digest and a fixed extension list."""
import hashlib
import json
import re
import shutil
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageOps, ImageDraw
from pi_heif import register_heif_opener

register_heif_opener()
PICTURE = set('jpg jpeg jpe png heic heif hif webp gif avif tif tiff bmp'.split())
VIDEO = set('mp4 mov m4v mkv avi 3gp 3gpp webm mpeg mpg mts'.split())
RAW = set('arw cr2 cr3 nef raf rw2 dng orf pef srw'.split())
ALLOWED = PICTURE | VIDEO | RAW
PRIVATE = re.compile(r'(^|[/\\])(\.|hiddenalbum|private|secure folder|locked folder|私密|隐藏相册|已隐藏|回收站|保密柜|\$recycle)', re.I)
RESERVE = 256 * 1024 * 1024


def digest(path):
    with path.open('rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest()


def stamp(text):
    match = re.search(r'((?:19|20)\d\d)[:/-]?([01]\d)[:/-]?([0-3]\d)(?:[T_ -]?(\d\d):?(\d\d):?(\d\d))?', str(text))
    if match:
        try:
            return datetime(*map(int, match.groups('00'))).isoformat()
        except ValueError:
            pass


def gps(info, tag):
    d, m, s = map(float, info[tag])
    value = (d + m / 60 + s / 3600) * (-1 if info[tag - 1] in ('S', 'W') else 1)
    if abs(value) <= (90 if tag == 2 else 180):
        return round(value, 6)


def preview(src, kind, item):
    if kind == 'raw':
        raise ValueError('RAW')
    if kind == 'video':
        import cv2
        # Reject text playlists and indirect sources before passing input to the decoder.
        with src.open('rb') as stream:
            header = stream.read(36)
        if not (header[4:8] in (b'ftyp', b'moov', b'wide', b'mdat', b'free') or
                header.startswith((b'RIFF', b'\x1aE\xdf\xa3', b'\x00\x00\x01\xba', b'G')) or
                header[4:5] == b'G'):
            raise ValueError('unknown video container')
        cap = cv2.VideoCapture(str(src))
        try:
            fps = cap.get(cv2.CAP_PROP_FPS)
            duration = cap.get(cv2.CAP_PROP_FRAME_COUNT) / fps if fps else 0
            if 0 < duration < 864000:
                item['duration'] = round(duration)
            ok, frame = cap.read()
            if not ok:
                raise ValueError('video')
            return Image.fromarray(frame[:, :, ::-1])
        finally:
            cap.release()
    with Image.open(src) as pic:
        if pic.format not in {'JPEG','PNG','HEIF','WEBP','GIF','AVIF','TIFF','BMP','MPO'}:
            raise ValueError('format')
        try:
            exif = pic.getexif()
            detail = exif.get_ifd(34665)
            taken = stamp(detail.get(36867) or detail.get(36868) or exif.get(306))
            if taken:
                item.update(taken=taken, timeSource='EXIF')
            item['model'] = str(exif.get(272, '')).strip('\0 ')[:100]
            pos = exif.get_ifd(34853)
            item.update(lat=gps(pos, 2), lon=gps(pos, 4))
        except Exception:
            pass
        return ImageOps.exif_transpose(pic).convert('RGB')


class Library:
    def __init__(self, base):
        self.root = Path(base).resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.stage = self.root / 'staging'
        self.models = self.root / 'models'
        for folder in (self.stage, self.models, self.root / 'originals', self.root / 'previews'):
            folder.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        with self.db() as cx:
            cx.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, ext TEXT NOT NULL, meta TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS marks(id TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS features(id TEXT PRIMARY KEY, vec BLOB, ocr TEXT, faces TEXT);
            CREATE TABLE IF NOT EXISTS sources(source TEXT, id TEXT, PRIMARY KEY(source,id));
            CREATE TABLE IF NOT EXISTS consent(task TEXT PRIMARY KEY);
            """)

    @contextmanager
    def db(self):
        cx = sqlite3.connect(self.root / 'album.db', timeout=30)
        cx.execute('PRAGMA secure_delete=ON')
        try:
            with cx:
                yield cx
        finally:
            cx.close()

    def original(self, key, ext):
        if not re.fullmatch('[a-f0-9]{64}', key) or ext not in ALLOWED:
            raise ValueError('非法文件标识')
        return self.root / 'originals' / key[:2] / (key + '.' + ext)

    def thumb(self, key, large=False):
        if not re.fullmatch('[a-f0-9]{64}', key):
            raise ValueError('非法文件标识')
        return self.root / 'previews' / key[:2] / (key + ('.jpg' if large else '.webp'))

    def items(self):
        with self.db() as cx:
            rows = cx.execute("""SELECT meta,value,ocr,vec IS NOT NULL,faces FROM media
                    LEFT JOIN marks USING(id) LEFT JOIN features USING(id)""")
            for meta, marks, ocr, indexed, faces in rows:
                yield {**json.loads(meta), **json.loads(marks or '{}'), 'ocr':ocr or '',
                       'indexed':bool(indexed), 'faces':json.loads(faces or '[]')}

    def ingest(self, src, source, mtime=0):
        if PRIVATE.search(source):
            raise ValueError('已跳过隐藏或私密目录')
        name = re.split(r'[/\\]', source)[-1]
        ext = name.lower().split('.')[-1]
        if ext not in ALLOWED or '.' not in name or not src.stat().st_size:
            raise ValueError('不支持的文件或空文件')
        with self.lock:
            self.check_size(0)
            key = digest(src)
            with self.db() as cx:
                existing = cx.execute('SELECT ext FROM media WHERE id=?', (key,)).fetchone()
                if existing and self.original(key, existing[0]).is_file():
                    if digest(self.original(key, existing[0])) != key:
                        raise ValueError('已有副本校验失败，请先核对原件。')
                    cx.execute('INSERT OR IGNORE INTO sources VALUES(?,?)', (source, key))
                    return 'duplicate'
            dst = self.original(key, existing[0] if existing else ext)
            dst.parent.mkdir(exist_ok=True)
            if not dst.exists():
                src.rename(dst)
            elif digest(dst) != key:
                raise ValueError('本地副本校验异常，已保留文件')
            kind = 'video' if ext in VIDEO else 'raw' if ext in RAW else 'image'
            taken = stamp(name)
            try:
                fallback = datetime.fromtimestamp(mtime or dst.stat().st_mtime).isoformat(timespec='seconds')
            except (OverflowError, OSError, ValueError):
                fallback = datetime.now().isoformat(timespec='seconds')
            item = dict(id=key, name=name, size=dst.stat().st_size, kind=kind, source=source,
                        taken=taken or fallback, timeSource='文件名' if taken else '文件时间')
            try:
                img = preview(dst, kind, item)
                item.update(width=img.width, height=img.height)
            except Exception:
                img = Image.new('RGB', (720, 450), '#203b3a')
                ImageDraw.Draw(img).text((360, 225), ext.upper(), fill='white', font_size=54, anchor='mm')
                item.update(noPreview=True, width=0, height=0)
            self.thumb(key).parent.mkdir(exist_ok=True)
            img.thumbnail((2000, 2000))
            img.save(self.thumb(key, True), quality=90)
            img.thumbnail((560, 560))
            img.save(self.thumb(key), quality=84)
            item['color'] = '#%02x%02x%02x' % img.resize((1, 1)).getpixel((0, 0))
            gray = list(img.convert('L').resize((9, 8)).get_flattened_data())
            item['hash'] = ''.join('1' if gray[n] > gray[n+1] else '0' for n in range(72) if n%9<8)
            with self.db() as cx:
                cx.execute('INSERT OR IGNORE INTO media VALUES(?,?,?)', (key, ext, json.dumps(item)))
                cx.execute('INSERT OR IGNORE INTO sources VALUES(?,?)', (source, key))
            return 'added'

    def check_size(self, size):
        if size + RESERVE > shutil.disk_usage(self.root).free:
            raise ValueError('可用空间不足，需保留 256 MB')
