"""Read system-mounted camera directories. No auto-mount, arbitrary paths or symlink traversal."""
import hashlib
import os
import re
import stat
import sys
import tempfile
import uuid
from pathlib import Path

from .library import ALLOWED, PRIVATE

ALBUM = re.compile(r'^(DCIM|Pictures|Movies|Camera|Images|照片|图片|相机|\d{6}[_a-zA-Z0-9]*|\d{3}APPLE)$',re.I)


def children(folder):
    try:
        with os.scandir(folder) as entries:
            for entry in entries:
                if PRIVATE.search(entry.name) or entry.is_symlink():
                    continue
                yield Path(entry.path)
    except (PermissionError, FileNotFoundError):
        return


def volumes():
    if sys.platform == 'darwin':
        bases = [Path('/Volumes')]
    elif sys.platform.startswith('linux'):
        import pwd
        user = pwd.getpwuid(os.getuid()).pw_name
        bases = [Path('/media')/user,Path('/run/media')/user]
        for path in children(Path('/run/user')/str(os.getuid())/'gvfs'):
            if path.name.startswith(('mtp:', 'gphoto2:', 'afc:')) and path.is_dir():
                yield path, True
    else:
        bases = []
    for base in bases:
        if base.is_symlink():
            continue
        for path in children(base):
            if path.is_mount() and not path.samefile('/'):
                yield path,False


def find_roots(mounts):
    for index,(mount,phone) in enumerate(mounts,1):
        label = ('手机' if phone else '相机或存储卷') + ' '+str(index)
        if mount.is_symlink() or not mount.is_dir():
            continue
        # macOS can spell an ancestor as /var instead of /private/var.
        # Normalize the trusted root once. Never follow links inside the volume.
        mount = mount.resolve(strict=True)
        folders = [mount]
        if phone:
            folders.extend(p for p in children(mount) if p.is_dir() and not ALBUM.fullmatch(p.name)
                           and p.name.casefold() not in ('android','download','documents','music'))
        for folder in folders:
            for p in children(folder):
                if not ALBUM.fullmatch(p.name) or not p.is_dir():
                    continue
                # Non-phone volumes must have a camera folder to be offered.
                if not phone and p.name.lower() != 'dcim':
                    continue
                identity = os.fsencode(p)+str(p.stat().st_dev).encode()
                key = hashlib.sha256(identity).hexdigest()
                yield key, p, label + ' / ' + str(p.relative_to(mount))


def walk(path,stop,depth=0):
    if depth>20 or path.is_symlink() or (path/'.nomedia').exists():
        return
    for p in children(path):
        if stop and stop.is_set():
            return
        if p.is_dir():
            yield from walk(p,stop,depth+1)
        elif p.suffix.lower()[1:] in ALLOWED and p.is_file():
            yield p


def events(lib,roots,stop,limit,*,mounts=None):
    known = {k:(p,label) for k,p,label in find_roots(volumes() if mounts is None else mounts)}
    if not roots:
        for key,(_,label) in known.items():
            yield dict(event='root',id=key,title=label)
        return
    if not set(roots)<=known.keys():
        raise ValueError('设备已断开或路径改变，请重新扫描。')
    copied=0
    with tempfile.TemporaryDirectory(dir=lib.stage) as directory:
        for key in roots:
            folder,_=known[key]
            for src in walk(folder,stop):
                if limit and copied>=limit or stop and stop.is_set():
                    return
                dst=Path(directory)/(uuid.uuid4().hex+src.suffix.lower())
                try:
                    if not src.resolve(strict=True).is_relative_to(folder) or src.is_symlink():
                        continue
                    with os.fdopen(os.open(src,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),'rb') as stream:
                        info=os.fstat(stream.fileno())
                        if not stat.S_ISREG(info.st_mode) or info.st_size<=0:
                            raise ValueError('文件不可读')
                        lib.check_size(info.st_size)
                        yield dict(event='copy',size=info.st_size,name=src.name)
                        with dst.open('xb') as target:
                            while data:=stream.read(1024*1024):
                                if stop and stop.is_set():
                                    return
                                target.write(data)
                        after=os.fstat(stream.fileno())
                        if (after.st_mtime_ns != info.st_mtime_ns or info.st_size!=dst.stat().st_size
                                or after.st_size!=info.st_size):
                            raise ValueError('文件传输不完整')
                    status=lib.ingest(dst,src.relative_to(folder.parent).as_posix(),info.st_mtime)
                    copied+=1
                    yield dict(event=status)
                except OSError:
                    yield dict(event='failed',name=src.name)
                finally:
                    dst.unlink(missing_ok=True)
