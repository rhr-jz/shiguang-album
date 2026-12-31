"""Optional local curation. No library access, arbitrary endpoints or model-directed actions."""
import argparse
import http.client
import json
from pathlib import Path
import re
import sys

PORTS = {'ollama': 11434, 'lmstudio': 1234}
GOALS = {'spectrum': '由暖到冷，红橙黄绿青蓝紫渐变',
         'contrast': '让相邻的色彩和画幅形成对比，首尾呼应',
         'diary': '尊重输入顺序，选择有变化的年度回顾'}
LIMIT = 24


def selection(data):
    if not isinstance(data, dict) or set(data) != {'version', 'batch', 'frames'} or data['version']!='shiguang.selection.v1':
        raise ValueError('需要拾光 v1 选片包。')
    if not isinstance(data['batch'],str) or not re.fullmatch('[0-9a-f]{12}',data['batch']):
        raise ValueError('选片批号无效。')
    frames = data['frames']
    if not isinstance(frames,list) or not 1 <= len(frames) <= LIMIT:
        raise ValueError('一次请选 1 至 24 张照片。')
    for i, frame in enumerate(frames,1):
        if (not isinstance(frame,dict) or set(frame) not in ({'id','shape','color'},{'id','shape','color','month'})
            or frame.get('id') != f'P{i:02}' or frame.get('shape') not in ('horizontal','vertical','square')
            or not isinstance(frame.get('color'),str) or not re.fullmatch('#[0-9a-fA-F]{6}',frame['color'])
            or ('month' in frame and (not isinstance(frame['month'],str) or not re.fullmatch(r'[0-9]{4}-(0[1-9]|1[0-2])',frame['month'])))):
            raise ValueError('选片包字段或编号有误。')
    return frames


def plan(payload, data):
    frames = selection(data)
    if not isinstance(payload,dict) or set(payload) != {'title','order','reason'}:
        raise ValueError('模型需要返回 title、order、reason 三个字段。')
    ids = {f['id'] for f in frames}
    order = payload['order']
    if (not isinstance(order,list) or not 1 <= len(order) <= len(ids)
        or any(not isinstance(x,str) or x not in ids for x in order) or len(set(order))!=len(order)):
        raise ValueError('排片编号重复、越界或为空。')
    for key,limit in [('title',48),('reason',500)]:
        text=payload[key]
        if not isinstance(text,str) or not 1 <= len(text.strip()) <= limit:
            raise ValueError('标题或说明缺失或过长。')
    return {'version':'shiguang.plan.v1','batch':data['batch'],**payload}


def request(provider, method, path, body=None):
    if provider not in PORTS:
        raise ValueError('仅支持 Ollama 和 LM Studio 的本机默认端口。')
    # HTTPConnection makes one request, without system proxies or redirects.
    conn=http.client.HTTPConnection('127.0.0.1',PORTS[provider],timeout=90 if body else 5)
    try:
        conn.request(method,path,json.dumps(body,ensure_ascii=False).encode() if body else None,
                     {'Content-Type':'application/json','Connection':'close'})
        response=conn.getresponse()
        if response.status != 200:
            raise ValueError(f'本机模型服务返回 {response.status}。请确认已加载本地聊天模型，或使用手动导入。')
        raw=response.read(512*1024+1)
        if len(raw)>512*1024:
            raise ValueError('本机模型响应超出大小限制。')
        return json.loads(raw)
    except (OSError,http.client.HTTPException) as exc:
        raise ValueError('无法连接本机服务或响应超时。请检查端口及模型状态。') from exc
    except (UnicodeError,json.JSONDecodeError,RecursionError) as exc:
        raise ValueError('本机服务没有返回有效的 JSON。') from exc
    finally:
        conn.close()


def models(provider):
    ollama=provider=='ollama'
    data=request(provider,'GET','/api/tags' if ollama else '/v1/models')
    rows=data.get('models' if ollama else 'data') if isinstance(data,dict) else None
    if not isinstance(rows,list):
        raise ValueError('无法读取已安装的本地模型。')
    result=[]
    for row in rows:
        if not isinstance(row,dict) or row.get('remote_host') or row.get('remote_model'):
            continue
        name=row.get('name' if ollama else 'id')
        if (isinstance(name,str) and re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.:/@+-]{0,150}',name)
            and 'cloud' not in name.lower() and '://' not in name and '..' not in name):
            result.append(name)
    return result[:200]


def suggest(provider, model, goal, data):
    frames=selection(data)
    if goal not in GOALS or model not in models(provider):
        raise ValueError('请从本地模型列表重新选择模型和目标。')
    rules=('你是摄影展编辑。只看到了色值、画幅、相对顺序和可选月份。禁止推断人物、地点或事件。'
           '按目标排列编号，每个编号只用一次，尽量用完全部。只输出一个 JSON 对象，不要代码块或思考过程。'
           '格式 {"order":["P01","P02"],"title":"中文展名","reason":"一句话说明理由"}。标题限12字，理由限50字。')
    body={'model':model,'temperature':0.25,'stream':False,'max_tokens':700,
          'messages':[{'role':'system','content':rules},
                      {'role':'user','content':GOALS[goal]+'\n'+json.dumps(frames,separators=(',',':'))}]}
    if provider=='ollama':
        body['response_format']={'type':'json_object'}
    else:
        schema={'type':'object','additionalProperties':False,'required':['order','title','reason'],
                'properties':{'order':{'type':'array','minItems':min(len(frames),3),'maxItems':len(frames),
                                       'items':{'type':'string','enum':[f['id'] for f in frames]}},
                              'title':{'type':'string','minLength':1,'maxLength':20},
                              'reason':{'type':'string','minLength':1,'maxLength':80}}}
        body['response_format']={'type':'json_schema','json_schema':{
            'name':'photo_order','strict':True,'schema':schema}}
    raw=request(provider,'POST','/v1/chat/completions',body)
    try:
        text=raw['choices'][0]['message']['content'].strip()
        payload=json.loads(re.sub(r'^```(?:json)?\s*|\s*```$','',text,flags=re.I))
    except (TypeError,IndexError,KeyError,AttributeError,ValueError,RecursionError) as exc:
        raise ValueError('模型没有给出有效的排片 JSON。可改用非推理聊天模型，或手动导入。') from exc
    return plan(payload,data)


def main():
    cli=argparse.ArgumentParser(description='拾光 · 仅处理你导出的选片描述')
    cli.add_argument('--provider',choices=PORTS,default='ollama')
    cli.add_argument('--model')
    cli.add_argument('--goal',choices=GOALS,default='spectrum')
    cli.add_argument('--input',type=Path)
    cli.add_argument('--output',type=Path)
    cli.add_argument('--send-local',action='store_true')
    args=cli.parse_args()
    try:
        if not args.input:
            print('\n'.join(models(args.provider)) or '未发现本地模型')
            return
        if args.input.stat().st_size>32768:
            raise ValueError('选片包超出 32 KiB。')
        data=json.loads(args.input.read_text('utf-8-sig'))
        frames=selection(data)
        if not args.send_local:
            print('校验通过，共',len(frames),'项。未连接模型。')
            return
        if not args.model or not args.output or args.output.exists():
            raise ValueError('请指定模型和新的输出文件。')
        result=suggest(args.provider,args.model,args.goal,data)
        with args.output.open('x',encoding='utf8') as f:
            json.dump(result,f,ensure_ascii=False,indent=2)
    except (OSError,ValueError,RecursionError) as exc:
        sys.exit(str(exc))


if __name__=='__main__':
    main()
