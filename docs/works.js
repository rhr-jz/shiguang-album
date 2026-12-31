import {store as S,local} from './store.js'
import {$,$$,icon,esc,btn,photo,date,human,mark,modal,dialog,say,guard,hydrate,saveBlob,download,csv,manifest,originals,offline} from './ui.js'

const catalog=[
 ['map','map','人生地图','循着拍摄地点，回看每一站。',0],
 ['compare','blend','时间折叠','滑动分界线，让两张照片相遇。',2],
 ['seasons','flower-2','我的四季','选出春、夏、秋、冬各一帧。',20],
 ['color','palette','一年的颜色','从每天的照片取色，织成一幅长卷。',27],
 ['day','calendar-days','被遗忘的一天','从一张线索照片，想起那一天。',30],
 ['show','gallery-horizontal-end','人生摄影展','选片、排序，写下每张照片的展签。',18],
 ['film','film','记忆放映机','放映一组照片，保存无声短片。',12],
 ['revisit','camera','重返现场','带上一张复拍卡，再去一个老地方。',17],
 ['family','users','家庭时光机','按已标记的名字，查找共同出镜的日子。',9],
 ['museum','landmark','三维美术馆','走进四座展厅，近看自己的作品。',14]
]
const val=m=>m.kind==='image'&&!m.noPreview
const saved=(arr,ids)=>(ids||[]).map(id=>arr.find(x=>x.id===id)).filter(Boolean)
const byDay=ms=>ms.slice().sort((a,b)=>b.taken.localeCompare(a.taken))
function pictures(ms,cls=''){
 return `<div class="grid ${cls}">${ms.map(m=>`<button class="tile" data-pic="${m.id}">${photo(m)}</button>`).join('')}</div>`
}
function gallery(root,items,ctx){
 $$('[data-pic]',root).forEach(el=>el.onclick=guard(()=>ctx.open(items.find(m=>m.id===el.dataset.pic),items)))
 hydrate(root)
}
function listen(root,sel,fn){const el=$(sel,root);if(el)el.onclick=guard(fn)}
function action(key,fn){listen(dialog,'[data-do="'+key+'"]',fn)}
function whenClosed(fn){dialog.addEventListener('close',fn,{once:true})}
function selectPhoto(ms,current,id){
 return `<select aria-label="选择照片" id="${id}">${ms.map(m=>`<option value="${m.id}" ${m===current?'selected':''}>${date(m)} · ${esc(m.name)}</option>`).join('')}</select>`
}
async function imageFor(m,large=true){
 const im=new Image();im.src=await S.url(m,large?'large':'thumb')
 await im.decode();return im
}
function draw(ctx,im,x,y,w,h,crop=true){
 const scale=(crop?Math.max:Math.min)(w/im.width,h/im.height)
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
 ctx.drawImage(im,x+(w-im.width*scale)/2,y+(h-im.height*scale)/2,im.width*scale,im.height*scale);ctx.restore()
}
async function sheet(ms,title,revisit=false,{ratio=1.5,crop=false}={}){
 await document.fonts.ready
 const c=document.createElement('canvas')
 const w=revisit?1664:820,h=revisit?1040:Math.round(w/ratio)
 c.width=1800;c.height=revisit?1480:162+2*(h+104)
 const g=c.getContext('2d')
 g.fillStyle='#f5f3e9';g.fillRect(0,0,c.width,c.height)
 g.fillStyle='#164e43';g.font='58px "LXGW WenKai GB Screen",serif';g.fillText(title,68,104,1650)
 for(const [i,m] of ms.entries()){
   const x=68+(i%2)*844,y=162+Math.floor(i/2)*(h+104)
   if(!revisit){
     g.fillStyle=seasonsInfo[i].paper;g.fillRect(x,y,w,h)
     g.fillStyle='#164e43'
   }
   if(m)draw(g,await imageFor(m),x,y,w,h,crop)
   g.font='36px "LXGW WenKai GB Screen",serif'
   g.fillText((revisit?'':'春夏秋冬'[i])+(m?(revisit?'':'  ·  ')+human(date(m)):''),x,y+h+55)
   if(revisit){
     g.fillText([m.place,m.model,m.width?m.width+' × '+m.height:''].filter(Boolean).join('　'),x,y+h+123,1600)
     g.fillText(m.note||'在同一位置，试着让画面里的固定景物重合。',x,y+h+186,1620)
   }
 }
 c.toBlob(b=>saveBlob(b,title+'.png'))
}
export function compare(ms){
 if(ms.length<2||!ms.slice(0,2).every(val))return say('需要两张可预览的照片')
 modal('时间折叠',`<div class="row">${selectPhoto(ms,ms[0],'left')+selectPhoto(ms,ms[1],'right')}</div>
 <div id="compare"><img><img></div>
 <label>分界线<input id="cut" type="range" min="0" max="100" value="50"></label>
 <div class="line">${btn('overlay','blend','切换叠放')+btn('both','download','导出两张原件')}</div>`,true)
 let overlay=false
 const pair=()=>['left','right'].map(id=>ms.find(m=>m.id===$('#'+id).value))
 async function paint(){
   const p=$('#cut').value
   const imgs=$$('#compare img')
   imgs[1].style.clipPath=overlay?'none':`inset(0 0 0 ${p}%)`
   imgs[1].style.opacity=overlay?p/100:1
 }
 async function update(){
   const imgs=$$('#compare img')
   for(const [i,m] of pair().entries())imgs[i].src=await S.url(m,'large')
   paint()
 }
 $('#left').onchange=$('#right').onchange=guard(update);$('#cut').oninput=paint
 action('overlay',()=>{overlay=!overlay;paint()});action('both',()=>originals(pair()))
 return update()
}
export async function showFilm(list,title,autoplay=false){
 let ms=list.filter(x=>!x.noPreview).slice(0,80)
 if(!ms.length)return say('需要至少一张有预览的照片')
 modal(title,`<div class="projector"><img id="frame" alt="放映画面"></div>
 <div class="between"><p class="small" id="counter"></p><div class="line">
 ${btn('previous','chevron-left','','icon','上一张')+btn('run','play','播放')+btn('forward','chevron-right','','icon','下一张')}</div></div>
 <div class="line">${btn('shuffle','shuffle','换一组顺序')+btn('keep','heart','收藏片单')+btn('exportFilm','download','导出视频')+btn('filmCsv','file-text','清单')}</div>
 <small>每帧 3 秒，最多 80 项。视频使用预览帧，导出为无声 WebM。</small>`,true)
 let i=0,timer,alive=true,recording=false
 const frame=$('#frame')
 async function paint(step=0){
   i=(i+step+ms.length)%ms.length
   const m=ms[i]
   $('#counter').textContent=(i+1)+' / '+ms.length+'　'+date(m)
   frame.src=await S.url(m,'large')
 }
 function pause(){
   clearInterval(timer);timer=null
   $('[data-do="run"]').innerHTML=icon('play')+'播放'
 }
 function run(){
   if(timer)return pause()
   $('[data-do="run"]').innerHTML=icon('pause')+'暂停'
   timer=setInterval(()=>{if(!frame.isConnected)return clearInterval(timer);paint(1)},3000)
 }
 action('previous',()=>paint(-1));action('forward',()=>paint(1))
 action('run',run)
 action('shuffle',()=>{ms=ms.slice().sort(()=>Math.random()-.5);i=0;return paint()})
 action('keep',async()=>{await S.save({},{film:ms.map(x=>x.id)});say('已收藏，可在记忆放映机中重播')})
 action('filmCsv',()=>download(manifest(ms),'拾光片单.csv','text/csv'))
 action('exportFilm',async()=>{
   if(recording)return
   if(!window.MediaRecorder||!MediaRecorder.isTypeSupported('video/webm'))throw Error('当前浏览器不支持 WebM 导出')
   pause();recording=true
   const c=document.createElement('canvas');c.width=1280;c.height=720
   const ctx=c.getContext('2d'),stream=c.captureStream(24)
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[]
   recorder.ondataavailable=e=>chunks.push(e.data)
   recorder.onstop=()=>{if(alive)saveBlob(new Blob(chunks,{type:'video/webm'}),'拾光放映.webm')}
   const output=[...ms]
   try{
     recorder.start()
     for(const [j,m] of output.entries()){
       if(!alive)break
       i=j;await paint()
       const im=await imageFor(m)
       say('正在录制 '+(j+1)+' / '+output.length+'，请保留此页')
       const start=performance.now()
       while(performance.now()-start<3000&&alive){
         ctx.fillStyle='#152522';ctx.fillRect(0,0,1280,720)
         ctx.globalAlpha=Math.min(1,(performance.now()-start)/260)
         draw(ctx,im,0,0,1280,720,false);ctx.globalAlpha=1
         await new Promise(ok=>setTimeout(ok,50))
       }
     }
   }finally{recorder.stop();stream.getTracks().forEach(t=>t.stop());recording=false}
 })
 whenClosed(()=>{clearInterval(timer);alive=false})
 await paint();if(autoplay)run()
}
function colors(ms,ctx){
 const years=[...new Set(ms.map(m=>m.taken.slice(0,4)))]
 modal('一年的颜色',`<div class="row"><select id="yr" aria-label="年份">${years.map(y=>`<option>${y}</option>`).join('')}</select>${btn('png','download','长卷')+btn('saveCsv','file-text','CSV')}</div><p class="muted small">按日期取每天一张照片的平均色，留白代表当天没有照片。点色块看原图。</p><div id="colors"></div>`,true)
 let data
 function paint(){
   const year=+$('#yr').value
   data=new Map()
   for(const m of ms)if(+m.taken.slice(0,4)===year&&(!data.has(date(m))||m.star))data.set(date(m),m)
   const rows=[]
   for(let month=1;month<=12;month++){
     const days=new Date(year,month,0).getDate()
     let row=`<div class="month"><small>${month}</small>`
     for(let day=1;day<=days;day++){
       const key=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0'),m=data.get(key)
       row+=m?`<button title="${key}" style="background:${m.color}" data-pic="${m.id}"></button>`:'<span></span>'
     }
     rows.push(row+'</div>')
   }
   $('#colors').innerHTML=rows.join('');gallery(dialog,ms,ctx)
 }
 $('#yr').onchange=paint;paint()
 action('saveCsv',()=>download(csv([['日期','色值','文件名'],...[...data].map(([d,m])=>[d,m.color,m.name])]),'每日色彩.csv','text/csv'))
 action('png',()=>{
   const c=document.createElement('canvas');c.width=3660;c.height=1080
   const g=c.getContext('2d');g.fillStyle='#efeee4';g.fillRect(0,0,c.width,c.height)
   for(const [d,m] of data){g.fillStyle=m.color;g.fillRect((Date.parse(d)-Date.parse(d.slice(0,4)+'-01-01'))/8640000,0,10,c.height)}
   c.toBlob(b=>saveBlob(b,'一年色彩.png'))
 })
}
const seasonsInfo=[
 {label:'春',months:'3 – 5 月',paper:'#e3eee5',ink:'#337452',symbol:icon('flower-2')},
 {label:'夏',months:'6 – 8 月',paper:'#f9efd8',ink:'#99591b',symbol:icon('sun')},
 {label:'秋',months:'9 – 11 月',paper:'#f6e7dc',ink:'#ac5131',symbol:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 18C-3 3 16 6 21 2c0 19-10 20-16 16ZM2 22 15 10m-6 5v-4m2 2h4"/></svg>'},
 {label:'冬',months:'12 – 2 月',paper:'#e4edf3',ink:'#3c6685',symbol:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.34 7l17.32 10m0-10L3.34 17M9 4l3 3 3-3m0 16-3-3-3 3M4 10l3.7-.5L6.5 6m11 12-1.2-3.5 3.7-.5m-13.5 4 1.2-3.5L4 14m16-4-3.7-.5L17.5 6"/></svg>'}
]
function seasons(ms,ctx){
 const decks=[0,1,2,3].map(k=>ms.filter(m=>Math.floor((+m.taken.slice(5,7)%12)/3)===((k+1)%4)))
 // Preserve manual picks. For a new season prefer pinned, favourite and camera photos.
 const rank=m=>(m.pin?16:0)+(m.star?8:0)+(m.model?2:0)-(/screenshot|截屏|截图|screen[_ -]?shot/i.test(m.name)?4:0)
 const selected=decks.map((arr,i)=>arr.find(m=>m.id===S.prefs.seasons?.[i])||arr.reduce((a,m)=>!a||rank(m)>rank(a)?m:a,null))
 const layout={crop:S.prefs.seasonCrop===true}
 const card=(m,i)=>{
   const {label,months,paper,ink,symbol}=seasonsInfo[i],arr=decks[i]
   const head='<span class="seasonName">'+symbol+label+'</span>'
   const style='--season-ink:'+ink+';--season-paper:'+paper
   if(!m)return '<section style="'+style+'"><div class="seasonFrame missing">'+symbol+'<span>这一季还没有照片</span></div><div class="seasonBar">'+head+'<small>'+months+'</small></div></section>'
   return '<section style="'+style+'"><button class="seasonFrame" data-preview="'+i+'" aria-label="查看'+label+'季大图">'+photo(m)+'</button>'+
     '<div class="seasonBar">'+head+'<time datetime="'+date(m)+'">'+date(m).replaceAll('-','.')+'</time>'+
     '<div class="seasonChoice">'+btn('prior'+i,'chevron-left','','icon',label+'季上一张')+
     '<div class="seasonIndex"><span></span>'+icon('chevron-down')+selectPhoto(arr,m,'season'+i)+'</div>'+
     btn('after'+i,'chevron-right','','icon',label+'季下一张')+'</div></div></section>'
 }
 modal('我的四季','<div class="season">'+selected.map(card).join('')+'</div>'+
   '<div class="seasonActions">'+btn('keep','check','保存选片','primary')+btn('poster','download','四联图')+btn('booklet','book-open','网页画册')+'</div>',true)
 dialog.classList.add('seasonBook')
 $('.head',dialog).firstElementChild.insertAdjacentHTML('afterend','<div class="group">'+btn('whole','','完整显示')+btn('fill','','铺满画框')+'</div>')
 function reframe(){
   const all=selected.filter(Boolean)
   const vertical=all.filter(m=>m.width>0&&m.height>m.width).length>=all.length/2
   dialog.classList.toggle('vertical',vertical)
   dialog.classList.toggle('crop',layout.crop)
   for(const key of ['whole','fill']){
     const on=layout.crop===(key==='fill'),b=$('[data-do="'+key+'"]',dialog)
     b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
   }
 }
 decks.forEach((arr,i)=>{
   if(!arr.length)return
   const el=$$('.season section',dialog)[i],sel=$('select',el),frame=$('.seasonFrame',el)
   sel.setAttribute('aria-label','选择'+'春夏秋冬'[i]+'季照片')
   frame.onclick=guard(()=>ctx.open(selected[i],arr))
   function refresh(n){
     const m=arr[(n+arr.length)%arr.length]
     if(m!==selected[i]){
       selected[i]=m;frame.innerHTML=photo(m);hydrate(frame)
       const time=$('time',el)
       time.dateTime=date(m);time.textContent=date(m).replaceAll('-','.')
       reframe()
     }
     sel.value=m.id
     $('.seasonIndex span',el).textContent=(sel.selectedIndex+1)+' / '+arr.length
     $('.seasonIndex',el).title=m.name
   }
   sel.onchange=()=>refresh(sel.selectedIndex)
   action('prior'+i,()=>refresh(sel.selectedIndex-1))
   action('after'+i,()=>refresh(sel.selectedIndex+1))
   if(arr.length===1)$('.seasonChoice',el).hidden=true
   refresh(sel.selectedIndex)
 })
 reframe();hydrate(dialog)
 action('whole',()=>{layout.crop=false;reframe()})
 action('fill',()=>{layout.crop=true;reframe()})
 action('keep',async()=>{await S.save({},{seasons:selected.map(m=>m?.id||null),seasonCrop:layout.crop});say('已保存选片')})
 action('poster',()=>{
   const frame=$('.seasonFrame',dialog).getBoundingClientRect()
   return sheet(selected.slice(),'我的四季',false,{ratio:frame.width/frame.height,crop:layout.crop})
 })
 action('booklet',()=>offline(selected.filter(Boolean),'我的四季'))
}
function randomDay(ms,ctx){
 const m=ms[Math.floor(Math.random()*ms.length)],day=date(m),all=byDay(ms.filter(x=>date(x)===day)).reverse()
 modal('被遗忘的一天',`<div class="projector clue">${photo(m,true)}</div><div class="line">${btn('reveal','eye','揭晓那天','primary')+btn('again','shuffle','换一天')}</div>`)
 hydrate(dialog)
 action('again',()=>randomDay(ms,ctx))
 action('reveal',()=>{
   modal(human(day),pictures(all)+`<label>那天的手记<textarea id="memory">${esc(S.prefs.diary?.[day])}</textarea></label>${btn('write','save','保存手记','primary')}`,true)
   gallery(dialog,all,ctx)
   action('write',async()=>{await S.save({},{diary:{...S.prefs.diary,[day]:$('#memory').value}});say('已保存')})
 })
}
function revisit(ms){
 const m=ms.find(m=>m.id===S.prefs.revisit)||ms[0]
 modal('重返现场',`${selectPhoto(ms,m,'visit')}<div class="projector"><img id="old" alt="复拍参考照片"></div>
 <div class="line">${btn('card','download','下载复拍卡')+btn('ref','pin','记住机位')+btn('then','blend','对照已导入的新照')}</div>`,true)
 const current=()=>ms.find(x=>x.id===$('#visit').value)
 $('#visit').onchange=guard(async()=>{$('#old').src=await S.url(current(),'large')})
 $('#visit').onchange()
 action('card',()=>sheet([current()],'复拍卡',true))
 action('ref',async()=>{await S.save({},{revisit:current().id});say('已记录')})
 action('then',()=>compare([current(),...ms.filter(x=>x!==current())]))
}


function show(ms){
 const selected=saved(ms,S.prefs.show)
 if(!selected.length)selected.push(...ms.slice(0,12))
 function paint(){
   modal('人生摄影展',`<p class="muted small">点左右箭头调序，为作品写展签。保存后将按此顺序布置三维展厅。</p>
   <div class="row">${selectPhoto(ms,null,'addPhoto')+btn('add','plus','加入')}</div>
   <div class="exhibit">${selected.map((m,i)=>`<div><div class="cover">${photo(m)}</div><input maxlength="100" aria-label="展签" data-caption="${i}" value="${esc(m.caption??S.prefs.captions?.[m.id]??m.note??'')}" placeholder="写展签">
   <div class="line">${btn('back'+i,'chevron-left','','icon','前移')+btn('next'+i,'chevron-right','','icon','后移')+btn('remove'+i,'x','','icon','移出展览')}</div></div>`).join('')}</div>
   <div class="line">${btn('curate','check','保存布展','primary')+btn('exhibit','download','离线展览')+btn('list','file-text','作品清单')}</div>`,true)
   hydrate(dialog)
   $$('[data-caption]',dialog).forEach(el=>el.oninput=()=>selected[+el.dataset.caption].caption=el.value)
   selected.forEach((m,i)=>{
     for(const [prefix,n] of [['back',i-1],['next',i+1]])action(prefix+i,()=>{
       if(n<0||n>=selected.length)return
       ;[selected[n],selected[i]]=[selected[i],selected[n]];paint()
     })
     action('remove'+i,()=>{selected.splice(i,1);paint()})
   })
   action('add',()=>{
     const m=ms.find(x=>x.id===$('#addPhoto').value)
     if(selected.includes(m))return say('已经在展览中了')
     if(selected.length===24)return say('四厅最多可布置 24 幅')
     selected.push(m);paint()
   })
   action('curate',async()=>{
     if(!selected.length)return say('请先加入照片')
     await S.save({},{show:selected.map(m=>m.id),captions:Object.fromEntries(selected.map(m=>[m.id,m.caption??S.prefs.captions?.[m.id]??m.note??'']))})
     say('布展已保存')
   })
   const edition=()=>selected.map(m=>({...m,note:m.caption??S.prefs.captions?.[m.id]??m.note}))
   action('exhibit',()=>offline(edition(),'人生摄影展'))
   action('list',()=>download(manifest(edition()),'布展.csv','text/csv'))
 }
 paint()
}
async function museum(ms,ctx){
 const ids=saved(ms,S.prefs.show),photos=ids.length?ids:ms.slice(0,24)
 const names=['春光','夏日','秋意','冬藏']
 modal('三维美术馆',`<div class="line">${['门厅',...names].map((n,i)=>btn('room'+i,'',n,'tiny')).join('')}${btn('flat','images','平面观看','tiny')}</div><div id="hall">正在装裱照片…</div>
 <small>拖动视角，点地面移动。方向键或 WASD 行走，点击展品看大图。</small>`,true)
 const host=$('#hall')
 let scene,alive=true
 whenClosed(()=>{alive=false;scene?.dispose()})
 function flat(){
   scene?.dispose();scene=null
   host.innerHTML=pictures(photos);gallery(host,photos,ctx)
 }
 action('flat',flat)
 try{
   const {walk}=await import('./modules/walk.js')
   await document.fonts.ready
   const urls=new Map(await Promise.all(photos.map(async m=>[m.id,await S.url(m)])))
   const rooms=names.map((title,i)=>({title,subtitle:'拾光 · '+(i+1),lines:[title,'第 '+(i+1)+' 展厅'],works:[]}))
   const per=Math.ceil(photos.length/4)
   photos.forEach((m,i)=>rooms[Math.floor(i/per)].works.push({...m,sha:m.id,status:'confirmed',caption:S.prefs.captions?.[m.id]}))
   if(!alive||!host.isConnected)return
   scene=walk(host,rooms,{img:id=>urls.get(id)},r=>$$('[data-do^=room]',dialog).forEach((b,i)=>b.classList.toggle('on',r===i)),(r,j)=>{
     const work=rooms[r-1].works[j]
     if(work)ctx.open(ms.find(x=>x.id===work.id),photos)
   },1)
   for(let i=0;i<=4;i++)action('room'+i,()=>scene?scene.jump(i):museum(ms,ctx))
 }catch{flat();say('此设备暂不支持三维渲染，已打开平面展览')}
}
export function works(root,page,list,ctx){
 const ms=byDay(list),pics=ms.filter(val)
 if(page==='places')return places(root,ms,ctx)
 if(page==='people')return persons(root,ms,ctx)
 const liked=pics.filter(x=>x.star||x.pin)
 root.innerHTML=`<div class="cards">${catalog.map(([key,ic,title,desc,n],i)=>`<button class="card" data-work="${key}"><div class="cover">${photo(pics.find(m=>m.demo===n)||pics[i%pics.length])}<span class="icon">${icon(ic)}</span></div><h3>${title}</h3><small>${desc}</small></button>`).join('')}</div>`
 hydrate(root)
 $$('[data-work]',root).forEach(el=>el.onclick=guard(async()=>{
   const k=el.dataset.work
   if(k==='map')return ctx.go('places')
   if(k==='family')return persons(root,ms,ctx,true)
   if(!pics.length)return say('先导入几张可预览的照片')
   if(k==='compare')return compare(pics)
   if(k==='seasons')return seasons(pics,ctx)
   if(k==='color')return colors(pics,ctx)
   if(k==='day')return randomDay(pics,ctx)
   if(k==='show')return show(pics)
   if(k==='revisit')return revisit(pics)
   if(k==='museum')return museum(pics,ctx)
   if(k==='film'){
     const playlist=saved(ms,S.prefs.film)
     return showFilm(playlist.length?playlist:liked.length>=3?liked:ms.slice(0,18),'记忆放映机')
   }
 }))
}


const atlasLabels=[
 [52,-106,'北美洲'],[-14,-58,'南美洲'],[51,20,'欧洲'],[10,19,'非洲'],[48,91,'亚洲'],[-25,134,'大洋洲'],[-81,25,'南极洲'],
 [17,-38,'大 西 洋',true],[-25,76,'印 度 洋',true],[-13,-128,'太 平 洋',true]
]
function drawAtlas(c,land,point,zoom,pins){
 const g=c.getContext('2d'),ratio=Math.min(devicePixelRatio,2),w=c.clientWidth,h=c.clientHeight
 if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
   c.width=Math.round(w*ratio);c.height=Math.round(h*ratio)
 }
 g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h)
 const grid=[.001,.005,.01,.05,.1,.25,.5,1,2,5,10,15,30,45,60].find(n=>n*zoom>=64)||60
 const [x,y]=point(0,0),step=grid*zoom
 g.strokeStyle='#39757222';g.lineWidth=.75;g.beginPath()
 for(let u=x%step;u<w;u+=step){g.moveTo(u,0);g.lineTo(u,h)}
 for(let v=y%step;v<h;v+=step){g.moveTo(0,v);g.lineTo(w,v)}
 g.stroke()
 const paper=g.createLinearGradient(0,0,w,h)
 paper.addColorStop(0,'#edf0dc');paper.addColorStop(.54,'#fcf7e5');paper.addColorStop(1,'#ededd8')
 g.lineJoin='round';g.fillStyle=paper;g.strokeStyle='#8eae973f';g.lineWidth=4
 g.beginPath()
 for(const ring of land){
   g.moveTo(...point(ring[0][1],ring[0][0]))
   for(const [lon,lat] of ring)g.lineTo(...point(lat,lon))
   g.closePath()
 }
 g.stroke();g.fill('evenodd');g.strokeStyle='#90aa8d';g.lineWidth=.8;g.stroke()
 if(zoom>Math.max(14,w/75))return
 g.textAlign='center';g.textBaseline='middle'
 const size=Math.max(12,Math.min(19,w/62))
 for(const [a,b,name,water] of atlasLabels){
   const [u,v]=point(a,b)
   if(water&&w<620||u<size*1.7||u>w-size*1.7||v<16||v>h-25)continue
   if(pins.some(p=>Math.abs(p.x-u)<size*2+32&&Math.abs(p.y-26-v)<45))continue
   g.font=(water?size-2:size)+'px "LXGW WenKai GB Screen",serif'
   g.fillStyle=water?'#537e81':'#637856'
   g.fillText(name,u,v)
 }
}
function places(root,ms,ctx){
 const hasGPS=m=>Number.isFinite(m.lat)&&Number.isFinite(m.lon)&&Math.abs(m.lat)<=90&&Math.abs(m.lon)<=180
 const years=[...new Set(ms.map(m=>m.taken.slice(0,4)))]
 ctx.tools.classList.add('atlasTitle')
 $('.row',ctx.tools).insertAdjacentHTML('beforeend','<span id="mapCount"></span>')
 $('.actions',ctx.tools).innerHTML=`<select id="mapyear" aria-label="拍摄年份" ${!years.length?'hidden':''}><option value="">所有年份</option>${years.map(y=>`<option>${esc(y)}</option>`).join('')}</select>`
 const year=$('#mapyear',ctx.tools)
 root.className='atlas'
 root.innerHTML=`<div class="atlasBody"><div class="world">
   <canvas tabindex="0" aria-label="人生地图。拖动或按方向键平移，按加减键缩放，按 Home 显示全部。"></canvas>
   <div class="markers"></div>
   <div class="compass" aria-hidden="true">N<svg viewBox="0 0 48 48" fill="none">
     <circle cx="24" cy="24" r="18" stroke="currentColor" stroke-width=".8"/>
     <path d="M2 24h44M24 2v44" stroke="currentColor" stroke-width=".8"/>
     <path d="m24 1 6 23-6 21-6-21z" fill="#fffdf2" stroke="currentColor"/>
     <path d="M24 1v23h-6zm0 44V24h6z" fill="currentColor"/></svg></div>
   <small class="mapCredit">Natural Earth · 离线底图</small>
   <div class="mapZoom">${btn('minus','minus','','icon','缩小')+btn('plus','plus','','icon','放大')+btn('fit','maximize-2','','icon','显示全部')}</div>
 </div><section id="near" aria-label="地图照片"></section></div>`
 const c=$('canvas',root),markers=$('.markers',root),panel=$('#near',root)
 let land,active=[],missing=[],chosen,lat=0,lon=0,zoom=1,drag,auto=true,raf=0
 const base=()=>Math.min(c.clientWidth/370,c.clientHeight/172)
 function bounds(){
   if(!auto)return
   let l=180,r=-180,b=90,t=-90
   for(const m of active){l=Math.min(l,m.lon);r=Math.max(r,m.lon);b=Math.min(b,m.lat);t=Math.max(t,m.lat)}
   const w=c.clientWidth,h=c.clientHeight
   if(!active.length||r-l>195||t-b>115){
     zoom=base();lon=0;lat=0
     // Leave room for the thumbnail above a high-latitude point.
     if(active.length)zoom=Math.min(zoom,(w-82)/Math.max(Math.abs(r),Math.abs(l),1)/2,(h-138)/Math.max(1,t-b))
   }else{
     zoom=Math.min(w/46,(w-90)/Math.max(.01,r-l),(h-150)/Math.max(.01,t-b))
     lon=(l+r)/2;lat=(t+b)/2+5/zoom
   }
   zoom=Math.max(.1,zoom)
   if(active.length){
     lat=Math.max(lat,t-(h/2-78)/zoom)
     lat=Math.min(lat,b+(h/2-58)/zoom)
   }
 }
 function draw(){
   if(!c.isConnected||!c.clientWidth||!c.clientHeight)return
   bounds()
   const w=c.clientWidth,h=c.clientHeight,gap=w<540?45:68,clusters=new Map()
   const point=(a,b)=>[w/2+(b-lon)*zoom,h/2-(a-lat)*zoom]
   for(const m of active){
     const [x,y]=point(m.lat,m.lon)
     if(x<0||y<0||x>w||y>h)continue
     // Cluster by distance instead of splitting neighbours across a grid boundary.
     const col=Math.floor(x/gap),row=Math.floor(y/gap)
     let pin
     for(let a=col-1;!pin&&a<=col+1;a++)for(let b=row-1;b<=row+1;b++){
       const p=clusters.get(a+':'+b)
       if(p&&Math.abs(p.x-x)<gap&&Math.abs(p.y-y)<gap){pin=p;break}
     }
     if(!pin){pin={x,y,items:[]};clusters.set(col+':'+row,pin)}
     pin.items.push(m)
   }
   const pins=[...clusters.values()]
   if(land)drawAtlas(c,land,point,zoom,pins)
   const left=new Map([...markers.children].map(b=>[b.dataset.key,b]))
   for(const p of pins){
     const first=p.items[0],n=p.items.length
     let el=left.get(first.id)
     if(!el){
       el=document.createElement('button');el.className='mapPin';el.dataset.key=first.id
       el.innerHTML=photo(first)+'<span></span>';markers.append(el)
       const img=$('img',el)
       S.url(first).then(url=>{if(img.isConnected)img.src=url}).catch(()=>img.hidden=true)
     }
     left.delete(first.id)
     el.lastElementChild.textContent=n
     el.setAttribute('aria-label','查看此处的 '+n+' 项')
     el.setAttribute('aria-pressed',String(!!chosen&&p.items.includes(chosen)))
     el.style.left=p.x+'px';el.style.top=p.y+'px'
     el.onclick=()=>{chosen=first;near(p.items,'spot');schedule()}
   }
   for(const el of left.values())el.remove()
 }
 function schedule(){
   if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})
 }
 function near(list,mode){
   const spot=mode==='spot',unplaced=mode==='missing'
   const title=spot?(list[0].place||'此处照片'):unplaced?'未定位':'地点照片'
   const note=!list.length?'导入带有 GPS 坐标的原图，就能在地图上看到拍摄地点。':
     unplaced?'这些照片没有坐标。可在照片详情中填写地点，方便日后搜索。':
     spot?'可继续点击地图上的其他标记。':'点击地图上的照片，查看同一地点的影像。'
   panel.innerHTML=`<div class="atlasIntro"><div class="between">
     <h2>${icon(spot?'map-pin':unplaced?'images':'map-pin')}<span class="clip">${esc(title)}</span>${list.length?`<small>${list.length}</small>`:''}</h2>
     ${spot||unplaced&&active.length?btn('resetMapList','undo-2','返回','ghost'):''}</div>
     <p>${note}</p></div>
     ${list.length?pictures(list.slice(0,30),'mapPhotos'):''}
     <div class="atlasBottom">${!unplaced&&missing.length?btn('noGPS','','未定位 '+missing.length,'ghost'):''}
     ${list.length?btn('see','images','查看全部',''):btn('import','plus','导入照片','primary')}</div>`
   listen(panel,'[data-do=see]',()=>ctx.filter(list.map(m=>m.id)))
   listen(panel,'[data-do=noGPS]',()=>{chosen=null;near(missing,'missing');schedule()})
   listen(panel,'[data-do=resetMapList]',()=>{chosen=null;near(active,'all');schedule()})
   $$('.mapPhotos .tile',panel).forEach((el,i)=>{
     const m=list[i]
     if(m.width&&m.width/m.height<.62)el.classList.add('tall')
   })
   gallery(panel,list,ctx)
 }
 function fit(){
   const all=ms.filter(m=>m.taken.startsWith(year.value))
   active=all.filter(hasGPS);missing=all.filter(m=>!hasGPS(m))
   $('#mapCount',ctx.tools).textContent=(active.length?active.length+' 项已定位':missing.length?missing.length+' 项未定位':'暂无照片')+(S.demo?' · 地点为示例':'')
   auto=true;chosen=null;drag=null
   near(active.length?active:missing,active.length||!missing.length?'all':'missing')
   schedule()
 }
 year.onchange=fit
 function scale(f,x=c.clientWidth/2,y=c.clientHeight/2){
   const prev=zoom
   zoom=Math.min(20000,Math.max(Math.min(base(),prev),zoom*f))
   pan((x-c.clientWidth/2)*(1/prev-1/zoom),(c.clientHeight/2-y)*(1/prev-1/zoom))
 }
 function pan(dx,dy){
   auto=false;lon=Math.max(-180,Math.min(180,lon+dx));lat=Math.max(-90,Math.min(90,lat+dy));schedule()
 }
 listen(root,'[data-do=minus]',()=>scale(1/1.6));listen(root,'[data-do=plus]',()=>scale(1.6))
 listen(root,'[data-do=fit]',fit)
 c.onwheel=e=>{e.preventDefault();scale(e.deltaY>0?.8:1.25,e.offsetX,e.offsetY)}
 c.onpointerdown=e=>{drag=[e.clientX,e.clientY,lon,lat];c.setPointerCapture(e.pointerId)}
 c.onpointermove=e=>{
   if(!drag)return
   const [x,y,a,b]=drag
   pan(a-lon-(e.clientX-x)/zoom,b-lat+(e.clientY-y)/zoom)
 }
 c.onlostpointercapture=()=>drag=null
 c.onkeydown=e=>{
   const keys={ArrowUp:()=>pan(0,38/zoom),ArrowDown:()=>pan(0,-38/zoom),ArrowLeft:()=>pan(-38/zoom,0),ArrowRight:()=>pan(38/zoom,0),'+':()=>scale(1.6),'=':()=>scale(1.6),'-':()=>scale(1/1.6),Home:fit}
   if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
 }
 const obs=new ResizeObserver(schedule);obs.observe(c)
 fit()
 Promise.all([globalThis.sgBundle?.earth||fetch('./modules/map-earth.json').then(r=>r.json()),document.fonts.ready])
   .then(([data])=>{land=data.land;schedule()}).catch(()=>{if(c.isConnected)say('底图暂时无法打开，仍可浏览照片列表。')})
 return ()=>{obs.disconnect();cancelAnimationFrame(raf)}
}
function persons(root,ms,ctx,family=false){
 const groups=new Map(),names=S.prefs.names||{}
 for(const m of ms){
   for(const [i,f] of (m.faces||[]).entries()){
     const group=m.facesEdit?.[i]??f.group
     if(!groups.has(group))groups.set(group,[])
     groups.get(group).push({m,i,f})
   }
 }
 const labels=m=>[...(m.people||'').split(/[,，、\s]+/),...(m.faces||[]).map((f,i)=>names[m.facesEdit?.[i]??f.group])].filter(Boolean)
 const tags=[...new Set(ms.flatMap(labels))]
 const all=[...groups].sort((a,b)=>b[1].length-a[1].length)
 const face=(o)=>{
   const [x,y,w,h]=o.f.box
   return `<div class="face"><div style="width:${100/(w*1.55)}%;left:${50-100*(x+w/2)/(w*1.55)}%;top:${50-100*(y+h/2)/(h*1.55)}%;height:${100/(h*1.55)}%">${photo(o.m)}</div></div>`
 }
 root.innerHTML=`<div class="panel"><h2>${family?'家庭时光机':'同框照片'}</h2><p class="muted small">在照片详情中标注人物，或为候选组命名。勾选多个名字查找同框照片。</p>
 <div class="line">${tags.map((t,i)=>`<label><input type="checkbox" value="${i}"> ${esc(t)}</label>`).join('')}
 ${btn('recognize','scan-face','本地人物分组')+btn('familyFilm','film','放映同框照片')}</div></div>
 <div id="matches"></div>
 <h2>人物候选 · ${groups.size}</h2><p class="muted small">自动分组可能误判。点开检查、命名、移动或忽略单张脸。</p>
 <div class="faces">${all.map(([group,arr],i)=>`<button class="person" data-g="${i}">${face(arr[0])}<span>${esc(group?names[group]||'未命名 '+(i+1):'已忽略')} · ${arr.length}</span></button>`).join('')}</div>`
 let filtered=[]
 function update(){
   const chosen=$$('input:checked',root).map(n=>tags[n.value])
   filtered=chosen.length?ms.filter(m=>chosen.every(t=>labels(m).includes(t))):ms.filter(m=>labels(m).length)
   const out=$('#matches',root)
   out.innerHTML=filtered.length?`<div class="between dayhead"><h3>匹配 ${filtered.length} 项</h3>${btn('matched','images','查看全部')}</div>${pictures(filtered.slice(0,20))}`:''
   gallery(out,filtered,ctx);listen(out,'[data-do=matched]',()=>ctx.filter(filtered.map(m=>m.id)))
 }
 $$('input',root).forEach(el=>el.onchange=update)
 update();hydrate(root)
 listen(root,'[data-do=recognize]',()=>ctx.job('people'))
 listen(root,'[data-do=familyFilm]',()=>showFilm(filtered,'家庭时光机'))
 $$('[data-g]',root).forEach(el=>el.onclick=()=>{
   const [key,arr]=all[+el.dataset.g]
   modal('校对人物',`${key?`<div class="row"><input id="personName" value="${esc(names[key]||'')}" placeholder="人物名" maxlength="40">${btn('rename','save','保存')}</div>`:''}
    <p class="muted small">点击头像看原图，勾选后移入另一组。</p>
    <div class="faces">${arr.map((o,i)=>`<label><button class="person" data-pic="${o.m.id}">${face(o)}</button><input type="checkbox" value="${i}"> ${date(o.m)}</label>`).join('')}</div>
    <div class="row"><select id="toGroup"><option value="new">另建一组</option><option value="">忽略</option>${all.map(([g,entries],i)=>g&&g!==key?`<option value="${esc(g)}">${esc(names[g]||'未命名 '+(i+1))} · ${entries.length}</option>`:'').join('')}</select>${btn('move','check','移动所选')}</div>`,true)
   gallery(dialog,arr.map(o=>o.m),ctx)
   function refresh(){dialog.close();persons(root,ms,ctx,family)}
   action('rename',async()=>{await S.save({},{names:{...names,[key]:$('#personName').value.trim()}});refresh()})
   action('move',async()=>{
     const to=$('#toGroup').value,group=to==='new'?crypto.randomUUID():to
     const changes={}
     for(const chk of $$('input:checked',dialog)){
       const {m,i}=arr[+chk.value]
       const item=changes[m.id]||m
       changes[m.id]={...item,facesEdit:{...item.facesEdit,[i]:group}}
     }
     if(!Object.keys(changes).length)return say('先勾选要移动的脸')
     await S.save(changes);refresh()
   })
 })
}
