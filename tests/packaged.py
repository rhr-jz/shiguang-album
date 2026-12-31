"""Run the actual executable in a clean profile, with no real device or network services."""
import json
import os
import http.cookiejar
from pathlib import Path
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPCookieProcessor, ProxyHandler, Request

with TemporaryDirectory() as tmp:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    host=f'http://127.0.0.1:{port}'
    launch=[str(Path(sys.argv[1]).resolve())]
    if len(sys.argv)>2:launch+=sys.argv[2:]
    log=Path(tmp)/'console'
    with log.open('wb') as out:
        p=subprocess.Popen(launch+['--no-browser','--data',str(Path(tmp)/'Library'),'--port',str(port)],
                           stdout=out,env={**os.environ,'PYTHONUTF8':'1'})
    try:
        for _ in range(240):
            if b'/start/' in log.read_bytes():break
            assert p.poll() is None,'launch failed'
            time.sleep(.25)
        address=log.read_text(encoding='utf8',errors='ignore').splitlines()[-1]
        assert address.startswith(host+'/start/')
        client=build_opener(ProxyHandler({}),HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def get(path,body=None,origin=host,code=200,ct='application/json'):
            headers={'Origin':origin,'X-Shiguang':'1','Content-Type':ct}
            if body is not None and not isinstance(body,bytes):body=json.dumps(body).encode()
            try:
                r=client.open(Request(host+path,body,headers),timeout=20)
            except HTTPError as e:
                assert e.code==code,(path.split('/')[1],e.code,code)
                return
            assert r.status==code and 'no-store' in r.headers['Cache-Control']
            return r.read()
        get('/api/library',code=403)
        assert '拾光'.encode() in get(address[len(host):])
        get(address[len(host):],code=403)
        get('/api/library',origin='https://example.org',code=403)
        get('/api/job',{'task':'probe','roots':['invalid']},code=400)
        for task in ['ocr','scene','people']:
            get('/api/job',{'task':task},code=403)
        get('/api/rank',{'query':'test'},code=403)
        get('/api/clear-ai',{},code=400)
        get('/api/studio/models',{'provider':'ollama'},code=403)
        get('/api/studio/models',{'provider':'external','consent':True},code=422)
        get('/api/studio/plan',{'provider':'lmstudio','consent':True,'selection':{'note':'not allowed'}},code=400)
        assert b'shiguang.selection.v1' in get('/studio.js')
        data=Path('docs/demo/5.jpg').read_bytes()
        form=(b'--form\r\nContent-Disposition: form-data; name="source"\r\n\r\nsample.jpg\r\n'
              b'--form\r\nContent-Disposition: form-data; name="file"; filename="sample.jpg"\r\n'
              b'Content-Type: image/jpeg\r\n\r\n'+data+b'\r\n--form--\r\n')
        for expected in [b'"added"',b'"duplicate"']:
            assert get('/api/import',form,ct='multipart/form-data; boundary=form')==expected
        lib=json.loads(get('/api/library'))
        x,=lib['items']
        assert not x.get('noPreview') and not lib['consent'] and not lib['hasAI']
        path='/api/media/file/'+x['id']
        assert get(path)==data
        get('/api/job',{'task':'verify'})
        for _ in range(100):
            job=json.loads(get('/api/job'))
            if not job['running']:break
            time.sleep(.05)
        assert not job['running'] and job['added']==1 and job['failed']==0
        get('/api/mark',{x['id']:{'private':True}})
        get(path,code=404)
        assert not json.loads(get('/api/library'))['items']
        assert get(path+'?private=true')==data
        get('/api/clear-ai',{'confirm':'clear'})
        assert get(path+'?private=true')==data
        get('/api/exit',{})
        assert p.wait(15)==0
        print('Packaged smoke test passed',sys.platform,'AI runtime:',lib['ai'])
    finally:
        if p.poll() is None:
            p.terminate()
            p.wait(20)
