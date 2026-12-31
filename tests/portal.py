"""Browser checks for a fresh public or local Pages site. Only use bundled samples."""
import os
from pathlib import Path
import sys
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
base = sys.argv[1].split('#')[0]
engine = os.getenv('ENGINE', 'chromium')
assets = {
    'windows': 'Windows-x64.zip', 'offline': 'Offline.zip',
    'mac-arm64': 'macOS-arm64.tar.gz', 'mac-x64': 'macOS-x64.tar.gz',
    'linux-arm64': 'Linux-arm64.tar.gz', 'linux-x64': 'Linux-x64.tar.gz'
}
devices = [
    ('Win32', 'Windows NT 10.0; Win64; x64', 0, {}, 'windows'),
    ('Win32', 'Windows NT 10.0', 0, {}, 'offline'),
    ('Win32', 'Windows NT 10.0; Win64; x64', 0, {'architecture':'arm','bitness':'64'}, 'offline'),
    ('Win32', 'Windows NT', 0, {'architecture':'x86','bitness':'32'}, 'offline'),
    ('MacIntel', 'Intel Mac OS X', 0, {}, 'offline'),
    ('MacIntel', 'Intel Mac OS X', 0, {'architecture':'arm','bitness':'64'}, 'mac-arm64'),
    ('MacIntel', 'Intel Mac OS X', 0, {'architecture':'x86','bitness':'64'}, 'mac-x64'),
    ('Linux x86_64', 'X11; Linux x86_64', 0, {}, 'linux-x64'),
    ('Linux', 'X11; Linux aarch64', 0, {}, 'linux-arm64'),
    ('Linux x86_64', 'X11; CrOS x86_64', 0, {}, 'web'),
    ('Linux aarch64', 'Android Mobile', 5, {}, 'web'),
    ('MacIntel', 'Macintosh Safari', 5, {}, 'web'),
    ('iPhone', 'Mobile Safari', 5, {}, 'web'),
    ('Other', 'Unknown', 0, {}, 'web'),
    ('Linux', 'HarmonyOS Android Mobile', 5, {}, 'web')
]
mock = """Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async t=>window.copied=t}})
    Object.defineProperty(navigator,'share',{configurable:true,value:async d=>window.shared=d})"""

