import {usb,privacy,intelligence,askAI} from './connect.js'
import {offline as isOffline,persistent,usePersistent,clearBrowser,store as S,local,api,markOf,ingest,repository} from './store.js'
import {$,$$,icon,esc,btn,photo,date,human,size,duration,mark,modal,dialog,viewer,say,guard,hydrate,saveBlob,download,csv,manifest,originals,offline,safeCopies} from './ui.js'
import {works} from './works.js'
import {studio} from './studio.js'

const rail=$('#rail'),bar=$('#bar'),main=$('#main'),tray=$('#tray'),progress=$('#progress')
const web=!local&&!isOffline
const nav={
 all:['images','全部照片'],daily:['sparkles','每日精选'],star:['heart','我的收藏'],video:['video','视频'],
 places:['map','人生地图'],people:['users','人物'],works:['landmark','记忆展馆'],raw:['archive','RAW 原件'],hidden:['eye-off','已收起'],private:['lock','私密相册']
}
let page='all',filters={},order='desc',selected=new Set(),selecting=false,dense=false,shown=[],limit=100,hero=0,topic='',similar=null,scores=null,workCleanup,viewerList=[],at=0,busy=false,cancel=false,jobTimer,serial=0
const byId=id=>S.items.find(m=>m.id===id)
const visible=()=>S.items.filter(m=>!m.hidden&&!m.private&&m.kind!=='raw')
function clear(){
 selected.clear();selecting=false;similar=scores=null;filters={};topic='';limit=100;hero=0
}
function drawBar(){
 bar.innerHTML=`${btn('menu','menu','','icon mobile','导航')}${web?'<a href="#home" class="mobile webBack">首页</a>':'<strong class="mobile">拾光</strong>'}
 <label class="search">${icon('search')}<input id="q" type="search" placeholder="搜索照片、地点、备注或文字" value="${esc(filters.q)}" aria-label="搜索图库"><kbd>/</kbd></label>
 ${btn('switch',S.demo?'images':local?'hard-drive':'monitor',S.demo?'示例图库':local?'本地图库':persistent?'浏览器图库':'临时图库','mode ghost')}
 ${btn('import','plus','导入照片','primary')}`
 $('.mode',bar).insertAdjacentHTML('beforeend',icon('chevron-down'))
 let timer
 $('#q').oninput=e=>{
   clearTimeout(timer)
   const q=e.target.value
   timer=setTimeout(()=>{
     if(!e.target.isConnected)return
     if(['works','places','people'].includes(page)){page='all';filters={}}
     filters.q=q.trim();similar=scores=null;topic='';limit=100;render()
   },150)
 }
}
function drawRail(){
 const items=visible()
 const counts={all:items.length,star:items.filter(m=>m.star).length,video:items.filter(m=>m.kind==='video').length}
 const link=k=>`<button data-nav="${k}" class="${page===k&&!topic?'active':''}">${icon(nav[k][0])}${nav[k][1]}${k in counts?`<small>${counts[k].toLocaleString()}</small>`:''}</button>`
 rail.innerHTML=`<a class="brand" ${web?'href="#home" title="返回首页"':'href="#" data-nav="all"'}><img src="./mark.svg" alt=""><div><strong>拾光相册</strong><span>SHIGUANG</span></div></a>
 <div class="nav">${['all','daily','star','video'].map(link).join('')}</div>
 <div class="railTitle">探索</div><div class="nav">${['places','people','works'].map(link).join('')}</div>
 <div class="nav">${btn('studio','palette','创作工坊','ghost')}</div>
 <div class="railTitle between">我的专题 ${btn('saveTopic','plus','','icon','保存当前筛选为专题')}</div>
 <div class="nav">${(S.prefs.topics||[]).map((t,i)=>`<button data-topic="${i}" class="${topic===t.name?'active':''}">${icon('folder')}<span class="clip">${esc(t.name)}</span></button>`).join('')}
 ${btn('topics','folder-plus','管理专题','ghost')}</div>
 <div class="bottom">
 ${web?`<div class="webLinks"><a href="#home">${icon('arrow-left')}首页</a><a href="#guide">${icon('book-open')}使用指南</a></div>`:''}
 <button class="usb" data-do="usb">${icon('smartphone')}<span>连接手机<small>USB 数据线导入</small></span>${icon('chevron-right')}</button>
 <div class="nav" style="margin-top:10px">${btn('settings','settings-2','图库管理','ghost')}</div></div>`
}
async function navigate(next,rule={}){
 document.body.classList.remove('showrail')
 dialog.close();viewer.close()
 if(S.private!==(next==='private'))await S.load(S.demo,next==='private')
 clear();page=next;filters={...rule};drawBar();render();window.scrollTo(0,0)
}
async function switchLibrary(demo){
 await S.load(demo)
 if(!demo)await S.save({},{started:true})
 await navigate('all')
}
function scoreDay(m){
 return (m.pin?1e12:0)+(m.star?1e10:0)+(m.width||0)*(m.height||0)+(m.kind==='image'?100:0)
}
function people(m){
 return [m.people||'',...(m.faces||[]).map((f,i)=>S.prefs.names?.[m.facesEdit?.[i]??f.group]||'')].join(' ')
}
function filtered(){
 let list=S.items.filter(m=>page==='private'?m.private:page==='hidden'?m.hidden&&!m.private:!m.hidden&&!m.private&&(page==='raw'?m.kind==='raw':m.kind!=='raw'))
 const f=filters
 const includes=(m,s)=>[m.name,m.taken,m.note,m.source,m.place,m.model,people(m),m.ocr].join(' ').toLowerCase().includes(s.toLowerCase())
 const keys=f.ids?new Set(f.ids):null
 list=list.filter(m=>(!keys||keys.has(m.id))&&(page!=='star'||m.star)&&(page!=='video'||m.kind==='video')&&
   (!f.q||includes(m,f.q))&&(!f.exclude||scores||!includes(m,f.exclude))&&(!f.kind||m.kind===f.kind)&&
   (!f.camera||(m.model||/dcim|camera/i.test(m.source)))&&(!f.star||m.star)&&(!f.from||date(m)>=f.from)&&(!f.to||date(m)<=f.to))
 list.sort((a,b)=>(+!!b.pin- +!!a.pin)||(order==='asc'?1:-1)*a.taken.localeCompare(b.taken))
 if(page==='daily'){
   const days=new Map()
   for(const m of list){let d=date(m);if(!days.has(d)||scoreDay(m)>scoreDay(days.get(d)))days.set(d,m)}
   list=[...days.values()]
 }
 if(scores)return list.filter(x=>Object.hasOwn(scores,x.id)).sort((a,b)=>scores[b.id]-scores[a.id])
 if(similar){
   const dist=m=>m.hash&&similar.hash?[...m.hash].reduce((s,c,i)=>s+(c!==similar.hash[i]),0):
     [1,3,5].reduce((s,i)=>s+Math.abs(parseInt((m.color||'#aaaaaa').slice(i,i+2),16)-parseInt((similar.color||'#aaaaaa').slice(i,i+2),16)),0)
   list=list.filter(m=>m!==similar&&!m.noPreview).sort((a,b)=>dist(a)-dist(b))
 }
 return list
}
function tile(m){
 return `<article tabindex="0" role="button" class="tile ${selected.has(m.id)?'chosen':''}" data-open="${m.id}" aria-label="${esc(m.name)}">
 ${photo(m)}<button class="choose" data-choose="${m.id}" aria-label="选择">${icon(selected.has(m.id)?'check':'circle')}</button>
 <button class="fav ${m.star?'yes':''}" data-fav="${m.id}" aria-label="${m.star?'取消收藏':'收藏'}">${icon('heart')}</button>
 ${m.pin?`<span class="badge pinned">${icon('pin')}</span>`:''}
 ${m.kind==='video'||m.noPreview?`<span class="badge">${m.kind==='video'?icon('play')+duration(m.duration):m.kind==='raw'?'RAW':'仅原件'}</span>`:''}</article>`
}
function group(items){
 const groups=new Map()
 for(const m of items.slice(0,limit)){
   const key=scores||similar?'按相似度排序':m.pin?'置顶':date(m)
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(m)
 }
 return [...groups].map(([d,ms])=>`<section>
  <div class="dayhead row"><h2>${/^\d/.test(d)?human(d):d}</h2><small>${/^\d/.test(d)?'星期'+'日一二三四五六'[new Date(d+'T12:00').getDay()]+'　·　':''}${ms.length} 项</small>
  <div class="grow"></div>${btn('chooseDay','circle-check','选择','ghost')}</div>
  <div class="grid ${dense?'dense':''}">${ms.map(tile).join('')}</div></section>`).join('')+
 (items.length>limit?btn('more','chevron-down','继续浏览 · 还有 '+(items.length-limit)+' 项','more'):'')
}
let stories=[]
function banner(){
 const pics=shown.filter(m=>m.kind==='image'&&!m.noPreview)
 if(pics.length<3)return ''
 const days=[...new Set(pics.map(date))]
 const today=new Date(),md=String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0')
 const special=days.find(d=>d.endsWith(md))
 if(special)days.unshift(...days.splice(days.indexOf(special),1))
 const titles=['山野之间','听海的日子','春日漫步','星空下的雪山']
 stories=days.slice(0,4).map((d,i)=>{
   const ms=pics.filter(m=>date(m)===d)
   return {d,ms,cover:ms.find(m=>m.demo===[14,9,18,19][i])||ms.find(m=>m.star)||ms[0],
     title:S.demo?titles[i]:ms.find(m=>m.place)?.place||(d===special?'那年的今天':'这一天的光影')}
 })
 hero%=stories.length
 const s=stories[hero]
 return `<section class="banner" data-do="play" aria-label="播放回忆">
 ${photo(s.cover,true)}<div><div class="row kicker">${icon('sparkles')}时光回忆</div><h2>${esc(s.title.slice(0,20))}</h2>
 <p>${human(s.d)}　·　${s.ms.length} 张照片</p>${btn('play','play','播放回忆')}</div>
 <div class="dots">${stories.length>1?stories.map((_,i)=>btn('hero'+i,'','',i===hero?'on':'','第 '+(i+1)+' 组回忆')).join(''):''}</div></section>`
}
function render(){
 serial++
 workCleanup?.();workCleanup=null
 drawRail()
 shown=filtered()
 const special=['works','places','people'].includes(page)
 const active=!!(topic||similar||scores||Object.values(filters).some(Boolean))
 const title=topic|| (similar?'相似照片':scores?'画面搜索':filters.q?'搜索结果':nav[page][1])
 main.innerHTML=`<div class="between tools"><div class="row"><h1>${esc(title)}</h1>${!special?`<small>${shown.length.toLocaleString()} 项</small>`:''}</div>
 <div class="actions">${special?'':`${active?btn('reset','x','重置','tiny'):''}
 ${btn('filter','sliders-horizontal','筛选',active?'on':'')}${btn('select','circle-check',selecting?'完成':'选择')}
 <div class="group desktop">${btn('normal','grid-2x2','','icon '+(!dense?'on':''),'大图')+btn('dense','grid-3x3','','icon '+(dense?'on':''),'小图')}</div>`}</div></div>`
 if(special){
   const root=document.createElement('div');main.append(root)
   workCleanup=works(root,page,visible(),{open:openViewer,filter:ids=>navigate('all',{ids}),job:startJob,go:navigate,tools:$('.tools',main)})
 }else{
   let body=''
   if(page==='all'&&!active&&!selecting)body+=banner()
   if(page==='daily'&&shown.length)body+=`<div class="line">${btn('year','calendar-days','导出年度画册')}</div>`
   if(page==='private')body+='<p class="muted small">此处仅做分区，原件与数据库未加密。离开后需重新打开此分类。</p>'
   if(scores||similar)body+=`<p class="muted small">${scores?'按本地向量的相似度排列已索引照片，靠后的结果可能无关。':'按缩略图结构或色调排序，仅供选片参考。'}</p>`
   if(active&&!similar&&!scores&&!['private','hidden','raw'].includes(page))body+=btn('saveTopic','folder-plus','存为专题','tiny')
   if(shown.length)body+=group(shown)
   else body+=`<div class="empty">${icon('images')}<h2>${active?'没有符合条件的照片':page==='all'?'从第一张照片开始':'这里还没有内容'}</h2><p>${active?'试试放宽日期范围或更换关键词。':page==='star'?'点照片上的心形，就能在这里找到它。':'选择本机文件，或连接手机导入。'}</p>${active?btn('reset','rotate-ccw','重置筛选'):btn('import','plus','导入照片','primary')}</div>`
   main.insertAdjacentHTML('beforeend',body)
 }
 hydrate(main);drawTray()
}
function drawTray(){
 tray.innerHTML=selecting?`<span>已选 ${selected.size} 项</span>${btn('all','check-check','全选')+btn('batchStar','heart','收藏')+btn('batch','ellipsis','整理')+btn('export','download','导出')+btn('done','x','','icon','取消选择')}`:''
 main.classList.toggle('selecting',selecting)
 if(selecting&&!['hidden','private','raw'].includes(page))$('[data-do=export]',tray).insertAdjacentHTML('beforebegin',btn('studio','palette','创作'))
 for(const el of $$('.tile[data-open]',main)){
   const yes=selected.has(el.dataset.open)
   el.classList.toggle('chosen',yes);$('.choose',el).innerHTML=icon(yes?'check':'circle')
 }
}
function toggle(id){
 selecting=true
 if(selected.has(id))selected.delete(id);else selected.add(id)
 drawTray()
}
function picked(){return [...selected].map(byId).filter(Boolean)}
async function batch(v){
 const items=picked()
 if(!items.length)throw Error('请先选照片')
 await S.save(Object.fromEntries(items.map(m=>[m.id,{...m,...v}])))
 if('private' in v)await S.load(S.demo,S.private)
 dialog.close();selected.clear();selecting=false;render();say('已更新 '+items.length+' 项')
}
async function openViewer(m,list=shown){
 viewerList=list;at=list.indexOf(m);if(at<0){viewerList=[m];at=0}
 await showViewer()
}
async function showViewer(){
 const m=viewerList[at]
 if(!m)return viewer.close()
 viewer.innerHTML=`<div class="lightbox"><div class="stage">
 ${viewerList.length>1?btn('prev','chevron-left','','prev','上一张')+btn('next','chevron-right','','next','下一张'):''}
 ${m.kind==='video'?'<video controls playsinline></video>':`<img alt="${esc(m.name)}">`}</div>
 <div class="details">${btn('close','x','','viewerclose','关闭')}<h3>${esc(m.name)}</h3><small>${at+1} / ${viewerList.length}　·　${m.taken.replace('T',' ')}</small>
 <small>${esc(m.timeSource)}　${esc(m.model)}　${m.width?m.width+' × '+m.height:''} ${m.size?size(m.size):''}</small>
 ${m.lat!=null?`<small>${Number(m.lat).toFixed(4)}, ${Number(m.lon).toFixed(4)}</small>`:''}
 ${m.noPreview?'<p class="error small">当前格式无法预览，可下载原件。</p>':''}
 <div class="actions">${btn('star','heart',m.star?'已收藏':'收藏',m.star?'liked on':'')+btn('pin','pin',m.pin?'取消置顶':'置顶',m.pin?'on':'')+btn('find','images','找相似')+btn('original','download','原件')}</div>
 <label>备注<textarea id="note" rows="3" maxlength="5000" placeholder="写下这张照片的故事">${esc(m.note)}</textarea></label>
 <label>地点<input id="place" maxlength="300" value="${esc(m.place)}" placeholder="添加地点"></label>
 <label>人物<input id="persons" maxlength="500" value="${esc(m.people)}" placeholder="多人用逗号分隔"></label>
 ${m.ocr?`<details><summary class="small">识别文字</summary><p>${esc(m.ocr)}</p></details>`:''}
 <div class="actions">${btn('save','check','保存修改','primary')+btn('hide','eye-off',m.hidden?'恢复':'收起')+btn('private','lock',m.private?'移出私密':'转私密')}</div>
 <div id="viewerMsg" class="muted small" role="status"></div></div></div>`
 if(!viewer.open)viewer.showModal()
 const el=$('img,video',viewer)
 el.onerror=()=>say('浏览器无法解码，可下载原件后用系统应用查看。')
 el.src=await S.url(m,m.kind==='video'?'video':'large')
 if(el.tagName==='IMG')el.onclick=()=>el.classList.toggle('full')
}
viewer.onclose=()=>{viewer.replaceChildren();if(!['works','people','places'].includes(page))render();else drawRail()}
function currentEdits(){return {note:$('#note').value,place:$('#place').value,people:$('#persons').value}}
async function viewerAction(act){
 if(viewer.querySelector("button:disabled"))return
 const m=viewerList[at]
 if(act==='close')return viewer.close()
 if(act==='original')return originals([m])
 if(act==='next'||act==='prev'){
   at=(at+(act==='next'?1:-1)+viewerList.length)%viewerList.length
   return showViewer()
 }
 if(act==='find'){
   const result=local&&m.indexed&&!m.private&&!m.hidden?await api('rank',{other:m.id}):{}
   viewer.close();dialog.close()
   if(['works','places','people'].includes(page))page='all'
   clear();similar=m;if(Object.keys(result).length){delete result[m.id];scores=result}
   drawBar();render();window.scrollTo(0,0);return
 }
 if(act==='private'&&!m.private&&!confirm('移入私密分区后，普通视图将不再显示。此操作不会加密文件，继续吗？'))return
 const field=act==='hide'?'hidden':act
 const changes=act==='save'?currentEdits():{[field]:!m[field]}
 const controls=$$('button',viewer)
 controls.forEach(b=>b.disabled=true)
 try{await mark(m,changes)}finally{controls.forEach(b=>b.disabled=false)}
 if(['private','hide'].includes(act)){
   selected.delete(m.id);viewer.close();dialog.close();await S.load(S.demo,S.private);render();return
 }
 if(act==='save'){say('修改已保存');return}
 const b=$('[data-do="'+act+'"]',viewer)
 b.classList.toggle('on',m[field]);b.innerHTML=icon(act)+(act==='star'?(m.star?'已收藏':'收藏'):(m.pin?'取消置顶':'置顶'))
}


