import local from './bridge.js'
import {parse} from './vendor/exifr.js'
export {local}
export const repository='https://github.com/rhr-jz/shiguang-album'
export const version='v0.3.0'
export const releaseURL=repository+'/releases/tag/'+version
export const assetURL=repository+'/releases/download/'+version+'/'
export const downloadURL=assetURL+'Shiguang-Windows-x64.zip'
export const offline=!!globalThis.sgBundle
export const isPrivate=/(^|[\\/])(\.|hiddenalbum|private|secure folder|locked folder|私密|隐藏相册|已隐藏|回收站|保密柜|\$recycle)/i
export const valid=/\.(jpe?g|jpe|png|heic|heif|hif|webp|gif|avif|tiff?|bmp|mp4|mov|m4v|mkv|avi|3gpp?|webm|mpe?g|mts|dng|arw|nef|cr[23]|raf|rw2|orf|pef|srw)$/i
export const markKeys=['star','pin','hidden','private','note','people','place','facesEdit']
export function markOf(m){
 return Object.fromEntries(markKeys.filter(k=>m[k]!=null).map(k=>[k,m[k]]))
}
export async function api(path,body){
 const form=body instanceof FormData
 const r=await fetch('./api/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'X-Shiguang':'1',...form?{}:{'Content-Type':'application/json'}},body:form?body:JSON.stringify(body)})
 if(!r.ok){
   const err=await r.json().catch(()=>({}))
   throw Error(typeof err.detail==='string'?err.detail:'请求未完成，请检查本地程序是否仍在运行。')
 }
 return r.json()
}
const examples=[
 [0,'山湖晨雾','2025-10-18',46.69,12.08,'#708780'],[20,'雨后新叶','2025-10-18',46.66,12.12,'#79933f'],
 [2,'小木船','2025-10-18',46.69,12.08,'#858988'],[11,'山间落日','2025-10-18',46.67,12.05,'#95845d'],
 [30,'午后咖啡','2025-10-18',46.68,12.08,'#887446'],[15,'林间小路','2025-10-18',46.67,12.03,'#6c6934'],
 [14,'远山如黛','2025-10-18',46.67,12.03,'#a39b89'],[7,'云海','2025-10-18',46.67,12.03,'#878566'],
 [9,'潮水漫过沙滩','2025-07-05',21.2,-157.8,'#edc5a9'],[12,'海浪','2025-07-05',21.25,-157.8,'#506e79'],
 [10,'日落海岸','2025-07-05',21.3,-157.77,'#d99973'],[6,'碧色的海','2025-07-05',21.22,-157.68,'#2d8475'],
 [17,'樱花与雪山','2025-04-12',35.4,138.73,'#477eb6'],[18,'暮色古塔','2025-04-12',34.99,135.79,'#996476'],
 [4,'古街灯火','2025-04-12',34.99,135.78,'#875247'],[5,'春日黄花','2025-04-12',35.02,135.71,'#db9c33'],
 [19,'雪夜星空','2024-12-09',46,11,'#394271'],[23,'河谷的清晨','2024-11-24',37.7,-119.57,'#6da2af'],
 [27,'暮色花田','2024-08-02',43.84,5.85,'#ab6695'],[22,'日落麦田','2024-08-02',43.82,5.87,'#c18c4e']
]
function samples(){
 return examples.map(([n,title,date,lat,lon,color],i)=>({
   id:'demo'+n,demo:n,kind:'image',name:title+'.jpg',taken:date+'T'+String(19-i%8).padStart(2,'0')+':24:00',
   timeSource:'示例',lat,lon,color,star:[0,11,17,10,19].includes(n),source:'示例图库',model:'拾光示例'
 }))
}

let db, demoMemory={}
export let persistent=false
const memory=Object.fromEntries(['items','files','thumbs','prefs'].map(k=>[k,new Map()]))
export function usePersistent(value){persistent=!!value&&!offline&&!local}
export async function clearBrowser(){
 if(local)throw Error('仅适用于浏览器图库')
 if(!persistent){Object.values(memory).forEach(m=>m.clear());return}
 await tx(['items','files','thumbs','prefs'],get=>{
   for(const k of Object.keys(memory))get(k).clear()
 },'readwrite')
}
function readDemo(){
 if(offline)return demoMemory
 try{return JSON.parse(localStorage.getItem('shiguang-examples')||'{}')}catch{return demoMemory}
}
async function openDB(){
 if(db)return db
 db=await new Promise((ok,fail)=>{
   const r=indexedDB.open('shiguang-gallery-v1',1)
   r.onupgradeneeded=()=>['items','files','thumbs','prefs'].forEach(k=>r.result.createObjectStore(k))
   r.onsuccess=()=>ok(r.result)
   r.onerror=()=>fail(r.error)
 })
 return db
}
async function tx(names,action,mode='readonly'){
 if(!persistent){
   const result=action(k=>({
     get:id=>({result:memory[k].get(id)}),
     getAll:()=>({result:Array.from(memory[k].values())}),
     add:(v,id)=>memory[k].set(id,v),
     put:(v,id)=>memory[k].set(id,v)
   }))
   return result?.result
 }
 const d=await openDB()
 return new Promise((ok,fail)=>{
   const t=d.transaction(names,mode), r=action(k=>t.objectStore(k))
   t.oncomplete=()=>ok(r?.result)
   t.onabort=t.onerror=e=>fail(t.error||e.target?.error||Error('浏览器存储不可用，请导出整理记录后切换临时图库。'))
 })
}
async function read(k,id){
 const v=await tx([k],get=>id==null?get(k).getAll():get(k).get(id))
 // Older libraries contain native Blobs. WebKit may not persist Blob/File objects.
 if((k==='files'||k==='thumbs')&&v?.buffer instanceof ArrayBuffer){
   return new Blob([v.buffer],{type:v.mime||'application/octet-stream'})
 }
 return v
}
const urls=new Map()
const dateString=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>('0'+n).slice(-2-(n>99?2:0))).join('-')+'T'+d.toTimeString().slice(0,8)
async function analyse(file,item){
 const url=URL.createObjectURL(file)
 let el
 try{
   let tags=await parse(file,{pick:['DateTimeOriginal','Model','GPSLatitude','GPSLongitude','GPSLongitudeRef','GPSLatitudeRef']}).catch(()=>null)
   if(tags?.DateTimeOriginal instanceof Date&&!isNaN(tags.DateTimeOriginal)) Object.assign(item,{taken:dateString(tags.DateTimeOriginal),timeSource:'EXIF'})
   if(tags?.Model)item.model=String(tags.Model)
   if(Number.isFinite(tags?.latitude)&&Number.isFinite(tags?.longitude))Object.assign(item,{lat:tags.latitude,lon:tags.longitude})
   const video=item.kind==='video'
   el=video?document.createElement('video'):new Image()
   await new Promise((ok,fail)=>{
     let timer=setTimeout(fail,20000)
     el[video?'onloadeddata':'onload']=()=>{clearTimeout(timer);ok()}
     el.onerror=()=>{clearTimeout(timer);fail()}
     el.muted=true;el.src=url
   })
   item.width=el.videoWidth||el.naturalWidth
   item.height=el.videoHeight||el.naturalHeight
   if(video)item.duration=Math.round(el.duration)||0
   const c=document.createElement('canvas'), r=Math.min(560/Math.max(item.width,item.height),1)
   c.width=Math.max(1,item.width*r);c.height=Math.max(1,item.height*r)
   const ctx=c.getContext('2d',{willReadFrequently:true})
   ctx.drawImage(el,0,0,c.width,c.height)
   const thumb=await new Promise(ok=>c.toBlob(ok,'image/webp',.85))
   c.width=9;c.height=8;ctx.drawImage(el,0,0,9,8)
   const data=ctx.getImageData(0,0,9,8).data
   item.color='#'+[0,1,2].map(k=>Math.round(data.filter((_,i)=>i%4===k).reduce((a,b)=>a+b,0)/72).toString(16).padStart(2,'0')).join('')
   item.hash=Array.from({length:72},(_,n)=>n%9===8?'':+(data[n*4+1]>data[n*4+5])).join('')
   return thumb
 }catch{item.noPreview=true;return null}
 finally{el?.removeAttribute('src');URL.revokeObjectURL(url)}
}
export async function ingest(file,imported){
 const source=file.webkitRelativePath||file.name
 if(isPrivate.test(source)||!valid.test(source)||!file.size)return 'skipped'
 if(local){
   const form=new FormData()
   form.set('file',file);form.set('source',source);form.set('mtime',file.lastModified/1000)
   return api('import',form)
 }
 if(file.size>512*1024*1024)throw Error('超过 512 MB 的文件请使用桌面版')
 if(!globalThis.crypto?.subtle)throw Error('请使用支持安全摘要的现代浏览器，或改用桌面版。')
 const bytes=await file.arrayBuffer()
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('')
 if(await read('items',id)){imported?.add(id);return 'duplicate'}
 const kind=/\.(mp4|mov|m4v|mkv|avi|3gpp?|webm|mpe?g|mts)$/i.test(source)?'video':/\.(dng|arw|nef|cr[23]|raf|rw2|orf|pef|srw)$/i.test(source)?'raw':'image'
 const item={id,kind,name:file.name,size:file.size,source,taken:dateString(new Date(file.lastModified)),timeSource:'文件时间'}
 const thumb=await analyse(file,item)
 const payload=persistent?{buffer:bytes,mime:file.type}:file
 const small=persistent&&thumb?{buffer:await thumb.arrayBuffer(),mime:thumb.type}:thumb
 await tx(['items','files','thumbs'],get=>{
   get('items').add(item,id);get('files').put(payload,id);if(small)get('thumbs').put(small,id)
 },'readwrite')
 imported?.add(id)
 return 'added'
}