with sync_playwright() as pw:
    b = (pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL','msedge')) if engine=='chromium'
         else getattr(pw, engine).launch())
    p = b.new_page(viewport={'width':1366,'height':900})
    p.add_init_script(mock)
    errors, network = [], []
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.on('request', lambda r:network.append((r.method,r.url)))
    p.set_default_timeout(30000)
    expect.set_options(timeout=20000)
    p.goto(base, timeout=85000, wait_until='domcontentloaded')
    find = p.locator
    expect(find('.welcome')).to_be_visible()
    p.evaluate('document.fonts.ready')
    assert not [u for _, u in network if 'wenkai.woff' in u]
    outcomes = p.evaluate("""async rows=>{
      const {detect}=await import('./devices.js')
      return rows.map(([platform,userAgent,maxTouchPoints,hints])=>
        detect({platform,userAgent,maxTouchPoints},hints).recommended)
    }""", devices)
    assert outcomes == [row[-1] for row in devices], outcomes
    print('device profiles',len(outcomes))

    def nav(tab):
        find('.topLine a[href="#'+tab+'"]').first.click()
        expect(find('.topLine nav a[aria-current=page]')).to_have_attribute('href','#'+tab)

    def fit():
        for width in [320,390,720,768,840,1024,1366]:
            p.set_viewport_size({'width':width,'height':820})
            size=p.evaluate('document.documentElement.scrollWidth')
            assert size<=width,(p.url,size,width)

    fit()
    nav('features')
    expect(find('.featureGrid article')).to_have_count(27)
    fit()
    find('[data-format="1"]').click()
    expect(find('.featureGrid article:visible')).to_have_count(10)
    nav('guide')
    fit()
    for h in ['usb','organize','ai','safety','create','export','help','import','first']:
        find('.guideRail a[href="#guide/'+h+'"]').click()
        expect(find('#chapterSelect')).to_have_value(h)
        expect(find('.guideList li').first).to_be_visible()
    nav('download')
    fit()
    for key,suffix in assets.items():
        find('[data-build="'+key+'"]').click()
        a = find('.chosen a[download]')
        expected = 'Shiguang-'+suffix
        assert a.get_attribute('href').endswith('/'+expected)
        expect(find('.installCopy')).to_contain_text(expected)
    find('[data-build="web"]').click()
    expect(find('.chosen [data-launch=pick]')).to_be_visible()
    print('navigation, catalog, guides, download choices and widths OK')
    nav('prompts')
    fit()
    expect(find('.recipeGrid article')).to_have_count(48)
    find('#recipeSearch').fill('七彩虹图')
    expect(find('.recipeGrid article')).to_have_count(1)
    find('[data-prompt="01"]').click()
    p.wait_for_function("window.copied?.includes('七彩虹图')")
    assert '不要扫描其他目录' in p.evaluate('window.copied')
    find('#recipeSearch').fill('不存在的词abcxyz')
    find('[data-clear]').click()
    find('[data-format="色卡"]').click()
    assert find('.recipeGrid article').count()>2
    find('[data-format=""]').click()
    find('[data-share]').click()
    assert p.evaluate("window.shared.url")==urljoin(base,'./')
    find('.siteFoot [data-copy-site]').click()
    assert p.evaluate('window.copied')==urljoin(base,'./')
    p.evaluate('()=>{navigator.clipboard.writeText=async()=>{throw Error("blocked")}}')
    find('[data-prompt="48"]').click()
    expect(find('#manualCopy')).to_be_visible()
    assert '下一年' in find('#manualCopy textarea').input_value()
    find('[data-close-copy]').click()
    print('48 prompts, privacy prefix, search, filters, clipboard fallback, clean share URL OK')
    nav('home')
    find('.welcomeButtons [data-launch=rain]').click()
    expect(find('#printArea.rain canvas')).to_be_visible(timeout=80000)
    with p.expect_download() as d:
        find('[data-do=pngStudio]').click()
    assert d.value.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
    find('[data-do=dismiss]').click()
    expect(find('.tile')).to_have_count(20)
    find('.webLinks a[href="#home"]').click()
    expect(find('.welcome')).to_be_visible()
    with p.expect_file_chooser() as f:
        find('.welcomeButtons [data-launch=pick]').click()
    samples=[str(root/'docs'/'demo'/n) for n in ('6.jpg','9.jpg','6.jpg')]
    f.value.set_files(samples)
    expect(find('#modal')).to_contain_text('新增 2 项，重复 1 项')
    find('[data-do=fresh]').click()
    expect(find('.studioHead')).to_contain_text('本次选片 · 2 张')
    expect(find('#printArea canvas')).to_be_visible()
    find('[data-do=dismiss]').click()
    find('[data-do=select]').click()
    find('[data-open]').first.click()
    expect(find('#tray')).to_contain_text('已选 1 项')
    find('.webLinks a[href="#guide"]').click()
    expect(find('.guideView')).to_be_visible()
    expect(find('#tray')).to_be_hidden()
    find('.topLine [href="#album"]').click()
    expect(find('#tray')).to_contain_text('已选 1 项')
    expect(find('.tile')).to_have_count(2)
    p.go_back()
    expect(find('.guideView')).to_be_visible()
    p.go_forward()
    expect(find('.tile:visible')).to_have_count(2)
    print('rainbow download, import, deduplication, selection and back navigation OK')
    for method,url in network:
        if url.startswith(('blob:','data:')):continue
        assert method=='GET' and urlparse(url).netloc==urlparse(base).netloc and '/api/' not in url,(method,url)
    assert not errors, errors
    p.close()
    # Mobile UA and viewport, independently of the desktop browser's own OS hints.
    for ua,label in [('iPhone; CPU iPhone OS 17_1 like Mac OS X','iPhone'),
                     ('Linux; Android 13; Mobile; MicroMessenger/8.0','Android 手机')]:
        m=b.new_page(user_agent='Mozilla/5.0 ('+ua+') AppleWebKit/605.1.15 Mobile',
                     viewport={'width':390,'height':844},has_touch=True)
        m.on('pageerror',lambda e:errors.append(str(e)))
        m.goto(base,wait_until='domcontentloaded',timeout=80000)
        expect(m.locator('.deviceBar strong')).to_have_text(label)
        if 'Android' in ua:expect(m.locator('.inApp')).to_be_visible()
        m.locator('.deviceBar a[href="#download"]').click()
        expect(m.locator('.chosen h2')).to_contain_text('网页版')
        m.locator('.topLine a[href="#guide"]').click()
        m.locator('#chapterSelect').select_option('usb')
        expect(m.locator('.guideBody h1')).to_contain_text('手机照片')
        m.close()
    assert not errors, errors
    print(engine,'mobile recommendations, in-app browser and network checks OK')
    b.close()
