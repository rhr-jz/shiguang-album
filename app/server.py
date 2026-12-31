import json
import os
import secrets
import shutil
import threading
import tempfile
import sys
import uuid
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Request, HTTPException, UploadFile, Form
from fastapi.responses import JSONResponse, FileResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ConfigDict
from . import director, intelligence, phone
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
    model_config = ConfigDict(extra='forbid')
    task: Literal['usb','probe','ocr','scene','people','verify']
    roots: list[str] = Field(default_factory=list,max_length=500)
    limit: Literal[0,20,100] = 0
    consent: bool = False
    download: bool = False


class StudioRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    provider: Literal['ollama','lmstudio']
    consent: bool = Field(False, strict=True)
    model: str = Field('', max_length=151)
    goal: Literal['spectrum','contrast','diary'] = 'spectrum'
    selection: dict | None = None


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
            if job.task in ('usb','probe'):
                from .library import digest
                probe=job.task=='probe'
                with tempfile.TemporaryDirectory(dir=self.lib.stage) as tmp:
                    target=Library(tmp) if probe else self.lib
                    for msg in phone.events(target, job.roots, self.stop, limit=1 if probe else job.limit):
                        event = msg['event']
                        if event == 'copy':
                            state['current'] = '正在试读' if probe else msg['name']
                        elif event in {'added','duplicate','failed'}:
                            state[event] += 1
                            if event == 'failed' and not probe:
                                state['lastError'] = msg['name']
                    if probe and state['added']:
                        with target.db() as db:
                            key,ext,meta=db.execute('SELECT id,ext,meta FROM media').fetchone()
                            if digest(target.original(key,ext))!=key:
                                raise ValueError('临时副本校验失败')
                            state['preview']=not json.loads(meta).get('noPreview')
                if probe:
                    state['cleaned']=True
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
                with self.lib.db() as db:
                    db.execute('INSERT OR IGNORE INTO consent VALUES(?)',(job.task,))
                intelligence.index(self.lib, job.task, self.stop, state, job.download)
        except ValueError as er:
            state['error'] = str(er)[:240]
        except Exception as er:
            state['error'] = ('试读中断，请检查设备和暂存空间。' if job.task=='probe' else
                              type(er).__name__ + ' · 请检查设备、模型文件与剩余空间')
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
    opened = False
    ai_available = intelligence.available()

    @service.middleware('http')
    async def protect(req:Request, call_next):
        nonlocal opened
        h = req.headers
        if h.get('host') != host:
            return Response(status_code=403)
        if req.url.path.startswith('/start/'):
            if opened or not secrets.compare_digest(req.url.path.encode(), ('/start/'+token).encode()):
                return Response(status_code=403)
            opened = True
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
            consent = [x[0] for x in db.execute('SELECT task FROM consent')]
            has_ai = bool(db.execute('SELECT 1 FROM features LIMIT 1').fetchone())
        items=[]
        for item in lib.items():
            if bool(item.get('private'))!=private:
                continue
            if private or item.get('hidden') or 'ocr' not in consent: item['ocr']=''
            if private or item.get('hidden') or 'scene' not in consent: item['indexed']=False
            if private or item.get('hidden') or 'people' not in consent: item['faces']=[]
            items.append(item)
        return dict(items=items, platform=sys.platform, ai=ai_available, consent=consent, hasAI=has_ai,
                    state=prefs, folder=str(lib.root), free=shutil.disk_usage(lib.root).free,
                    models=[t for t,files in intelligence.FILES.items() if all((lib.models/f[0]).is_file() for f in files)])

    @service.post('/api/mark')
    def mark(changes:dict[str,Mark]):
        with lib.db() as db:
            for key, val in changes.items():
                if not db.execute('SELECT 1 FROM media WHERE id=?',(key,)).fetchone():
                    raise HTTPException(404, '找不到媒体')
                db.execute('INSERT OR REPLACE INTO marks VALUES(?,?)',(key,val.model_dump_json()))
                if val.private or val.hidden:
                    db.execute('DELETE FROM features WHERE id=?',(key,))
                    if db.execute("SELECT 1 FROM sqlite_master WHERE name='centers'").fetchone():
                        db.execute('DELETE FROM centers WHERE substr(key,1,16)=?',(key[:16],))
        return True

    @service.post('/api/state')
    def state(changes:dict):
        if len(json.dumps(changes)) > 16000000:
            raise HTTPException(413, '配置过大')
        with lib.db() as db:
            db.executemany('INSERT OR REPLACE INTO state VALUES(?,?)', [(k,json.dumps(v)) for k,v in changes.items()])
        return True

    @service.get('/api/media/{variant}/{key}')
    def media(variant:Literal['thumb','large','file','video'],key:str,private:bool=False):
        with lib.db() as db:
            row = db.execute("""SELECT ext,meta FROM media LEFT JOIN marks USING(id)
                WHERE id=? AND coalesce(json_extract(value,'$.private'),0)=?""",(key,private)).fetchone()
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
        if job.task in ('usb','probe') and (not job.roots or not set(job.roots).issubset(known)):
            raise HTTPException(400, '请重新扫描手机并选择目录')
        if job.task=='probe' and len(job.roots)!=1:
            raise HTTPException(400,'试读请只勾选一个目录。')
        if job.task in intelligence.FILES and (not ai_available or not job.consent):
            raise HTTPException(403,'当前版本或本次操作没有启用 AI 分析。')
        return runner.start(job)

    @service.post('/api/clear-ai')
    def clear_ai(body:dict):
        if body.get('confirm')!='clear':
            raise HTTPException(400,'需要确认清除')
        if not runner.lock.acquire(blocking=False):
            raise HTTPException(409,'请先停止后台任务')
        try:
            with lib.db() as db:
                db.execute('BEGIN IMMEDIATE')
                db.execute('DELETE FROM features')
                db.execute('DELETE FROM consent')
                db.execute('DROP TABLE IF EXISTS centers')
                db.execute("DELETE FROM state WHERE key='names'")
                db.execute("""UPDATE marks SET value=json_remove(value,'$.facesEdit')
                              WHERE json_type(value,'$.facesEdit') IS NOT NULL""")
                db.commit()
                db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
            intelligence.encoder.cache_clear()
        finally:
            runner.lock.release()
        return True

    @service.get('/api/job')
    def job():
        return runner.info

    @service.post('/api/stop')
    def stop():
        runner.stop.set()
        return True

    @service.post('/api/rank')
    def rank(body:dict[str,str]):
        with lib.db() as db:
            if not ai_available or not db.execute("SELECT 1 FROM consent WHERE task='scene'").fetchone():
                raise HTTPException(403,'请先在本地智能索引中启用画面搜索。')
        return intelligence.rank(lib,body.get('query',''),body.get('other',''),body.get('exclude',''))

    studio_lock = threading.Lock()

    @service.post('/api/studio/{action}')
    def studio(action:Literal['models','plan'], body:StudioRequest):
        if not body.consent:
            raise HTTPException(403, '请先确认本次本地连接。')
        if not studio_lock.acquire(blocking=False):
            raise HTTPException(409, '请等待上一条排片请求结束。')
        try:
            if action=='models':
                return {'models': director.models(body.provider)}
            return director.suggest(body.provider, body.model, body.goal, body.selection)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        finally:
            studio_lock.release()

    @service.post('/api/exit')
    def close():
        if runner.info['running']:
            raise HTTPException(409,'请先停止后台任务')
        if shutdown:
            shutdown()
        return True

    service.mount('/', StaticFiles(directory=WEB, html=True))
    return service