export const store={
 demo:false,items:[],prefs:{},info:{},private:false,
 async load(demo=this.demo,privateOnly=false){
   for(const url of urls.values())URL.revokeObjectURL(url)
   urls.clear()
   let items,prefs
   this.private=privateOnly
   if(!demo){
     if(local){
       const lib=await api('library?private='+privateOnly)
       this.info=lib;items=lib.items;prefs=lib.state
     }else{
       items=(await read('items')).filter(x=>!!x.private===privateOnly)
       prefs=await read('prefs','settings')||{}
     }
     if(demo===null)demo=!items.length&&!prefs.started
   }
   this.demo=!!demo
   if(demo){
     const data=readDemo()
     items=samples().map(x=>({...x,...data.marks?.[x.id]})).filter(x=>!!x.private===privateOnly)
     prefs=data.prefs||{}
   }
   this.prefs=prefs;this.items=items
 },
 async save(changes={},updates={}){
   const marks=Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,markOf(v)]))
   const prefs={...this.prefs,...updates}
   if(this.demo){
     const data=readDemo()
     demoMemory={prefs,marks:{...data.marks,...marks}}
     if(!offline)try{localStorage.setItem('shiguang-examples',JSON.stringify(demoMemory))}catch{}
   }else if(local){
     if(Object.keys(marks).length)await api('mark',marks)
     if(Object.keys(updates).length)await api('state',updates)
   }else{
     await tx(['prefs','items'],get=>{
       for(const [id,item] of Object.entries(changes))get('items').put(item,id)
       get('prefs').put(prefs,'settings')
     },'readwrite')
   }
   this.prefs=prefs
   for(const m of this.items)if(changes[m.id])Object.assign(m,marks[m.id])
 },
 async blob(m){
   if(m.demo==null&&!local)return read('files',m.id)
   const res=await fetch(await this.url(m,'file'))
   if(!res.ok)throw Error('原件无法读取')
   return res.blob()
 },
 async url(m,variant='thumb'){
   if(m.demo!=null)return globalThis.sgBundle?.photos[m.demo]||'./demo/'+m.demo+'.jpg'
   if(local)return './api/media/'+variant+'/'+m.id+(m.private?'?private=true':'')
   const thumb=variant==='thumb', key=m.id+thumb
   if(urls.has(key))return urls.get(key)
   const blob=await read(thumb?'thumbs':'files',m.id)
   if(!blob)return globalThis.sgBundle?.mark||'./mark.svg'
   if(!urls.has(key))urls.set(key,URL.createObjectURL(blob))
   return urls.get(key)
 }
}
