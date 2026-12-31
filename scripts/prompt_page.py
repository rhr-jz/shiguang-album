"""Render a zero-dependency, searchable companion to the public Markdown recipes."""
import html
import json
import re
from pathlib import Path

base = Path(__file__).resolve().parents[1]
text = (base/'PROMPTS.md').read_text(encoding='utf8')
intro = text.split('```text\n',1)[1].split('\n```',1)[0]
cards = []
recipes = []
group = '先试这八件'
escape = html.escape
for title,body in re.findall(r'^(?:### |\*\*(?=\d\d))(.+?)\n(.*?)(?=^### |^\*\*\d\d|\Z)',text,re.S|re.M):
    if not title[:2].isdigit():
        assert len(title)<24
        group = title
        continue
    num, rest = title.rstrip('*').split('　',1)
    name, kind = rest.split(' · ')
    content = body.split('```text\n',1)[1].split('\n```',1)[0] if '```text\n' in body else body.split('> ',1)[1].strip()
    assert int(num)==len(cards)+1
    recipes.append(dict(num=num, group=group, kind=kind, name=name, content=content))
    cards.append(f'''<article id="p{num}" data-kind="{escape(kind)}">
    <div class="type"><strong>{num}</strong>{escape(group)}<span>{escape(kind)}</span></div>
    <h2>{escape(name)}</h2>
    <p>{escape(content)}</p>
    <footer><a href="#p{num}" aria-label="{num} 的直达链接">直达链接</a><button type="button">复制提示词</button></footer>
    </article>''')
assert len(cards)==48
out = '''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>48 条创作提示词 · 拾光相册</title>
<link rel="icon" href="./mark.svg">
<link rel="stylesheet" href="./font/wenkai.css"><link rel="stylesheet" href="./recipes.css">
<script defer src="./recipes.js"></script>
</head><body><main>
<header><a href="./"><img src="./mark.svg" width="38" height="38" alt="">拾光相册</a>
<nav><a href="./#guide/ai">本地 AI 指南</a><a href="./#album">打开相册 ↗</a></nav></header>
<section class="hero"><div><small>拾光创作工坊　/　48 个起点</small>
<h1>从一张照片，走到一座展馆</h1>
<p>试着把一年的影像排成彩虹，或从一组熟悉的照片里挑出四季。选好题目，复制给你自己的本地助手。</p>
<a href="./#album">先玩示例图库 →</a></div><img src="./rainbow.png" alt="由示例照片中的彩色像素占比绘制的七彩虹图"></section>
<details><summary>复制时会附上哪些隐私约定？</summary><p id="intro">'''+escape(intro)+'''</p></details>
<p class="help">「色卡」只需工坊选片 JSON。涉及看图、时间或工具时，需要另外提供经本人检查的副本、日期或本机处理能力。排片回传请同时使用工坊里的格式与批号。</p>
<section class="filters"><input id="search" type="search" placeholder="搜索彩虹、四季、展签…" aria-label="搜索创作提示词"><select id="kind" aria-label="所需输入"><option value="">全部类型</option><option>色卡</option><option>看图</option><option>时间</option><option>工具</option></select><output aria-live="polite">48 条</output></section>
<div class="catalog">'''+''.join(cards)+'''</div>
<p id="empty" hidden>没有找到匹配项。换一个关键词，或切回全部类型。</p>
<div id="notice" role="status"></div>
<dialog><label>浏览器限制了剪贴板，请手动复制<textarea readonly rows="9"></textarea></label><form method="dialog"><button>关闭</button></form></dialog>
</main></body></html>'''
(base/'docs/prompts.html').write_text(out,encoding='utf8',newline='\n')
(base/'docs/prompts.json').write_text(json.dumps(dict(intro=intro, recipes=recipes),
    ensure_ascii=False, indent=2)+'\n',encoding='utf8',newline='\n')