function option(act,ic,title,note){
 return `<button data-do="${act}" class="option">${icon(ic)}<span>${esc(title)}<small>${esc(note)}</small></span>${icon('chevron-right')}</button>`
}
function imports(){
 modal('导入照片与视频',`<p class="muted">${privacy()}</p>
 ${option('usb','smartphone','连接手机',local?'使用系统可见目录，先试读再导入':'按系统查看数据线连接与离线使用指南')}
 ${option('files','image-plus','选择文件','可同时选取多张照片或视频')}
 ${option('folder','folder-open','选择文件夹','包含子目录，按文件内容去重')}
 <small>${S.demo?'导入后将切换到你的图库，示例照片单独保留。':''}仅导入你有权处理的文件，请先检查所选范围。</small>`)
}
function settings(){
 modal('图库管理',`<p class="muted wrap">${S.demo?'当前是独立的示例图库。':local?'资料库位于 '+esc(S.info.folder)+'，磁盘可用 '+size(S.info.free)+'。':privacy()}</p>
 ${option('switch','library','切换图库','本机照片与示例分开保存')}
 ${!local&&!S.demo?btn('forget','trash-2',persistent?'清空已保存图库':'清空本次临时图库','tiny'):''}
 ${option('ai','sparkles','本地智能索引','中文搜图、文字识别和人物分组')}
 <div class="line">${btn('hiddenView','eye-off','已收起')+btn('privateView','lock','私密相册')+btn('rawView','archive','RAW 原件')}</div>
 <div class="divider"></div>
 ${option('backup','save','导出整理记录','普通照片的标记、备注、专题与展馆设置，不含原件')}
 ${option('restore','upload','恢复整理记录','按内容指纹匹配已导入的文件')}
 ${local&&!S.demo?btn('verify','shield-check','核对原件完整性'):''}
 <p class="small muted">收起和私密只控制分类显示，不加密文件。备份整库请先关闭程序，再复制完整资料库目录。</p>
 <div class="line">${web?'<a class="small" href="#guide">使用指南</a><a class="small" href="#download">下载中心</a>':`<a class="small" href="${repository}" target="_blank" rel="noopener">GitHub 与使用手册</a>`}<a class="small" href="${isOffline?'./credits.txt':'./demo/credits.txt'}" target="_blank">示例图来源</a>${local?btn('exit','power','退出程序','tiny'):''}</div>`)
}
async function startJob(task,roots=[],consent=false){
 if(!local||S.demo&&!['usb','probe'].includes(task))return intelligence()
 if(['people','scene','ocr'].includes(task)&&!consent)return S.info.ai?askAI(task):intelligence()
 const limit=Number($('#usbLimit')?.value||0)
 if(task==='usb'&&!limit&&roots.length&&!confirm('将复制所选目录中的全部可读照片和视频到电脑。请确认有足够空间，并核实所选目录。继续吗？'))return
 await api('job',{task,roots,limit,consent,download:!!(consent&&!S.info.models.includes(task))})
 dialog.close();await poll()
}
const jobs={probe:'手机试读',usb:'手机导入',ocr:'文字识别',scene:'画面索引',people:'人物分组',verify:'核对原件'}
async function poll(initial=false){
 clearTimeout(jobTimer)
 const j=await api('job')
 if(j.running){
   progress.innerHTML=`<span>${jobs[j.task]} · ${j.added}${j.total?' / '+j.total:''}　${esc(j.current)}</span>${btn('stop','pause','停止')}`
   jobTimer=setTimeout(guard(poll),850)
 }else if(!initial){
   progress.replaceChildren()
   if(j.task==='probe'){
     const ok=j.added===1&&j.cleaned&&!j.error
     return modal(ok?'试读通过':'未完成试读',`<p>${ok?'已从所选目录读取 1 项，临时副本校验通过并已清理。没有写入正式图库。':esc(j.error||'设备可能已锁定或目录为空，请重新扫描后试读。')}</p>
     <p class="muted">${ok?(j.preview?'预览解码成功。':'本机无法预览该格式，仍可复制原件。'):'请检查数据线、手机授权和本地空间。'} 本次未启用 AI。</p>
     ${btn('usb','smartphone','返回连接手机','primary')}${btn('dismiss','check','关闭')}`)
   }
   if(j.task==='usb'&&j.added+j.duplicate)await switchLibrary(false)
   else{await S.load(S.demo,S.private);render()}
   modal(jobs[j.task]+(j.stopped?'已停止':j.error?'中断':'完成'),`<p>成功 ${j.added} 项，重复 ${j.duplicate} 项，失败 ${j.failed} 项。</p>
    <p class="error wrap">${esc(j.error||j.lastError||'')}</p>${btn('dismiss','check','知道了','primary')}`)
 }
}
async function importFiles(list){
 if(busy||!list.length)return
 if(!local&&!persistent&&list.length>300&&!confirm('大批量导入可能超出浏览器可用内存。建议分批处理或使用桌面版。仍要继续吗？'))return
 busy=true;cancel=false;dialog.close()
 const imported=new Set()
 let counts={added:0,duplicate:0,skipped:0,failed:0},i=0,last=''
 try{
   for(const f of list){
     if(cancel)break
     progress.innerHTML=`<span>正在导入 ${++i} / ${list.length} · ${esc(f.name)}</span>${btn('cancel','pause','停止')}`
     try{counts[await ingest(f,imported)]++}catch(e){counts.failed++;last=f.name+' · '+e.message;if(e.name==='QuotaExceededError')break}
   }
   if(counts.added+counts.duplicate)await switchLibrary(false)
   const fresh=web&&!S.demo?visible().filter(m=>imported.has(m.id)&&m.kind==='image'&&!m.noPreview):[]
   modal(cancel?'已停止导入':'导入结果',`<p>新增 ${counts.added} 项，重复 ${counts.duplicate} 项，跳过 ${counts.skipped} 项，失败 ${counts.failed} 项。</p>
   <p class="error wrap">${esc(last)}</p><p class="small muted">${counts.skipped?'会跳过隐藏目录、空文件和不支持的格式。':''}${privacy()}</p><div class="line">${btn('dismiss','check','查看图库','primary')}${fresh.length&&fresh.length<=2048?btn('fresh','palette','用这 '+fresh.length+' 张做彩虹'):''}${web&&counts.failed+counts.skipped?'<a class="small" href="#guide/help">导入遇到问题？</a>':''}</div>`)
   const make=$('[data-do=fresh]',dialog)
   if(make)make.onclick=guard(()=>studio(fresh,openViewer,()=>act('chooseStudio')))
 }finally{busy=false;progress.replaceChildren()}
}
function filterDialog(){
 const f=filters
 modal('筛选与排序',`<div class="row"><label class="grow">开始日期<input type="date" id="from" value="${esc(f.from)}"></label><label class="grow">结束日期<input type="date" id="to" value="${esc(f.to)}"></label></div>
 <div class="row"><label class="grow">类型<select id="kind"><option value="">全部</option><option value="image">照片</option><option value="video">视频</option></select></label>
 <label class="grow">时间<select id="order"><option value="desc">从新到旧</option><option value="asc">从旧到新</option></select></label></div>
 <div class="line"><label><input type="checkbox" id="camera" ${f.camera?'checked':''}> 相机拍摄</label><label><input type="checkbox" id="star" ${f.star?'checked':''}> 收藏</label></div>
 ${local&&S.info.ai&&!S.demo&&page!=='private'?`<label>画面描述<input id="scene" placeholder="例如，傍晚的海边" value="${esc(f.scene)}"></label><button data-do="ai" class="ghost tiny">管理智能索引 ↗</button>`:''}
 <label>排除词<input id="exclude" value="${esc(f.exclude)}"></label>
 <div class="between">${btn('reset','rotate-ccw','重置')+btn('apply','check','应用筛选','primary')}</div>`)
 $('#order').value=order;$('#kind').value=f.kind||''
}
async function apply(f){
 if(f.from&&f.to&&f.from>f.to)throw Error('请检查开始和结束日期')
 let rank=null
 if(f.scene){
   rank=await api('rank',{query:f.scene,exclude:f.exclude})
   if(!Object.keys(rank).length)throw Error('暂无已索引的照片，请先建立画面索引。')
 }
 filters=f;scores=rank;similar=null;limit=100;dialog.close();drawBar();render()
}
function topicDialog(){
 modal('管理专题',`<div class="list">${(S.prefs.topics||[]).map((t,i)=>`<div class="row"><button data-topic="${i}" class="grow">${esc(t.name)}</button>${btn('del'+i,'trash-2','','icon','删除专题')}</div>`).join('')}</div>
 <p class="muted small">按日期、关键词或收藏等条件创建动态专题。选择多张后可在「整理」中保存固定选片。</p>${btn('saveTopic','plus','新建专题','primary')}`)
}
function backup(){
 const records=Object.fromEntries(visible().map(m=>[m.id,markOf(m)]))
 download(JSON.stringify({version:1,records,prefs:S.prefs},null,2),'拾光整理记录.json','application/json')
}
function restore(){
 const input=document.createElement('input')
 input.type='file';input.accept='.json'
 input.onchange=guard(async()=>{
   const obj=JSON.parse(await input.files[0].text())
   if(obj.version!==1||!obj.records||typeof obj.prefs!=='object')throw Error('整理记录格式不正确')
   const changes={}
   for(const m of visible())if(obj.records[m.id])changes[m.id]={...m,...markOf(obj.records[m.id]),hidden:false,private:false}
   if(!Object.keys(changes).length)throw Error('没有匹配的照片，请先导入对应原件。')
   if(!confirm('将覆盖 '+Object.keys(changes).length+' 项整理记录和展馆设置。请仅使用自己导出的文件。确定继续？'))return
   await S.save(changes,obj.prefs);dialog.close();render();say('已恢复')
 })
 input.click()
}


