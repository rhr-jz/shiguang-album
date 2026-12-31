import {$,$$,icon,esc,say,guard} from './ui.js'
import {assetURL,repository,releaseURL,version,persistent} from './store.js'
import {identify,packages} from './devices.js'
import {chapters,instructions,features} from './guide.js'

const tabs={home:'首页',features:'功能一览',guide:'使用指南',download:'下载',prompts:'AI 提示词'}
const root=document.createElement('div')
root.id='portal'
const siteURL=new URL('./',location.href).href
const cover=(n,alt='',priority=false)=>`<img src="./demo/${n}.jpg" alt="${alt}" ${priority?'fetchpriority="high"':'loading="lazy"'}>`
const link=(hash,name,ic='arrow-right',style='textLink')=>`<a class="${style}" href="${hash}"${hash.startsWith('https:')?' target="_blank" rel="noopener"':''}>${name}${icon(ic)}</a>`
const button=(key,name,ic,style='outline')=>`<button type="button" class="${style}" data-launch="${key}">${ic?icon(ic):''}${name}</button>`
const action=(key,name,ic='arrow-right',style='filled')=>key.startsWith('#')?link(key,name,ic,style):button(key,name,ic,style)
const brand=`<a class="brand" href="#home" aria-label="拾光相册首页"><img src="./mark.svg" width="44" height="44" alt=""><div><strong>拾光相册</strong><span>SHIGUANG</span></div></a>`
const title=(k,h,p)=>`<div class="pageTitle"><span class="overline">${k}</span><h1>${h}</h1><p>${p}</p></div>`
const chip=(label,key,active)=>`<button type="button" data-format="${key}" aria-pressed="${key===active}">${label}</button>`
const tools=`<button type="button" class="shareSite" data-share aria-label="分享首页链接">${icon('link')}<span>分享</span></button>`
const shareLink=`<button type="button" class="textLink" data-copy-site>${icon('copy')}复制首页链接</button>`
const steps=rows=>`<ol class="guideList">${rows.map(([label,text],i)=>`<li><span>${i+1}</span><div><h3>${label}</h3><p>${text}</p></div></li>`).join('')}</ol>`
const artwork=`<div class="postcards" aria-label="示例风景照">
 <figure class="lakePrint">${cover(6,'雪山下的碧色湖泊与小船',true)}
 <figcaption>湖光山色<span>10.18</span></figcaption></figure>
 <figure class="beachPrint">${cover(9,'日落时分的海岸',true)}<figcaption>夏日来信</figcaption></figure>
 <svg class="flight" aria-hidden="true" viewBox="0 0 178 100" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <path d="M2 76C44 99 106 66 84 48S39 94 116 58Q133 51 146 32" stroke-dasharray="4 5"/>
  <path d="M128 27L174 4L158 44L150 30L174 4L144 25Z" fill="#fffbef"/><path d="M144 25L140 38L150 30"/><path d="M150 30L158 44L174 4Z" fill="#9ab39b"/></svg>
 <svg class="sunMark" viewBox="0 0 76 76" fill="none" aria-hidden="true" stroke="#cb8236" stroke-width="2.8" stroke-linecap="round"><path d="M13 59L1 56M23 40L3 26M40 29L33 5M59 25L64 9"/></svg>
</div>`
let device,album,catalog,section,serial=0,loading=false,featureTab=-1,search='',kind='',selection,albumY=0
const searchCards=new Map()
const isMobile=()=>device.mobile
const embeddedWarning=()=>device.embedded?`<div class="inApp">选照片或保存不方便？请用右上角菜单在系统浏览器中打开。${shareLink}</div>`:''
function heading(tab){
  return `<div class="siteHead"><div class="wrap topLine">${brand}
   <nav aria-label="网站导航">${Object.entries(tabs).map(([key,name])=>`<a href="#${key}" ${key===tab?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
   <div class="siteTools">${tools}${link('#album',album?'返回相册':'打开相册','arrow-right','filled')}</div></div></div>`
}
function bottom(){
  return `<div class="siteFoot"><div class="wrap footLine">${brand}
    <div>${link('#guide/safety','隐私和备份','shield-check')}${link('#guide/help','遇到问题','circle-help')}
    <a href="./demo/credits.txt" target="_blank" rel="noopener">示例图来源</a>
    <a href="${repository}" target="_blank" rel="noopener">GitHub</a></div>${shareLink}</div></div>`
}
function deviceBar(){
  const text=isMobile()?'可以直接选相册里的照片':device.recommended==='web'?'建议在浏览器里直接使用':device.recommended==='offline'?'可用网页或通用离线版':'可下载 '+packages[device.recommended].name+'，在电脑上长期保存'
  return `<div class="deviceBar"><div class="wrap"><div>${icon(isMobile()?'smartphone':'monitor')}<strong>${device.label}</strong><span>${text}</span></div>
    ${link('#download',isMobile()?'电脑版本':'查看下载') }<i></i>${link('#guide/usb','数据线导入','usb')}</div></div>`
}
function home(){
  const temp=persistent?'已开启浏览器保存，新选照片将保存在此浏览器。':'默认临时使用，刷新或关页前记得导出。'
  return `${embeddedWarning()}<section class="welcome"><div class="wrap welcomeGrid">
    <div class="intro"><div class="overline">${icon('sun')}私人相册 · 本地创作</div>
    <h1>把照片，变成<em>故事<svg aria-hidden="true" viewBox="0 0 146 14" preserveAspectRatio="none"><path d="M3 10Q65 -2 142 6Q108 6 96 11Q59 7 3 13Z" fill="#efba67"/></svg></em></h1>
    <p>整理手机里的照片，沿地图重走旅途，<br class="desktopBreak">把一年四季的颜色，画成一道彩虹。</p>
    <div class="welcomeButtons">${button('rain','用示例做彩虹','palette','filled')}${button('pick','选择我的照片','image-plus')}</div>
    <small class="localNote">${icon('shield-check')}无需注册，照片在本机处理</small>
    <span class="tempNote">${temp}</span>
    </div>${artwork}</div></section>
    ${deviceBar()}
    <section class="wrap homeWorks">
      <div class="sectionLine"><div><h2>想先玩点什么？</h2><span>点一张作品，用示例照片试试</span></div>${link('#features','全部功能')}</div>
      <div class="workShelf">
       ${[
        ['rain','七彩虹图','看看照片里哪种颜色最多','<img loading="lazy" src="./rainbow.png" alt="">'],
        ['seasons','我的四季','拼一张四季明信片',[17,12,22,19].map(n=>cover(n)).join('')],
        ['compare','时间折叠','拉动滑块，看两幅风景交错',cover(0)+cover(2)+'<span>'+icon('chevron-left')+icon('chevron-right')+'</span>'],
        ['film','记忆放映机','让旅行照片连成一场放映',cover(18)+'<span>'+icon('play')+'</span>']
       ].map(([key,name,hint,html])=>`<button data-launch="${key}" class="preview"><div class="previewArt ${key}Art">${html}</div><div class="workLabel"><div><h3>${name}</h3><small>${hint}</small></div>${icon('arrow-right')}</div></button>`).join('')}
      </div>
    </section>
    <section class="wrap shortcuts">
     ${[['guide/first','book-open','第一次使用','跟着步骤，保存第一张作品'],['download','download','下载与安装','按电脑系统选版本'],['prompts','sparkles','48 条 AI 提示词','复制到自己的助手，探索更多创意']].map(([hash,ic,name,description])=>`<a href="#${hash}">${icon(ic)}<div><h3>${name}</h3><small>${description}</small></div>${icon('chevron-right')}</a>`).join('')}
    </section>`
}
function featureView(){
  const entries=features.map(([name,path,items],i)=>`<section class="suite" ${featureTab!==-1&&featureTab!==i?'hidden':''}><div class="sectionLine"><h2>${name}</h2><span>${path}</span></div>
  <div class="featureGrid">${items.map(([ic,name,description,key])=>`<article><h3>${icon(ic)}${name}</h3><p>${description}</p>
    ${action(key,key.startsWith('#')?'查看步骤':'用示例体验','arrow-right','textLink')}</article>`).join('')}</div></section>`)
  return `<div class="wrap inside">${title('拾光玩法','从找照片到办一场展览','按你想做的事找功能。示例体验只使用公开风景照，和自己的图库分开。')}
   <div class="chips" aria-label="按功能筛选">${['全部',...features.map(t=>t[0])].map((t,i)=>chip(t,i-1,featureTab)).join('')}</div>
   ${entries.join('')}</div>`
}
function guideView(chapter){
  const options=instructions(device)
  if(!Object.hasOwn(options,chapter))chapter='first'
  const [name,description,rows,target,cta]=options[chapter],index=chapters.findIndex(x=>x[0]===chapter)
  const follow=chapters[index+1]
  return `<div class="wrap inside guideView"><div class="guideRail">
    <h2>使用指南</h2>
    <nav aria-label="指南目录">${chapters.map(([k,ic,label])=>`<a href="#guide/${k}" ${k===chapter?'aria-current="page"':''}>${icon(ic)}${label}</a>`).join('')}</nav>
    <select aria-label="切换指南章节" id="chapterSelect">${chapters.map(([k,ic,label])=>`<option value="${k}" ${k===chapter?'selected':''}>${label}</option>`).join('')}</select>
  </div><article class="guideBody">
  ${title('指南　/　'+chapters[index][2],name,description)}
  <div class="siteActions">${action(target,cta,chapters[index][1])}${chapter==='ai'?link('#prompts','浏览 48 条提示词'):chapter==='usb'?shareLink:''}</div>
    ${steps(rows)}
    <div class="siteActions repeatAction">${action(target,cta,chapters[index][1])}</div>
  ${chapter==='ai'?`<details><summary>给熟悉本地助手的朋友 · 排片接口</summary><p>从工坊导出「选片 JSON」。让模型读取 frames 里的 id、color、shape 和可选 month，仅返回同批编号的排序。下面是示例，batch 要换成本次选片的批号。</p><pre>{"version":"shiguang.plan.v1","batch":"本次批号","title":"我的展览","order":["P02","P01"],"reason":"由暖入冷"}</pre><p>支持选取子集，编号不可重复。标题不超过 48 字，理由不超过 500 字，仅返回这五个字段。网页不会自动请求本机模型。</p></details>`:''}
  <div class="guideEnd">${link('#features','功能一览')}${follow?link('#guide/'+follow[0],'下一篇 · '+follow[2]):link('#home','回到首页')}</div>
  </article></div>`
}


function downloadView(){
  const id=selection||device.recommended,pack=packages[id]
  const labels={windows:'Windows 电脑',mac:'Mac 电脑',linux:'Linux 电脑'}
  const oslabel=labels[device.os]
  const unsure=oslabel&&device.recommended==='offline'
  const explanation=unsure?'没有确认适配的芯片版本，先推荐通用离线版。':device.mobile?'手机和平板直接用网页，无需安装。':device.recommended==='web'?'可以先用网页版，在下面手动选电脑版本。':'已为你选好版本，也可以在下方切换。'
  const manual=!!selection&&selection!==device.recommended
  const advice=pack?pack.feature||'轻量版，支持本地长期保存、读取已挂载的相机目录和可选的本机 AI 排片。文字识别等智能索引仅 Windows 完整版提供。':'点「选择我的照片」从设备上挑几张，或者把首页链接发到电脑上，从电脑下载桌面版。'
  const instructions=pack?[
    ['下载并解压',`找到下载的 <b>${pack.file}</b>，${id==='windows'||id==='offline'?'右键解压全部内容，或双击解压。':'用系统解压工具展开整个文件夹。'}`],
    ['打开拾光',`在解压后的文件夹里${id.startsWith('linux')?'运行':'双击'} <b>${pack.open}</b>。${id==='offline'?'用新版浏览器打开。关闭前记得保存作品。':'保持程序窗口打开，拾光会在本机浏览器里启动。'}`],
    ['选照片试一试',id==='offline'?'点「导入照片」选择文件，或先用示例图库体验。':'先试几张普通照片。要接手机，按连接指南先试读一项。请保留手机原件。']
  ]:null
  const choose=(key,name,chip,ic)=>`<button data-build="${key}" aria-pressed="${key===id}">${icon(ic)}<span>${name}<small>${chip}</small></span>${icon(key===id?'circle-check':'circle')}</button>`
  return `<div class="wrap inside downloadsPage">${embeddedWarning()}
    ${title('下载与安装','在你的设备上使用拾光','当前为 '+device.label+'。'+(manual?'你已手动切换版本，下载前请确认系统和芯片。':explanation))}
    <div class="downloadPane">
    <section class="chosen" id="chosen">
     <div class="overline">${icon(pack?'monitor':'smartphone')}${manual?'手动选择':'推荐使用'}${pack?'　·　'+version+' 测试版':''}</div>
     <h2>${pack?pack.name:'直接使用网页版'}</h2>
     ${pack?`<strong>${pack.chip}</strong>`:''}<p>${advice}</p>
     <div class="siteActions">${pack?`<a class="filled" href="${assetURL+pack.file}" download="${pack.file}" rel="noopener" target="_blank">${icon('download')}下载 ${pack.name} · ${pack.size}</a>`:button('pick','选择我的照片','image-plus','filled')}
     ${manual?`<button class="textLink" data-restore>${icon('rotate-ccw')}恢复推荐</button>`:pack?link('#album','也可直接用网页'):shareLink}</div>
    </section>
    <div class="manualBuild"><h2>选择其他版本</h2><div class="buildList">
    ${choose('web','网页版','手机、平板、电脑','smartphone')}
    ${Object.entries(packages).map(([key,p])=>choose(key,p.name,p.chip,key==='offline'?'cloud-off':'monitor')).join('')}
    </div>
    <details><summary>不知道选哪一版？</summary>
    <p>偶尔体验直接用网页。电脑不方便安装程序，可以下载通用离线版，解压后用浏览器打开。</p>
    <p>Windows 在「设置 → 系统 → 系统信息」查看系统类型，只有 x64 电脑选 Windows 版。Mac 在苹果菜单的「关于本机」查看芯片，M 系列选 Apple 芯片，Intel 选 Intel 芯片。Linux 可在系统信息中查看处理器架构。</p>
    <p>系统判断来自浏览器提供的信息，仅在本机使用。若判断不准，请点上方版本切换，下载要由你确认。</p></details></div></div>
    <div class="installCopy">${pack?`<h2>下载之后怎么做</h2>${steps(instructions)}<p class="finePrint">下载由 GitHub 提供。桌面程序为未签名测试版，若系统阻止打开，请保留安全设置，改用网页或通用离线版。${link(releaseURL,'版本记录','external-link')}</p>`:`<h2>先用网页试试看</h2><p>网页默认使用临时图库。刷新或关闭前请导出作品，要用数据线请在电脑上打开本页。</p>`}
    <div class="siteActions">${link('#guide/usb','跟着步骤连接手机','smartphone','outline')}${link('#guide/help','下载或打开遇到问题')}</div></div></div>`
}
async function getRecipes(){
  if(catalog)return catalog
  const reply=await fetch('./prompts.json')
  if(!reply.ok)throw Error('未能读取提示词')
  catalog=await reply.json()
  for(const r of catalog.recipes)searchCards.set(r.num,r)
  return catalog
}
function promptsView(){
  return `<div class="wrap inside promptsView">${title('创意手册　/　48 条','给本地 AI 的创作提示词','想做彩虹、写展签，还是办一场家庭摄影展？选好题目，把提示词复制给自己的助手。')}
    <div class="recipeIntro"><div>${icon('sparkles')}<strong>第一次用 AI？</strong>${link('#guide/ai','看连接步骤')}${button('aiPlan','先试示例排片','palette','textLink')}</div>
    <details><summary>复制时会带上隐私约定</summary><p>${esc(catalog.intro)}</p><p>这里只复制文字，不发送照片。「色卡」只需选片数据，「看图」需另选副本，「时间」需日期，「工具」需本机处理能力。要回传排片，请使用工坊生成的批号和格式。</p></details></div>
    <div class="recipeTools"><label>${icon('search')}<input id="recipeSearch" aria-label="搜索提示词" type="search" placeholder="搜彩虹、四季、展签…" value="${esc(search)}"></label>
    <div class="chips" aria-label="按所需资料筛选">${['','色卡','看图','时间','工具'].map(k=>chip(k||'全部',k,kind)).join('')}</div><output id="recipeCount" aria-live="polite"></output></div>
    <div id="recipeResults" class="recipeGrid"></div></div>`
}
function showResults(){
  const matches=catalog.recipes.filter(r=>r.kind.includes(kind)&&(r.name+r.group+r.content+r.num).toLowerCase().includes(search.trim().toLowerCase()))
  $('#recipeCount',root).textContent=matches.length+' 条'
  const direct={ '01':'rain','02':'line','03':'wall','06':'seasons','08':'aiPlan' }
  $('#recipeResults',root).innerHTML=matches.length?matches.map(r=>`<article id="p${r.num}">
   <div class="recipeType"><span>${r.num}</span>${esc(r.group)}<small>${esc(r.kind)}</small></div>
   <h2>${esc(r.name)}</h2><p>${esc(r.content)}</p>
   <div class="recipeFoot"><button data-prompt="${r.num}" class="outline">${icon('copy')}复制提示词</button>
   ${direct[r.num]?button(direct[r.num],'示例体验','play','textLink'):''}</div></article>`).join(''):
   '<div class="noResult">没有匹配的提示词。<button data-clear>清除筛选</button></div>'
}
async function copy(text,notice){
  try{await navigator.clipboard.writeText(text);say(notice)}
  catch{
    const box=$('#manualCopy',root)
    const field=$('textarea',box)
    field.value=text;box.showModal();field.focus();field.select()
  }
}
async function share(){
  if(navigator.share)try{
    await navigator.share({title:'拾光相册',text:'用 20 张风景照做一道彩虹，也可以试试自己的照片。',url:siteURL})
    return
  }catch(e){if(e.name==='AbortError')return}
  return copy(siteURL,'已复制首页链接，可以发给朋友了')
}
function connectView(tab){
  if(tab==='guide')$('#chapterSelect',root).onchange=e=>{location.hash='#guide/'+e.target.value}
  if(tab==='prompts'){
    showResults()
    $('#recipeSearch',root).oninput=e=>{search=e.target.value;showResults()}
  }
}
function draw(tab,path){
  const body=tab==='features'?featureView():tab==='download'?downloadView():tab==='guide'?guideView(path):tab==='prompts'?promptsView():home()
  root.innerHTML=`${heading(tab)}<main tabindex="-1" id="siteMain">${body}</main>${bottom()}
   <input hidden id="sitePhotos" type="file" accept="image/*,video/*,.heic,.heif,.dng,.nef,.arw,.cr2,.cr3,.raf" multiple>
   <dialog id="manualCopy"><h2>请手动复制</h2><p>浏览器没有允许自动复制，请长按下方文字复制。</p><textarea readonly rows="7" aria-label="待复制内容"></textarea><button class="filled" data-close-copy>完成</button></dialog>`
  connectView(tab)
  $('#sitePhotos',root).onchange=guard(e=>{
    const files=[...e.target.files]
    e.target.value=''
    if(files.length)return enter('resume',files)
  })
}
async function enter(key,files){
  if(loading)return
  if(key==='pick')return $('#sitePhotos',root).click()
  history.pushState(null,'','#album')
  return route(key,files)
}
async function route(key='resume',files){
  const [raw,path]=location.hash.slice(1).split('/')
  const tab=Object.hasOwn(tabs,raw)||['album','usb'].includes(raw)?raw:'home'
  const tick=++serial
  const app=tab==='album'||tab==='usb'
  if(!app&&album?.isBusy()){
    history.replaceState(null,'','#album')
    say('照片正在导入，请完成后再返回首页')
    return
  }
  loading=true
  try{
    if(app){
      if(!album){
        root.setAttribute('aria-busy','true')
        album=await import('./main.js')
      }
      if(tick!==serial)return
      root.hidden=true;$('#opening').hidden=true;$('#shell').hidden=false;$('#tray').hidden=false
      document.body.classList.remove('siteActive')
      document.title='拾光相册'
      section='album'
      window.scrollTo(0,key==='resume'?albumY:0)
      await album.launch(tab==='usb'?'usb':key,files)
      return
    }
    if(section==='album'){
      albumY=window.scrollY
      await album.leave()
      if(tick!==serial)return
    }
    $('#tray').hidden=true;$('#shell').hidden=true
    if($('#manualCopy',root)?.open)$('#manualCopy',root).close()
    document.body.classList.add('siteActive')
    if(tab==='prompts'){
      await getRecipes()
      if(tick!==serial)return
      if(/^p\d{2}$/.test(path)){search='';kind=''}
    }
    section=tab
    document.title=(tab==='home'?'拾光相册 · 把照片变成故事':tabs[tab]+' · 拾光相册')
    draw(tab,path)
    $('#opening').hidden=true;root.hidden=false
    window.scrollTo(0,0)
    $('#siteMain',root).focus({preventScroll:true})
    if(tab==='prompts'&&/^p\d{2}$/.test(path))document.getElementById(path)?.scrollIntoView()
  }catch(e){
    if(tick!==serial)return
    console.error(e)
    $('#opening').hidden=true;$('#shell').hidden=true;root.hidden=false
    root.innerHTML=heading('')+'<div class="wrap inside"><h2>这一页暂时没能打开</h2><p>请检查网络后重试。若刚才已经导入照片，先回到相册，避免刷新。</p><button data-retry>再试一次</button></div>'
  }finally{
    if(tick===serial){loading=false;root.removeAttribute('aria-busy')}
  }
}

export async function mount(){
  device=await identify()
  document.body.prepend(root)
  root.addEventListener('click',guard(async e=>{
    const a=e.target.closest('a[href^="#"]')
    if(a&&a.hash===location.hash)window.scrollTo(0,0)
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if('retry' in d)return route()
    if('closeCopy' in d)return $('#manualCopy',root).close()
    if('share' in d)return share()
    if('copySite' in d)return copy(siteURL,'已复制首页链接，可以发给朋友了')
    if(d.launch==='feedback')return copy(`拾光相册 · 网页试用\n我用的是${device.label}，浏览器是____。\n我点了____，希望看到____，实际看到____。\n（请去掉姓名、路径、定位和私人照片。）`,'反馈模板已复制，可以粘贴填写后发给朋友')
    if(d.launch)return enter(d.launch)
    if(d.build||'restore' in d){
      selection=d.build||device.recommended
      draw('download')
      $('[data-build="'+selection+'"]',root).focus({preventScroll:true})
      $('#chosen',root).scrollIntoView({block:'nearest'})
    }
    if('format' in d||'clear' in d){
      const value=d.format||''
      $$('[data-format]',root).forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.format===value)))
      if(section==='features'){
        featureTab=Number(value)
        $$('.suite',root).forEach((el,i)=>el.hidden=featureTab!==-1&&featureTab!==i)
      }else{
        kind=value
        if('clear' in d){search='';$('#recipeSearch',root).value='';$('#recipeSearch',root).focus()}
        showResults()
      }
    }
    if(d.prompt){
      const item=searchCards.get(d.prompt)
      return copy(catalog.intro+'\n\n'+item.content,'已复制「'+item.name+'」和隐私约定')
    }
  }))
  window.addEventListener('hashchange',guard(()=>route()))
  // Ignore accidental drops outside the album so a file cannot replace the current tab.
  for(const event of ['dragover','drop'])window.addEventListener(event,e=>e.preventDefault())
  await route()
}
