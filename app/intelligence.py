"""Optional CPU-only inference. Download only pinned assets, never send media or queries."""
import json
import importlib.util
import urllib.request
from functools import lru_cache

from .encoder import Encoder
from .library import digest

CLIP = 'https://huggingface.co/Xenova/chinese-clip-vit-base-patch16/resolve/f26904860903e70e050b8f48255e5f48401816e9/'
ZOO = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/'
FILES = {
    'scene': [
        ('tokenizer.json', CLIP+'tokenizer.json', '7dfbf1966ebf99d471c3796e9b457329d2b2182b817e144f1e904b957745c839'),
        ('model_quantized.onnx', CLIP+'onnx/model_quantized.onnx', 'a2c2849329eafb24100acec5a9421a39f8cb445296444c5c98855b69e5e7a751')],
    'people': [
        ('yunet.onnx', ZOO+'face_detection_yunet/face_detection_yunet_2023mar.onnx', '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4'),
        ('sface.onnx', ZOO+'face_recognition_sface/face_recognition_sface_2021dec.onnx', '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79')],
    'ocr': []
}


def available():
    return all(importlib.util.find_spec(n) is not None for n in
               ('numpy','cv2','onnxruntime','tokenizers','rapidocr_onnxruntime'))


def models(lib, task, stop, report, download=False):
    for name, url, expected in FILES[task]:
        path = lib.models / name
        if path.exists() and digest(path) == expected:
            continue
        if not download:
            raise ValueError('模型缺失或校验未通过。本次未授权下载，请检查模型目录。')
        tmp = path.with_suffix('.part')
        report('下载 ' + name)
        with urllib.request.urlopen(url, timeout=60) as src, tmp.open('wb') as dst:
            while data := src.read(1024*512):
                if stop.is_set():
                    return
                dst.write(data)
                report('下载 ' + name + ' · %.1f MB' % (dst.tell()/1000000))
        if digest(tmp) != expected:
            raise ValueError('模型下载不完整或校验失败，未加载。可按说明手动放置模型。')
        tmp.replace(path)


@lru_cache(1)
def encoder(folder):
    return Encoder(folder)


def rank(lib, query='', other='', exclude=''):
    import numpy as np
    with lib.db() as cx:
        rows = cx.execute("""SELECT id,vec FROM features LEFT JOIN marks USING(id)
            WHERE vec IS NOT NULL AND NOT coalesce(json_extract(value,'$.hidden'),0)
            AND NOT coalesce(json_extract(value,'$.private'),0)""").fetchall()
    if not rows:
        return {}
    keys, blobs = zip(*rows)
    matrix = np.frombuffer(b''.join(blobs), np.float32).reshape(len(rows), -1)
    if other:
        if other not in keys:
            return {}
        vec = matrix[keys.index(other)]
    else:
        vec = encoder(lib.models).encode(query=query)
    if exclude:
        vec = vec - .35 * encoder(lib.models).encode(query=exclude)
    return dict(zip(keys, (matrix @ vec).round(5).tolist()))


def index(lib, task, stop, progress, download=False):
    import numpy as np
    import cv2
    cv2.setNumThreads(2)
    def report(name):
        progress.update(current=name)
    models(lib, task, stop, report, download)
    if stop.is_set():
        return
    report('正在准备本地模型')
    if task == 'scene':
        model = encoder(lib.models)
    if task == 'ocr':
        from rapidocr_onnxruntime import RapidOCR
        model = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
    if task == 'people':
        detect = cv2.FaceDetectorYN.create(str(lib.models / 'yunet.onnx'), '', (320,320), .85)
        match = cv2.FaceRecognizerSF.create(str(lib.models / 'sface.onnx'), '')
    col = dict(ocr='ocr', scene='vec', people='faces')[task]
    groups = {}
    with lib.db() as cx:
        done = {r[0] for r in cx.execute(f'SELECT id FROM features WHERE {col} IS NOT NULL')}
        if task == 'people':
            cx.execute('CREATE TABLE IF NOT EXISTS centers(key TEXT PRIMARY KEY,vec BLOB)')
            groups = {k:np.frombuffer(v,np.float32) for k,v in cx.execute('SELECT * FROM centers')}
    rows = [m for m in lib.items() if m['id'] not in done and not any(
        m.get(k) for k in ('hidden','private','noPreview'))]
    progress.update(total=len(rows))
    for item in rows:
        if stop.is_set():
            break
        key = item['id']
        def permitted(cx):
            return not cx.execute("""SELECT 1 FROM marks WHERE id=? AND
                (json_extract(value,'$.private') OR json_extract(value,'$.hidden'))""",(key,)).fetchone()
        with lib.db() as cx:
            if not permitted(cx):
                continue
        report(item['name'])
        new_centers={}
        try:
            if task == 'scene':
                data = model.encode(path=lib.thumb(key)).tobytes()
            else:
                from PIL import Image
                with Image.open(lib.thumb(key, True)) as im:
                    if task == 'people':
                        im.thumbnail((1080,1080))
                    arr = np.array(im)[:,:,::-1].copy()
                if task == 'ocr':
                    lines,_ = model(arr)
                    data = ' '.join(t[1] for t in lines or [] if t[2]>.55)
                else:
                    h,w = arr.shape[:2]
                    detect.setInputSize((w,h))
                    faces = detect.detect(arr)[1]
                    found = []
                    for face in ([] if faces is None else faces):
                        v = match.feature(match.alignCrop(arr, face)).flatten()
                        v /= max(np.linalg.norm(v), 1e-8)
                        used = {f['group'] for f in found}
                        score, group = max(((float(v@c), g) for g,c in groups.items() if g not in used), default=(0,''))
                        if score < .48:
                            group = key[:16]+'-'+str(len(found))
                            new_centers[group] = v
                        found.append(dict(group=group, box=(face[:4]/[w,h,w,h]).tolist()))
                    data = json.dumps(found)
            with lib.db() as cx:
                cx.execute('BEGIN IMMEDIATE')
                if not permitted(cx):
                    continue
                for group,vec in new_centers.items():
                    cx.execute('INSERT OR REPLACE INTO centers VALUES(?,?)', (group,vec.tobytes()))
                groups.update(new_centers)
                cx.execute(f'INSERT INTO features(id,{col}) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET {col}=excluded.{col}',(key,data))
            progress['added'] += 1
        except Exception as err:
            progress['failed'] += 1
            progress['lastError'] = type(err).__name__ + ' · ' + item['name']