async function act(a,b){
 if(a.startsWith('ask-'))return askAI(a.slice(4))
 if(a.startsWith('run-'))return startJob(a.slice(4),[],true)
 if(a.startsWith('hero')){hero=Number(a.slice(4));render();return}
 if(a.startsWith('del')&&confirm('删除这个专题？照片会保留。')){
   await S.save({},{topics:S.prefs.topics.filter((_,i)=>i!==Number(a.slice(3)))})
   topicDialog();drawRail();return
 }
 switch(a){
 case 'menu':return document.body.classList.add('showrail')
 case 'dismiss':return dialog.close()
 case 'usb':return usb()
 case 'import':return imports()
 case 'files':case 'folder':return $('#'+a).click()
 case 'copy':case 'probe':return startJob(a==='probe'?'probe':'usb',$$('#devices input:checked').map(el=>el.value))
 case 'cancel':cancel=true;return
 case 'stop':return api('stop',{})
 case 'settings':return settings()
 case 'studio':{
   document.body.classList.remove('showrail')
   const choose=async()=>{await navigate('all');selecting=true;drawTray()}
   if(selected.size||S.demo)return studio(selected.size?picked():visible(),openViewer,choose)
   modal('创作工坊',`<p>选取普通图库中的照片，制作七彩虹图、一线光和像素墙，或试试本地 AI 排片。</p>
   ${option('chooseStudio','images','从图库选片','选好后点击底部「创作」。本地 AI 排片每批最多 24 张。')}
   ${option('tryStudio','palette','先用示例体验','切换到示例图库，使用 20 张公开照片。')}`)
   return
 }
 case 'chooseStudio':await navigate('all');selecting=true;return drawTray()
 case 'tryStudio':await switchLibrary(true);return act('studio')
 case 'backup':return backup()
 case 'restore':return restore()
 case 'ai':return intelligence()
 case 'verify':return startJob(a)
 case 'clearAI':
   if(!confirm('将移除本图库的 OCR 文字、向量、自动分组、组名和校对记录。保留原件、模型文件、手填人物和备注。此操作无法撤销，继续吗？'))return
   await api('clear-ai',{confirm:'clear'});await S.load(false,S.private);dialog.close();await navigate('all');say('本图库 AI 索引已清除');return
 case 'forget':
   if(busy)return say('请等待导入结束')
   if(!confirm(persistent?'将移除当前浏览器已保存的拾光照片副本、缩略图与整理记录。请先备份。确认清空？':'将移除本次临时导入和未导出的整理记录。确认清空？'))return
   await clearBrowser();usePersistent(false);return switchLibrary(true)
 case 'privateView':case 'rawView':case 'hiddenView':return navigate(a.slice(0,-4))
 case 'switch':
   return modal('切换图库',option('mine','hard-drive',local?'本机图库':'临时图库',local?'在这台电脑的独立资料库内保存':'默认模式，刷新或关闭页面后清空')+
     (!local&&!isOffline?option('persist','save','浏览器保存','可打开早期版本存在本浏览器的图库。仅在可信电脑上使用。'):'')+
     option('demo','images','示例图库','20 张示例照片，时间和地点为虚构')+
     (!local?option('usb','smartphone','连接手机与下载','适配 Windows、macOS、Linux 和移动设备'):''))
 case 'demo':case 'mine':case 'persist':{
   if(busy)return say('请等待导入结束')
   if(a==='persist'&&!confirm('浏览器保存模式会把新导入的文件和备注持久写入本站 IndexedDB，同一域名的其他网页也可能读取。已在临时图库的照片不会迁移。确认打开？'))return
   const previous=persistent
   try{usePersistent(a==='persist');await switchLibrary(a==='demo')}catch(e){usePersistent(previous);throw e}
   return
 }
 case 'exit':
   if(busy)return say('请先等待导入结束')
   await api('exit',{});dialog.close();document.body.innerHTML='<div class="empty">拾光已退出，可以关闭此窗口。</div>';return
 case 'play':{
   const {showFilm}=await import('./works.js')
   return showFilm(stories[hero].ms,stories[hero].title,true)
 }
 case 'dense':case 'normal':dense=a==='dense';return render()
 case 'filter':return filterDialog()
 case 'reset':return navigate(page)
 case 'apply':
   order=$('#order').value
   return apply({q:$('#q').value.trim(),from:$('#from').value,to:$('#to').value,kind:$('#kind').value,star:$('#star').checked,camera:$('#camera').checked,scene:$('#scene')?.value.trim(),exclude:$('#exclude').value.trim()})
 case 'saveTopic':
   return modal('保存专题',`<label>专题名<input id="topicName" maxlength="30" placeholder="例如，去年夏天"></label><p class="muted">${selected.size?'保存选中的 '+selected.size+' 项。':'保存当前筛选条件，之后新导入的照片也会参与筛选。'}</p>${btn('confirmTopic','check','保存','primary')}`)
 case 'confirmTopic':{
   const name=$('#topicName').value.trim(),topics=S.prefs.topics||[]
   if(!name||topics.some(t=>t.name===name))return say('请输入未使用的专题名')
   const rule=selected.size?{ids:[...selected]}:{...filters,...(page==='star'?{star:true}:page==='video'?{kind:'video'}:{})}
   await S.save({},{topics:[...topics,{name,rule}]})
   dialog.close();drawRail();say('已存入专题');return
 }
 case 'topics':return topicDialog()
 case 'more':limit+=150;return render()
 case 'select':case 'done':selecting=a==='select'&&!selecting;selected.clear();return render()
 case 'chooseDay':{
   const ids=$$('.tile',b.closest('section')).map(el=>el.dataset.open)
   const remove=ids.every(id=>selected.has(id))
   ids.forEach(id=>remove?selected.delete(id):selected.add(id));selecting=true;return drawTray()
 }
 case 'all':selected=new Set(shown.map(m=>m.id));return drawTray()
 case 'batchStar':return batch({star:true})
 case 'batch':
   if(!selected.size)return say('请先选照片')
   return modal('整理 '+selected.size+' 项',`<div class="line">${btn('saveTopic','folder-plus','存为专题')+btn('unstar','heart','取消收藏')+btn('batchPin','pin','置顶')+btn('unpin','pin-off','取消置顶')+btn('batchHide','eye-off',page==='hidden'?'恢复':'收起')+btn('batchPrivate','lock',S.private?'移出私密':'转入私密')+btn('compare','blend','两张对照')+btn('film','film','放映选片')}</div><p class="small muted">私密分区不加密原件。以上操作只更新本机标记。</p>`)
 case 'compare':case 'film':{
   const {compare,showFilm}=await import('./works.js')
   if(a==='compare'&&selected.size!==2)return say('请恰好选择两张照片')
   return a==='compare'?compare(picked()):showFilm(picked(),'我的选片')
 }
 case 'unstar':return batch({star:false})
 case 'batchPin':case 'unpin':return batch({pin:a==='batchPin'})
 case 'batchHide':return batch({hidden:page!=='hidden'})
 case 'batchPrivate':return batch({private:!S.private})
 case 'export':
   if(!selected.size)return say('请先选照片')
   return modal('导出 '+selected.size+' 项',option('safe','shield-check','导出分享副本','仅静态照片，移除 EXIF、定位、原文件名和备注。请检查画面中的敏感信息。')+option('zip','download','下载原件','可能含定位信息。多项按顺序打包，附选片清单。')+option('csv','file-text','导出 CSV','文件名、时间、人物、备注和内容指纹')+option('book','book-open','离线网页画册','包含预览、日期和备注，分享前请检查内容'))
 case 'safe':return safeCopies(picked())
 case 'zip':return originals(picked())
 case 'book':return offline(picked(),'拾光选片')
 case 'csv':return download(manifest(picked()),'拾光选片.csv','text/csv')
 case 'year':return modal('年度画册',`<label>年份<select id="year">${[...new Set(shown.map(m=>m.taken.slice(0,4)))].map(y=>`<option>${y}</option>`).join('')}</select></label><p class="muted">将当前结果按天导出为含缩略图和备注的离线网页。</p>${btn('exportYear','download','下载画册','primary')}`)
 case 'exportYear':return offline(shown.filter(m=>m.taken.startsWith($('#year').value)),$('#year').value+' · 每日精选')
 }
}
document.addEventListener('click',guard(async e=>{
 const el=e.target.closest('[data-do],[data-nav],[data-topic],[data-choose],[data-fav],[data-open]')
 if(!el)return
 e.preventDefault()
 const d=el.dataset
 if(d.nav)return navigate(d.nav)
 if(d.topic!=null){
   const t=S.prefs.topics[+d.topic]
   await navigate('all');topic=t.name;return apply(t.rule)
 }
 if(d.choose)return toggle(d.choose)
 if(d.fav){
   const m=byId(d.fav)
   await mark(m,{star:!m.star});return render()
 }
 if(d.open)return selecting?toggle(d.open):openViewer(byId(d.open))
 if(viewer.contains(el))return viewerAction(d.do)
 return act(d.do,el)
}))
for(const id of ['files','folder'])$('#'+id).onchange=guard(async e=>{
 const list=[...e.target.files];e.target.value='';await importFiles(list)
})
$('#shade').onclick=()=>document.body.classList.remove('showrail')
document.addEventListener('keydown',guard(e=>{
 if($('#shell').hidden)return
 if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
 if(viewer.open&&['ArrowLeft','ArrowRight'].includes(e.key))return viewerAction(e.key==='ArrowLeft'?'prev':'next')
 if(viewer.open||dialog.open)return
 if(e.key==='/'){e.preventDefault();$('#q').focus()}
 if(e.key==='Escape'){document.body.classList.remove('showrail');if(selecting)act('done')}
 if(e.key==='Enter'&&e.target.matches('.tile'))e.target.click()
}))
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',guard(e=>{e.preventDefault();if(!$('#shell').hidden&&!viewer.open&&!dialog.open)return importFiles([...e.dataTransfer.files])}))

