import json
import os
import secrets
import shutil
import threading
import uuid
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Request, HTTPException, UploadFile, Form
from fastapi.responses import JSONResponse, FileResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ConfigDict
from . import intelligence, phone
from .library import Library, ALLOWED

WEB = Path(__file__).resolve().parents[1] / 'docs'


class Mark(BaseModel):
    model_config = ConfigDict(extra='forbid')
    star: bool = False
    pin: bool = False
    hidden: bool = False
    private: bool = False
    note: str = Field('', max_length=5000)
    people: str = Field('', max_length=500)
    place: str = Field('', max_length=300)
    facesEdit: dict[str,str] = {}


class Job(BaseModel):
    task: Literal['usb','ocr','scene','people','verify']
    roots: list[str] = Field(default_factory=list,max_length=500)
    limit: Literal[0,20,100] = 0


class Runner:
    def __init__(self, lib):
        self.lib = lib
        self.lock = threading.Lock()
        self.stop = threading.Event()
        self.info = {'running':False}

    def start(self, job):
        if not self.lock.acquire(blocking=False):
            raise HTTPException(409, '请等待当前任务结束')
        self.stop.clear()
        self.info = dict(task=job.task, running=True, added=0, duplicate=0, failed=0, current='', total=0)
        threading.Thread(target=self.run, args=(job,), daemon=True).start()
        return self.info

    def run(self, job):
        state = self.info
        try:
            if job.task == 'usb':
                for msg in phone.events(self.lib, job.roots, self.stop, limit=job.limit):
                    event = msg['event']
                    if event == 'copy':
                        state['current'] = msg['name']
                    elif event in {'added','duplicate','failed'}:
                        state[event] += 1
                        if event == 'failed':
                            state['lastError'] = msg['name']
                if not sum(state[x] for x in ('added','duplicate','failed')):
                    state['error'] = '目录为空或设备不可读，请解锁手机重试'
            elif job.task == 'verify':
                from .library import digest
                with self.lib.db() as db:
                    rows = list(db.execute('SELECT id,ext FROM media'))
                state['total'] = len(rows)
                for key,ext in rows:
                    if self.stop.is_set():
                        break
                    state['current'] = key[:12]
                    path = self.lib.original(key,ext)
                    state['added' if path.is_file() and digest(path)==key else 'failed'] += 1
            else:
                intelligence.index(self.lib, job.task, self.stop, state)
        except ValueError as er:
            state['error'] = str(er)[:240]
        except Exception as er:
            state['error'] = type(er).__name__ + ' · 请检查网络、模型文件与剩余空间'
        finally:
            state.update(running=False, stopped=self.stop.is_set(), current='')
            self.lock.release()


