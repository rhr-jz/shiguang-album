import json
import os
import subprocess
import tempfile
import threading
from pathlib import Path
from .library import ALLOWED

ERRORS = {
    'space': '磁盘剩余空间不足',
    'timeout': '传输超时，请解锁并重新连接手机',
    'offline': '无法读取设备，请检查解锁、信任与文件传输权限',
    'cancelled': '已停止，已完成的文件会保留'
}


def events(library, roots=None, stop=None, *, fixture=None, limit=0):
    if os.name != 'nt':
        raise ValueError('USB 直连需要 Windows。其他系统可使用选择文件夹。')
    with tempfile.TemporaryDirectory(dir=library.stage, ignore_cleanup_errors=True) as temp:
        root = Path(temp)
        req = dict(action='copy' if roots else 'list', roots=roots, ext=sorted(ALLOWED),
                   stage=temp, cancel=str(root / 'cancel'), limit=limit)
        if fixture:
            req['fixture'] = str(fixture)
        path = root / 'request.json'
        path.write_text(json.dumps(req), encoding='utf-8')
        exe = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        cmd = [str(exe), '-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass',
               '-File', str(Path(__file__).with_suffix('.ps1')), '-RequestPath', str(path)]
        with subprocess.Popen(cmd, creationflags=subprocess.CREATE_NO_WINDOW, stdout=subprocess.PIPE,
                              encoding='utf8', stderr=subprocess.DEVNULL) as proc:
            timer = threading.Timer(86400 if roots else 45, proc.kill)
            timer.start()
            try:
                for line in proc.stdout:
                    msg = json.loads(line)
                    if msg['event'] == 'error':
                        raise ValueError(ERRORS[msg['error']])
                    if stop and stop.is_set():
                        (root / 'cancel').touch()
                    if msg['event'] == 'file':
                        src = Path(msg['file']).resolve()
                        if not src.is_relative_to(root) or src.stat().st_size != msg['size']:
                            raise ValueError('暂存文件不完整')
                        try:
                            status = library.ingest(src, msg['source'], src.stat().st_mtime)
                            msg = {'event':status}
                        except Exception:
                            msg = {'event':'failed', 'name':src.name}
                        finally:
                            src.unlink(missing_ok=True)
                    yield msg
                if proc.wait():
                    raise ValueError('读取中断。请重新连接手机后重试，已入库的副本仍然保留。')
            finally:
                timer.cancel()
                if proc.poll() is None:
                    proc.kill()
