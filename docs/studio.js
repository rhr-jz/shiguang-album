import {store as S,local,api,repository,offline} from './store.js'
import {$,$$,btn,icon,esc,modal,dialog,guard,say,saveBlob,download,photo,hydrate} from './ui.js'

const hues=['红','橙','黄','绿','青','蓝','紫']
const inks=['#cb5146','#ed924c','#e8bd4d','#62a565','#42a9ae','#4778b6','#8569ac']
const eligible=m=>m.kind==='image'&&!m.noPreview&&!m.hidden&&!m.private
const batchId=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('')
const id=i=>'P'+String(i+1).padStart(2,'0')
const link=(name,title)=>`<a class="small" target="_blank" rel="noopener" href="${local||offline?repository+'/blob/main/'+name+'.md':name==='PROMPTS'?'./#prompts':'./#guide/ai'}">${title} ↗</a>`
const jsonFile=(obj,name)=>download(JSON.stringify(obj,null,2),name+'.json','application/json')
const goals={spectrum:'从暖到冷',contrast:'对比与呼应',diary:'时间回顾'}
const ports={ollama:11434,lmstudio:1234}
function sample(img,ctx,bins){
 ctx.clearRect(0,0,32,32)
 ctx.drawImage(img,0,0,32,32)
 const d=ctx.getImageData(0,0,32,32).data,mean=[0,0,0]
 let weight=0
 for(let n=0;n<d.length;n+=4){
   if(d[n+3]<128)continue
   const r=d[n],g=d[n+1],b=d[n+2],max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min
   mean[0]+=r;mean[1]+=g;mean[2]+=b;weight++
   if(delta<20||max<38||delta/max<.14)continue
   const h=((max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4)*60+360)%360
   bins[h<15||h>=333?0:h<43?1:h<70?2:h<163?3:h<201?4:h<260?5:6]++
 }
 return '#'+mean.map(v=>Math.round(v/Math.max(weight,1)).toString(16).padStart(2,'0')).join('')
}
function rainbow(c,bins,count){
 c.width=1800;c.height=1250
 const g=c.getContext('2d'),total=bins.reduce((a,b)=>a+b,0)
 g.fillStyle='#faf7ed';g.fillRect(0,0,1800,1250)
 const type=(s,x,y,size,color='#204b40')=>{
   g.font=size+'px "LXGW WenKai GB Screen",serif';g.textAlign='center';g.fillStyle=color;g.fillText(s,x,y)
 }
 type('拾 光   /   色 彩 记 忆',900,81,28)
 let radius=765
 for(let k=0;k<7;k++){
   const thickness=13+(total?407*bins[k]/total:0)
   g.beginPath();g.arc(900,906,radius-thickness/2,Math.PI,2*Math.PI)
   g.lineWidth=thickness;g.strokeStyle=bins[k]?inks[k]:'#e1e1d7';g.stroke()
   radius-=thickness+9
 }
 type('七 彩 拾 光',900,813,50)
 type(count+' 张照片',900,874,30)
 for(let k=0;k<7;k++){
   const x=240+k*220
   g.fillStyle=inks[k];g.beginPath();g.arc(x,991,11,0,Math.PI*2);g.fill()
   type(hues[k],x,1053,34)
   type(total?(bins[k]*100/total).toFixed(1)+'%':'—',x,1105,29)
 }
 type(total?'每张照片等量采样   ·   色带宽度随彩色像素占比变化':'没有达到阈值的彩色像素',900,1203,25,'#69786e')
 return total?hues.map((name,k)=>name+' '+(bins[k]*100/total).toFixed(1)+'%').join('　'):'未检测到彩色像素'
}
function tile(ctx,img,index,total){
 const cols=Math.max(1,Math.round(Math.sqrt(total*9/16))),rows=Math.ceil(total/cols)
 const row=Math.floor(index/cols),col=index%cols,n=Math.min(cols,total-row*cols)
 const left=Math.round(1080*col/n),top=Math.round(1920*row/rows)
 const w=Math.round(1080*(col+1)/n)-left,h=Math.round(1920*(row+1)/rows)-top
 const scale=Math.max(w/img.width,h/img.height),sw=w/scale,sh=h/scale
 ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,left,top,w,h)
}
function parsePlan(raw,pack){
 if(typeof raw==='string'){
   if(raw.length>8192)throw Error('方案过长')
   try{raw=JSON.parse(raw.trim())}catch{throw Error('请粘贴完整 JSON，不含说明或代码围栏')}
 }
 const valid=new Set(pack.frames.map(f=>f.id))
 if(!raw||Object.keys(raw).sort().join(',')!=='batch,order,reason,title,version'||
    raw.version!=='shiguang.plan.v1'||raw.batch!==pack.batch)throw Error('格式或批号不符，请使用这次选片的方案')
 if(!Array.isArray(raw.order)||!raw.order.length||raw.order.some(x=>!valid.has(x))||new Set(raw.order).size!==raw.order.length)
   throw Error('排片编号重复、越界或为空')
 if([['title',48],['reason',500]].some(([k,n])=>typeof raw[k]!=='string'||!raw[k].trim()||[...raw[k]].length>n))
   throw Error('请检查展名和排片说明长度')
 return raw
}

