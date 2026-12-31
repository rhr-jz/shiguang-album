"""Browser smoke checks on a new profile. Pass the URL of an empty test library only."""
import os, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
url=sys.argv[1]
(root/'.work').mkdir(exist_ok=True)
with sync_playwright() as pw:
    engine=os.getenv('ENGINE','chromium')
    browser=(pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL','msedge'),args=['--enable-unsafe-swiftshader'])
             if engine=='chromium' else getattr(pw,engine).launch())
    p=browser.new_page(viewport={'width':1366,'height':870})
    p.set_default_timeout(15000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
    p.on("dialog",lambda d:d.accept())
    external=[]
    p.on('request',lambda r:external.append(r.method) if url.startswith('file:') and r.url.startswith(('http:','https:')) else None)
    p.goto(url,timeout=90000,wait_until='domcontentloaded')
    def click(a,pre=''):
        p.locator(f'{pre} [data-do="{a}"]:visible').first.click()
        p.wait_for_timeout(110)
    def nav(a):
        p.locator(f'#rail [data-nav="{a}"]').first.click()
        p.wait_for_timeout(170)
    def close():
        if p.locator('#viewer[open]').count():click('close')
        if p.locator('#modal[open]').count():click('dismiss')
    def snap(a):
        p.screenshot(path=str(root/'.work'/('test-'+a+'.jpg')),quality=80)
    expect(p.locator('.tile')).to_have_count(20)
    expect(p.locator('.mode')).to_contain_text('示例图库')
    p.evaluate("document.fonts.ready")
    print('font',p.evaluate("document.fonts.check('400 20px \"LXGW WenKai GB Screen\"')"))
    click('play')
    expect(p.locator('#frame')).to_be_visible()
    close()
    click('usb')
    expect(p.locator('#devices')).to_be_visible()
    snap('usb')
    close()
    nav('places')
    pins=p.locator('.mapPin')
    expect(pins.first).to_be_visible()
    assert sum(map(int,pins.all_text_contents()))==20
    assert p.locator('.mapPhotos .tile').evaluate_all(
        '(els)=>els[0].getBoundingClientRect().bottom <= els[2].getBoundingClientRect().top')
    pins.first.click()
    expect(p.locator('#near .tile')).to_have_count(int(pins.first.inner_text()))
    click('resetMapList')
    p.locator('#mapyear').select_option('2024')
    expect(p.locator('#near .tile')).to_have_count(4)
    p.locator('#mapyear').select_option('')
    expect(p.locator('#near .tile')).to_have_count(20)
    snap('map')
    click('plus')
    click('fit')
    nav('people')
    nav('works')
    snap('cards')
    for k in ['seasons','compare','color','day','show','film','revisit','museum','family']:
        print('opening',k,flush=True)
        p.locator(f'[data-work="{k}"]').click()
        p.wait_for_timeout(300)
        if k=='family':
            expect(p.locator('#matches')).to_have_count(1)
            continue
        expect(p.locator('#modal')).to_be_visible()
        if k=='day':click('reveal')
        if k=='seasons':
            p.locator('#season0').select_option(index=1)
            selected=p.locator('#season0').input_value()
            expect(p.locator('.seasonFrame img').first).to_have_attribute('data-id',selected)
            click('fill')
            expect(p.locator('.seasonFrame img').first).to_have_css('object-fit','cover')
            click('whole')
            expect(p.locator('.seasonFrame img').first).to_have_css('object-fit','contain')
            for width,height in [(320,650),(390,844),(1192,841),(1366,870)]:
                p.set_viewport_size({'width':width,'height':height})
                assert p.locator('#modal').evaluate('(d)=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight+1')
            click('keep')
            expect(p.locator('#msg')).to_contain_text('已保存')
            with p.expect_download() as poster:click('poster')
            assert poster.value.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
            close()
            p.locator('[data-work=seasons]').click()
            expect(p.locator('#season0')).to_have_value(selected)
        if k=='museum':
            p.wait_for_timeout(1400)
            snap('museum')
        close()
    nav('all')
    click('filter')
    p.locator('#from').fill('2025-09-01')
    click('apply')
    expect(p.locator('.tile')).to_have_count(8)
    click('reset')
    with tempfile.TemporaryDirectory() as tmp:
        samples=[str(root/'docs/demo'/f'{i}.jpg') for i in [0,2,5,0]]
        p.set_input_files('#files',samples)
        expect(p.locator('#modal')).to_contain_text('新增 3 项',timeout=20000)
        expect(p.locator('#modal')).to_contain_text('重复 1 项')
        close()
        expect(p.locator('.tile')).to_have_count(3)
        nav('places')
        expect(p.locator('#near h2')).to_contain_text('未定位')
        expect(p.locator('#near .tile')).to_have_count(3)
        expect(pins).to_have_count(0)
        nav('all')
        p.locator('.tile').first.click()
        p.locator('#note').fill('test-春日-<b>秋天</b>')
        click('save')
        expect(p.locator('#viewerMsg')).to_contain_text('已保存')
        click('star','#viewer')
        close()
        desktop='127.0.0.1' in url and '/start/' in url
        if desktop:p.reload()
        p.locator('#q').fill('春日')
        expect(p.locator('.tile')).to_have_count(1)
        click('reset')
        click('select')
        click('all','#tray')
        click('export','#tray')
        with p.expect_download() as copy:click('safe')
        import zipfile
        with zipfile.ZipFile(copy.value.path()) as z:
            assert z.namelist()==['photo-001.jpg','photo-002.jpg','photo-003.jpg']
            assert all(b'Exif\x00\x00' not in z.read(name) for name in z.namelist())
        with p.expect_download() as info:click('zip')
        with zipfile.ZipFile(info.value.path()) as z:
            assert len(z.namelist())==4 and '选片.csv' in z.namelist() and z.testzip() is None
        print('export verified')
        close()
        click('done')
        p.locator('.tile').first.click()
        click('private','#viewer')
        expect(p.locator('.tile')).to_have_count(2)
        click('settings')
        click('privateView')
        expect(p.locator('.tile')).to_have_count(1)
        p.locator('.tile').first.click()
        click('private','#viewer')
        nav('all')
        expect(p.locator('.tile')).to_have_count(3)
        for width in [320,390,768,1280]:
            p.set_viewport_size({'width':width,'height':850})
            p.wait_for_timeout(200)
            assert p.evaluate('document.documentElement.scrollWidth')<=width, width
        if not desktop:
            p.reload(timeout=90000)
            expect(p.locator('.mode')).to_contain_text('示例图库')
            click('switch')
            click('mine')
            expect(p.locator('.tile')).to_have_count(0)
            if not url.startswith('file:'):
                click('switch')
                click('persist')
                p.set_input_files('#files',samples[:1])
                expect(p.locator('#modal')).to_contain_text('新增 1 项',timeout=20000)
                close()
                p.reload(timeout=90000)
                click('switch')
                click('persist')
                expect(p.locator('.tile')).to_have_count(1)
                p.locator('.tile').first.click()
                with p.expect_download() as restored: click('original','#viewer')
                assert restored.value.path().read_bytes()==Path(samples[0]).read_bytes()
                close()
                click('settings')
                click('forget')
                expect(p.locator('.mode')).to_contain_text('示例图库')
    assert not external,external
    print('errors',errors)
    assert not errors, errors
    browser.close()
