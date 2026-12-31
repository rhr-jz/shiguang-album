"""Test the companion prompt library without using a real clipboard or library."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import sys
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
(root/'.work').mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root/'docs'))) as srv:
    Thread(target=srv.serve_forever,daemon=True).start()
    try:
        url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:'+str(srv.server_port)+'/prompts.html'
        with sync_playwright() as p:
            b=p.chromium.launch(channel='msedge')
            tab=b.new_page(viewport={'width':1366,'height':920})
            errors=[]
            tab.on('pageerror',lambda e:errors.append(str(e)))
            tab.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}})")
            tab.goto(url,timeout=75000)
            tab.evaluate("document.fonts.ready")
            expect(tab.locator('article')).to_have_count(48)
            expect(tab.locator('#p01 .type')).to_contain_text('先试这八件')
            assert all('**' not in k for k in tab.locator('.type').all_text_contents())
            assert tab.locator('.hero img').evaluate('x=>x.naturalWidth>100')
            tab.screenshot(path=str(root/'.work/recipes.png'))
            tab.locator('#search').fill('彩虹')
            expect(tab.locator('article:visible')).to_have_count(1)
            tab.locator('article:visible button').click()
            text=tab.evaluate('window.copied')
            assert '不要扫描其他目录' in text and '七彩虹图' in text
            tab.locator('#search').fill('')
            tab.locator('#kind').select_option(label='色卡')
            assert tab.locator('article:visible').count()>3
            tab.locator('#kind').select_option('')
            assert tab.locator('article:visible').count()==48
            tab.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('disabled')}}")
            tab.locator('#p48 button').click()
            expect(tab.locator('dialog')).to_be_visible()
            assert '下一年' in tab.locator('textarea').input_value()
            tab.locator('dialog button').click()
            tab.evaluate("location.hash='#p03'")
            expect(tab.locator('#p03')).to_be_in_viewport()
            for w in (320,390,768,1366):
                tab.set_viewport_size({'width':w,'height':844})
                assert tab.evaluate('document.documentElement.scrollWidth')<=w
                if w==390:tab.screenshot(path=str(root/'.work/recipes-mobile.png'))
            assert not errors,errors
            print('48 recipes, full text, clipboard fallback, links, filters, 4 viewport widths OK')
            b.close()
    finally:
        srv.shutdown()