export function studio(items,open,choose,initial='rain'){
 const list=items.filter(eligible).sort((a,b)=>a.taken.localeCompare(b.taken)||a.id.localeCompare(b.id))
 if(!list.length||list.length>2048){
   modal('创作工坊',`<p>请在普通图库中选择 1 至 2,048 张可预览照片。本地 AI 排片每批最多 24 张。视频、RAW、收起和私密内容不会参与。</p>${btn('pick','images','去选照片','primary')}`)
   $('[data-do=pick]',dialog).onclick=guard(choose)
   return
 }
 const canPlan=list.length<=24
 modal('创作工坊',`<div class="studioHead between"><small>${S.demo?'示例图库':'本次选片'} · ${list.length} 张 · 按时间排列${list.length!==items.length?' · 已跳过 '+(items.length-list.length)+' 项':''}</small>${link('PROMPTS','创作提示词')}</div>
 <div class="studioTabs group">${[['rain','七彩虹图'],['line','一线光'],['wall','像素墙'],['aiPlan','本地 AI']].map(([key,label])=>btn(key,'',label)).join('')}</div>
 <section class="workStage"><p id="workStatus" role="status">准备照片…</p><div id="printArea"></div>
 <div class="scrub" hidden><button id="sourceImage"></button><div class="grow"><span></span><input type="range" aria-label="浏览照片列" min="0" max="${list.length-1}" value="0"></div></div>
 <div class="between outputActions"><small id="workHint"></small>${btn('pngStudio','download','导出 PNG','primary')}</div></section>
 <section id="director" hidden>${canPlan?'':'本地 AI 排片每批最多 24 张，请重新选择。'}</section>`,true)
 dialog.classList.add('studio')
 const stage=$('.workStage'),out=$('#printArea'),director=$('#director'),status=$('#workStatus'),hint=$('#workHint')
 const buttons=$$('.studioTabs button'),save=$('[data-do=pngStudio]',dialog)
 const act=(key,fn)=>{$('[data-do="'+key+'"]',dialog).onclick=guard(fn)}
 const samples=[],bins=Array(7).fill(0),scratch=document.createElement('canvas')
 scratch.width=scratch.height=32
 const colors=scratch.getContext('2d',{willReadFrequently:true})
 const strip=document.createElement('canvas'),wall=document.createElement('canvas'),arc=document.createElement('canvas')
 strip.width=list.length;strip.height=560;wall.width=1080;wall.height=1920
 const line=strip.getContext('2d'),mosaic=wall.getContext('2d')
 let ready=false,mode='rain',current,summary,at=-1
 const alive=()=>dialog.open&&stage.isConnected
 const scrub=$('.scrub',stage),range=$('input',scrub)
 function column(n){
   n=Math.max(0,Math.min(list.length-1,n))
   if(n===at)return
   const m=list[n];at=n;range.value=n
   $('#sourceImage',scrub).innerHTML=photo(m);hydrate(scrub)
   $('span',scrub).textContent=`第 ${n+1} 列　${m.taken.replace('T',' ')} · ${m.timeSource||'记录时间'}`
   out.style.setProperty('--tip',((n+.5)*100/list.length)+'%')
 }
 range.oninput=()=>column(+range.value)
 $('#sourceImage',scrub).onclick=guard(()=>open(list[at],list))
 strip.onpointermove=strip.onpointerdown=e=>column(Math.floor(e.offsetX*list.length/strip.clientWidth))
 const labels={rain:'七彩虹图',line:'一线光',wall:'拾光像素墙'}
 function show(key){
   mode=key
   buttons.forEach(b=>{const on=b.dataset.do===key;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))})
   director.hidden=key!=='aiPlan';stage.hidden=!director.hidden
   if(!ready||!director.hidden)return
   current={rain:arc,line:strip,wall}[key]
   out.className=key;out.replaceChildren(current);scrub.hidden=key!=='line'
   if(key==='line')column(at<0?0:at)
   hint.textContent={rain:'采样彩色像素，灰色细线代表缺色。',line:'一照一列，移动指针或滑块查看来源。导出保留实际列数。',wall:'按时间从左至右排列，居中裁切。导出前请检查画面隐私。'}[key]
   status.textContent=key==='rain'?summary:current.width+' × '+current.height+' px'
 }
 buttons.forEach(b=>{b.disabled=true;b.onclick=guard(()=>show(b.dataset.do))})
 save.disabled=true
 act('pngStudio',()=>{
   const name=labels[mode]
   current.toBlob(b=>b?saveBlob(b,name+'.png'):say('导出失败，请减少选片数量'))
 })
 buttons.find(b=>b.dataset.do===initial).classList.add('on')
 async function build(){
   const fonts=document.fonts.ready
   // Fetch public examples in parallel. Decode in order and keep private imports sequential.
   const examples=S.demo&&!local&&!offline?await Promise.all(list.map(async m=>{
     const image=new Image();image.src=await S.url(m,'thumb');return image
   })):null
   for(const [i,m] of list.entries()){
     if(!alive())return
     if(list.length<=24||i%10===0)status.textContent='正在取色 '+(i+1)+' / '+list.length
     const img=examples?.[i]||new Image()
     if(!examples)img.src=await S.url(m,'thumb')
     await img.decode()
     if(!alive())return
     const color=sample(img,colors,bins)
     const shape=img.width===img.height?'square':img.width>img.height?'horizontal':'vertical'
     samples.push({id:id(i),color,shape})
     line.drawImage(img,Math.floor(img.width/2),0,1,img.height,i,0,1,strip.height)
     tile(mosaic,img,i,list.length)
     img.removeAttribute('src')
   }
   await fonts
   if(!alive())return
   summary=rainbow(arc,bins,list.length)
   if(canPlan)curate(director,list,samples,alive)
   ready=true;buttons.forEach(b=>b.disabled=false);save.disabled=false;show(initial)
 }
 build().catch(()=>{if(alive())status.textContent='有照片预览读取失败，请缩小范围并检查能否打开原图。'})
 dialog.addEventListener('close',()=>{
   if(!dialog.open&&stage.isConnected){
     for(const c of [strip,wall,arc])c.width=c.height=1
     dialog.replaceChildren()
   }
 },{once:true})
}