def create_app(folder, port, token, shutdown=None):
    lib = Library(folder)
    runner = Runner(lib)
    host = f'127.0.0.1:{port}'
    cookie = 'sg_session_'+str(port)
    session = secrets.token_hex(32)
    service = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    known = set()

    @service.middleware('http')
    async def protect(req:Request, call_next):
        h = req.headers
        if h.get('host') != host:
            return Response(status_code=403)
        if req.url.path.startswith('/start/'):
            if not secrets.compare_digest(req.url.path.encode(), ('/start/'+token).encode()):
                return Response(status_code=403)
            response = RedirectResponse('/')
            response.set_cookie(cookie,session,httponly=True,samesite='strict')
        elif req.cookies.get(cookie) != session:
            return Response('请从拾光相册程序重新打开本地图库。', 403, media_type='text/plain')
        elif h.get('origin', 'http://'+host) != 'http://'+host or h.get('sec-fetch-site') in ('cross-site','same-site'):
            return Response(status_code=403)
        elif req.method not in {'GET','HEAD'} and (h.get('origin')!='http://'+host or h.get('x-shiguang')!='1'):
            return Response(status_code=403)
        else:
            response = await call_next(req)
        response.headers.update({'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
            'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
            'X-Frame-Options':'DENY'})
        return response

    @service.get('/bridge.js')
    def bridge():
        return Response('export default true',media_type='text/javascript')

    @service.get('/api/library')
    def library(private:bool=False):
        with lib.db() as db:
            prefs = {k:json.loads(v) for k,v in db.execute('SELECT key,value FROM state')}
        return dict(items=[x for x in lib.items() if bool(x.get('private')) == private],
                    state=prefs, folder=str(lib.root), free=shutil.disk_usage(lib.root).free,
                    models=[t for t,files in intelligence.FILES.items() if all((lib.models/f[0]).is_file() for f in files)])

    @service.post('/api/mark')
    def mark(changes:dict[str,Mark]):
        with lib.db() as db:
            for key, val in changes.items():
                if not db.execute('SELECT 1 FROM media WHERE id=?',(key,)).fetchone():
                    raise HTTPException(404, '找不到媒体')
                db.execute('INSERT OR REPLACE INTO marks VALUES(?,?)',(key,val.model_dump_json()))
        return True

    @service.post('/api/state')
    def state(changes:dict):
        if len(json.dumps(changes)) > 16000000:
            raise HTTPException(413, '配置过大')
        with lib.db() as db:
            db.executemany('INSERT OR REPLACE INTO state VALUES(?,?)', [(k,json.dumps(v)) for k,v in changes.items()])
        return True

    @service.get('/api/media/{variant}/{key}')
    def media(variant:Literal['thumb','large','file','video'],key:str):
        with lib.db() as db:
            row = db.execute('SELECT ext,meta FROM media WHERE id=?',(key,)).fetchone()
        if not row:
            raise HTTPException(404)
        ext, raw = row
        if variant in ('thumb','large'):
            return FileResponse(lib.thumb(key,variant=='large'), media_type='image/jpeg' if variant=='large' else 'image/webp')
        if variant == 'video' and json.loads(raw)['kind'] == 'video':
            return FileResponse(lib.original(key,ext), media_type='video/webm' if ext=='webm' else 'video/mp4')
        return FileResponse(lib.original(key,ext), filename=json.loads(raw)['name'], media_type='application/octet-stream')

    @service.post('/api/import')
    def upload(file:UploadFile, source:str=Form(...), mtime:float=Form(0)):
        path = lib.stage / (uuid.uuid4().hex+'.'+(source.rsplit('.',1)[-1].lower() if source.rsplit('.',1)[-1].lower() in ALLOWED else 'tmp'))
        try:
            lib.check_size(file.size or 0)
            with path.open('xb') as dst:
                shutil.copyfileobj(file.file, dst, 1024**2)
            return lib.ingest(path,source,mtime)
        except (ValueError, OSError) as er:
            raise HTTPException(400, str(er))
        finally:
            path.unlink(missing_ok=True)

    @service.post('/api/devices')
    def devices():
        try:
            entries = list(phone.events(lib))
        except ValueError as er:
            raise HTTPException(400, str(er))
        known.clear()
        known.update(e['id'] for e in entries if e['event']=='root')
        return entries

    @service.post('/api/job')
    def start(job:Job):
        if job.task=='usb' and (not job.roots or not set(job.roots).issubset(known)):
            raise HTTPException(400, '请重新扫描手机并选择目录')
        return runner.start(job)

    @service.get('/api/job')
    def job():
        return runner.info

    @service.post('/api/stop')
    def stop():
        runner.stop.set()
        return True

    @service.post('/api/rank')
    def rank(body:dict[str,str]):
        return intelligence.rank(lib,body.get('query',''),body.get('other',''),body.get('exclude',''))

    @service.post('/api/exit')
    def close():
        if runner.info['running']:
            raise HTTPException(409,'请先停止后台任务')
        if shutdown:
            shutdown()
        return True

    service.mount('/', StaticFiles(directory=WEB, html=True))
    return service
