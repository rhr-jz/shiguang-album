import icons from './vendor/icons.js'
import {store} from './store.js'
export const $=(s,root=document)=>root.querySelector(s)
export const $$=(s,root=document)=>[...root.querySelectorAll(s)]
export const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const icon=(n)=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${icons[n]||icons.image}</svg>`
export const btn=(id,name,label='',cls='',title=label)=>`<button data-do="${id}" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}">${name?icon(name):''}${esc(label)}</button>`
export const photo=(m,large=false)=>m?`<img data-id="${m.id}" data-size="${large?'large':'thumb'}" loading="lazy" alt="${esc(m.name)}">`:''
export const date=m=>m.taken.slice(0,10)
export const human=d=>d.split('-').map((v,i)=>Number(v)+[' 年 ',' 月 ',' 日'][i]).join('')
export const size=n=>!n?'0 B':n<1048576?Math.ceil(n/1024)+' KB':n<1073741824?(n/1048576).toFixed(1)+' MB':(n/1073741824).toFixed(2)+' GB'
export const duration=n=>n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'视频'
export const mark=(m,v)=>store.save({[m.id]:{...m,...v}})
export const dialog=$('#modal'),viewer=$('#viewer')
export function modal(title,html,wide=false){
 dialog.className=wide?'wide':''
 dialog.innerHTML=`<div class="between head"><h2>${esc(title)}</h2>${btn('dismiss','x','','icon','关闭')}</div>${html}<div id="msg" role="status"></div>`
 if(!dialog.open)dialog.showModal()
}
let toastTimer
export function say(s){
 clearTimeout(toastTimer)
 const out=viewer.open?$('#viewerMsg'):dialog.open?$('#msg'):$('#toast')
 if(!out)return
 out.textContent=s
 toastTimer=setTimeout(()=>{out.textContent=''},4200)
}
export function guard(f){
 return (...args)=>Promise.resolve().then(()=>f(...args)).catch(e=>{console.error(e);say(e.message||'操作未完成')})
}
const watcher=new IntersectionObserver(entries=>{
 for(const e of entries){
   if(!e.isIntersecting)continue
   const el=e.target,m=store.items.find(x=>x.id===el.dataset.id)
   watcher.unobserve(el)
   if(m)store.url(m,el.dataset.size).then(src=>{if(el.isConnected)el.src=src}).catch(console.warn)
 }
},{rootMargin:'400px'})
export function hydrate(node=document){
 $$('img[data-id]:not([src])',node).forEach(img=>watcher.observe(img))
}
export function saveBlob(file,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export const download=(data,name,type='text/plain;charset=utf-8')=>saveBlob(new Blob([data],{type}),name)
export function csv(rows){
 return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[\s]*[=+\-@]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')
}
export function manifest(items){
 return csv([['顺序','文件名','时间','时间来源','收藏','备注','人物','地点','ID'],...items.map((m,i)=>[i+1,m.name,m.taken,m.timeSource,m.star?'是':'',m.note,m.people,m.place,m.id])])
}
export async function originals(items){
 if(!items.length)return
 if(items.length===1){
   const m=items[0]
   if(!store.demo&&store.info.folder){
     const a=document.createElement('a')
     a.download=m.name;a.href=await store.url(m,'file');a.click()
   }else saveBlob(await store.blob(m),m.name)
   return
 }
 if(items.reduce((n,m)=>n+(m.size||300000),0)>700*1024**2)throw Error('本批超过 700 MB，请分批导出或单独下载大文件。')
 const {Zip,ZipPassThrough}=await import('./vendor/fflate.js')
 const parts=[],zip=new Zip((err,data,final)=>{
   if(err)throw err
   parts.push(data)
   if(final)saveBlob(new Blob(parts,{type:'application/zip'}),'拾光选片.zip')
 })
 const put=(name,chunk)=>{const f=new ZipPassThrough(name);zip.add(f);f.push(chunk,true)}
 put('选片.csv',new TextEncoder().encode(manifest(items)))
 for(const [i,m] of items.entries()){
   say('正在打包 '+(i+1)+' / '+items.length)
   put(String(i+1).padStart(4,'0')+'_'+m.name.replace(/[\\/:*?"<>|]/g,'_'),new Uint8Array(await (await store.blob(m)).arrayBuffer()))
 }
 zip.end()
}
export async function offline(items,title){
 await document.fonts.ready
 const dataURL=blob=>new Promise((ok,fail)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(blob)})
 const out=[`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>body{background:#f6f7f2;color:#27443e;font:20px/1.55 'LXGW WenKai GB Screen',serif;margin:5%;text-align:center}img{max-width:100%;max-height:80vh;border-radius:10px}figure{margin:3em auto}</style><h1>${esc(title)}</h1>`]
 for(const m of items){
   const url=await store.url(m)
   let blob=await (await fetch(url)).blob()
   out.push(`<figure><img src="${await dataURL(blob)}"><figcaption>${human(date(m))}　${esc(m.note||'')}</figcaption></figure>`)
 }
 download(out.join(''),'拾光画册.html','text/html')
}


export async function safeCopies(items){
 if(items.some(m=>m.noPreview||m.kind!=='image'))throw Error('分享副本只处理可预览的静态照片，请移除视频和未解码的文件。')
 if(!items.length||items.length>100)throw Error('每次请选择 1 至 100 张照片')
 const output={}
 for(const [i,m] of items.entries()){
   const image=new Image()
   image.src=await store.url(m,'large')
   await image.decode()
   const scale=Math.min(1,2000/Math.max(image.naturalWidth,image.naturalHeight))
   const c=document.createElement('canvas')
   c.width=Math.max(1,Math.round(image.naturalWidth*scale))
   c.height=Math.max(1,Math.round(image.naturalHeight*scale))
   const g=c.getContext('2d')
   g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height)
   const result=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.9))
   if(!result||result.type!=='image/jpeg')throw Error('生成分享副本失败，未使用原件替代')
   const name='photo-'+String(i+1).padStart(3,'0')+'.jpg'
   if(items.length===1)return saveBlob(result,name)
   output[name]=new Uint8Array(await result.arrayBuffer())
   c.width=c.height=1
   say('生成分享副本 '+(i+1)+' / '+items.length)
 }
 const {zipSync}=await import('./vendor/fflate.js')
 saveBlob(new Blob([zipSync(output,{level:0})],{type:'application/zip'}),'Shiguang-Share.zip')
}