function curate(root,list,samples,alive){
 const get=sel=>$(sel,root),action=(key,fn)=>{get('[data-do="'+key+'"]').onclick=guard(fn)}
 root.innerHTML=`<div class="studioCols"><div>
 <h3>给模型的选片</h3>
 <p>只包含临时编号、平均色和画幅。模型看不到图像、文件名、人物、地点和备注。</p>
 <div class="samples">${samples.map((s,i)=>`<div><i style="background:${s.color}"></i>${photo(list[i])}<small>${s.id}</small></div>`).join('')}</div>
 <label><input id="withMonth" type="checkbox"> 附带年月（可能来自文件时间）</label>
 <div class="line">${btn('packet','download','选片 JSON')+btn('instructions','copy','复制提示词')}</div>
 <details class="tips"><summary>查看提示词与发送内容</summary><textarea readonly rows="7" id="copyText" aria-label="完整提示词"></textarea></details>
 <p class="small">${link('LOCAL_AI','本地 AI 接入指南')}　${link('PROMPTS','更多提示词')}</p></div><div>
 <h3>排片建议</h3>
 <label>想要的节奏<select id="goal">${Object.entries(goals).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select></label>
 ${local?`<div class="line"><select aria-label="本机服务" id="service"><option value="ollama">Ollama</option><option value="lmstudio">LM Studio</option></select>${btn('models','refresh-cw','读取本机模型')}</div>
 <small id="address"></small><div id="runLocal" hidden><select id="model" aria-label="本地模型"></select>
 ${btn('send','sparkles','确认仅发送描述','primary')}</div>
 <small>请使用你信任的离线模型。模型服务自身可能联网或记录请求。</small>`:
 '<p>在本机模型里粘贴左侧的提示词，再把结果贴回下方。桌面新版可直连本机服务。</p>'}
 <div id="planFeedback" role="status"></div>
 <details id="manual"><summary>粘贴或导入排片 JSON</summary>
 <textarea id="incoming" rows="4" maxlength="8192" aria-label="排片 JSON"></textarea>
 <div class="line">${btn('pastePlan','check','预览方案')+btn('uploadPlan','upload','打开文件')}</div></details>
 <div id="proposal"></div></div></div>`
 let pack,version=0
 const feedback=get('#planFeedback'),proposal=get('#proposal')
 function reset(){
   version++
   pack={version:'shiguang.selection.v1',batch:batchId(),frames:samples.map((s,i)=>get('#withMonth').checked?{...s,month:list[i].taken.slice(0,7)}:s)}
   get('#copyText').value=`你是摄影展编辑。仅以这些色值、画幅和相对顺序，按“${goals[get('#goal').value]}”排列照片。没有提供原图，请勿推断人物、地点或事件。可选部分，不重复。仅输出一个 JSON，保持 version 和 batch，order 用本批编号。标题不超过48字，理由不超过500字。格式示例
${JSON.stringify({version:'shiguang.plan.v1',batch:pack.batch,title:'展名',order:['P01'],reason:'说明用色与排列'})}
选片数据
${JSON.stringify(pack)}`
   feedback.textContent='';proposal.replaceChildren();get('#incoming').value=''
 }
 function preview(raw){
   proposal.replaceChildren()
   let p
   try{p=parsePlan(raw,pack)}catch(e){feedback.textContent=e.message;return}
   const ordered=p.order.map(k=>list[Number(k.slice(1))-1])
   proposal.innerHTML=`<h3>${esc(p.title)}</h3><p>${esc(p.reason)}</p>
   <div class="samples">${ordered.map((m,i)=>`<div>${photo(m)}<small>${p.order[i]}</small></div>`).join('')}</div>
   <div class="line">${btn('savePlan','download','保存方案')+btn('proposedWall','grid-2x2','导出排片墙','primary')}</div><small>只导出副本，不更改图库。</small>`
   hydrate(proposal);feedback.textContent='已校验 '+ordered.length+' 个编号'
   action('savePlan',()=>jsonFile(p,'Shiguang-plan'))
   action('proposedWall',async()=>{
     const c=document.createElement('canvas');c.width=1080;c.height=1920
     for(const [i,m] of ordered.entries()){
       const img=new Image();img.src=await S.url(m,'thumb');await img.decode()
       if(!alive())return
       tile(c.getContext('2d'),img,i,ordered.length)
     }
     c.toBlob(b=>{if(b&&alive())saveBlob(b,'拾光排片墙.png')})
   })
 }
 get('#withMonth').onchange=get('#goal').onchange=reset;reset();hydrate(root)
 action('instructions',async()=>{
   const t=get('#copyText')
   try{await navigator.clipboard.writeText(t.value);say('已复制，可粘贴到本机模型')}
   catch{t.parentElement.open=true;t.select();say('已选中文字，请手动复制')}
 })
 action('packet',()=>jsonFile(pack,'Shiguang-selection'))
 action('pastePlan',()=>preview(get('#incoming').value))
 action('uploadPlan',()=>{
   const input=document.createElement('input');input.type='file';input.accept='.json'
   input.onchange=guard(async()=>{
     const f=input.files[0]
     if(f.size>32768)throw Error('方案过大')
     const value=await f.text()
     if(alive())preview(value)
   })
   input.click()
 })
 if(!local){get('#manual').open=true;return}
 const svc=get('#service'),model=get('#model'),run=get('#runLocal')
 svc.onchange=()=>{
   run.hidden=true;model.replaceChildren();version++;feedback.textContent=''
   get('#address').textContent='只连接 127.0.0.1:'+ports[svc.value]+'，读取列表不发送选片。'
 }
 svc.onchange()
 function invoke(key,path,payload,accept){
   action(key,async()=>{
     const b=get('[data-do="'+key+'"]'),snapshot=version
     b.disabled=true;feedback.textContent='等待本机服务…'
     try{
       const data=await api('studio/'+path,{provider:svc.value,consent:true,...payload()})
       if(!alive()||snapshot!==version)return
       feedback.textContent='';accept(data)
     }catch(e){if(alive()&&snapshot===version)feedback.textContent=e.message}
     finally{b.disabled=false}
   })
 }
 invoke('models','models',()=>{run.hidden=true;return {}},data=>{
   if(!data.models.length)throw Error('未找到本地模型，请先在服务中加载。')
   model.replaceChildren(...data.models.map(name=>new Option(name,name)));run.hidden=false
 })
 invoke('send','plan',()=>({selection:pack,model:model.value,goal:get('#goal').value}),preview)
}