async function start(){
 await S.load(null)
 drawBar();render()
 if(local)poll(true).catch(console.warn)
}
let starting
export const isBusy=()=>busy
export async function launch(action='resume',files){
 await (starting??=start().catch(e=>{starting=null;throw e}))
 if(busy)return
 if(files)return importFiles(files)
 if(action==='resume')return
 if(action==='usb')return usb()
 if(action==='settings')return settings()
 if(action==='choose')return act('chooseStudio')
 if(!S.demo||S.private)await switchLibrary(true)
 else await navigate('all')
 if(['rain','line','wall','aiPlan'].includes(action))return studio(visible(),openViewer,()=>act('chooseStudio'),action)
 if(action in nav)return navigate(action)
 if(action==='filter')return filterDialog()
 if(action==='select')return act('select')
 await navigate('works')
 for(const el of $$('[data-work]',main))if(el.dataset.work===action)el.click()
}
export async function leave(){
 document.body.classList.remove('showrail')
 viewer.close();dialog.close()
 if(S.private)await navigate('all')
}
if(!web)try{
 $('#opening').hidden=true;$('#shell').hidden=false
 await launch(location.hash==='#usb'?'usb':'resume')
}catch(e){
 console.error(e);main.innerHTML=`<div class="empty"><h2>暂时无法打开图库</h2><p>${esc(e.message)}。请检查是否允许本地存储，或重新启动程序。</p></div>`
}
