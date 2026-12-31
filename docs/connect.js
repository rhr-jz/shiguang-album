import {store as S,local,api,offline,persistent,releaseURL,downloadURL,assetURL} from './store.js'
import {$,$$,icon,esc,btn,modal,dialog,guard,say,size} from './ui.js'
import {detect} from './devices.js'

export function platform(){
 if(!local){
   const d=detect(navigator)
   return d.mobile?'mobile':guide[d.os]?d.os:'other'
 }
 const name=S.info.platform||navigator.userAgentData?.platform||navigator.platform||''
 if(/win/i.test(name)&&!name.includes('darwin'))return 'windows'
 if(/iPhone|iPad|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1&&name==='MacIntel')return 'mobile'
 return /mac|darwin/i.test(name)?'mac':/linux/i.test(name)?'linux':'other'
}
export function downloads(){
 if(!local&&!offline)return `<div class="line downloads"><a class="btn primary" href="#download">${icon('download')}按设备选择版本</a><a class="btn" href="#guide/usb">${icon('book-open')}连接指南</a></div>`
 return `<div class="line downloads"><a class="btn primary" href="${downloadURL}">${icon('download')}Windows x64</a>
 <a class="btn" href="${assetURL}Shiguang-Offline.zip">${icon('download')}通用离线版</a>
 <a class="small" href="${releaseURL}" target="_blank" rel="noopener">所有版本 ↗</a></div>`
}
export const privacy=()=>local?'只复制到本机，不修改手机。原件和数据库未另行加密。':persistent?
 '已选择浏览器保存，当前站点的其他页面也可能读取副本。请另存原件。':'临时图库仅本次页面有效。关闭、刷新前请导出整理记录，原件请自行保留。'

const platforms={windows:'Windows',mac:'macOS',linux:'Linux',mobile:'手机或平板',other:'其他电脑'}
const guide={
 windows:'在资源管理器的「此电脑」确认设备可见。iPhone 可先安装 Apple 设备应用。若不能直读，用系统照片应用导入后再选择文件夹。',
 mac:'可先用「图像捕捉」或「照片」导入 iPhone。其他手机可试 PTP 相机模式，或使用兼容的 MTP 工具复制到电脑。可挂载的相机卷可在桌面版扫描。',
 linux:'先在文件管理器打开手机。桌面版会查找 GVfs 已挂载的 MTP、相机和 iOS 目录。如没有可读目录，请先用系统工具复制，再选文件夹。',
 mobile:'直接点「选择文件」，在系统照片选择器里选取照片。需要数据线传输时，请在连接手机的电脑上打开拾光。',
 other:'请先通过系统相册或文件管理器复制到本机，再选择文件或文件夹。'
}
export async function usb(){
 const os=platform()
 modal('连接手机',`<div class="connection">
 <div class="between"><span class="line">${icon('shield-check')}只读手机，手动选择</span><small>${local?'桌面版':offline?'离线版':'网页版'} · ${platforms[os]}</small></div>
 <p class="small muted">${privacy()}</p></div>
 ${os!=='mobile'?`<p class="steps">使用能传输数据的线，解锁后再选择 USB 模式。</p>
 <div class="twocol"><section><b>Android / 鸿蒙</b><small>选择「文件传输」或 MTP，只有照片时可试 PTP。</small></section><section><b>iPhone / iPad</b><small>轻点「信任」，允许访问照片。云端原件需先下载。</small></section></div>`:''}
 <div id="devices" class="panel">${local?'正在扫描系统可见的设备…':`<h3>${os==='mobile'?'从本机相册选择':'选择系统可读取的文件'}</h3><p>${guide[os]}</p>`}</div>
 <div class="line">${local?btn('usb','refresh-cw','重新扫描'):''}
 ${btn('files','image-plus','选择文件',local?'':'primary')+('webkitdirectory' in document.createElement('input')?btn('folder','folder-open','选择文件夹'):'')}</div>
 ${local?`<details class="tips"><summary>没有找到手机或文件？</summary><p>${guide[os]}</p><p>检查数据线、授权和解锁状态，关闭占用相机的程序，拔插后点「重新扫描」。如果中断，已完成的文件会保留，重新导入会校验并去重。</p></details>`:
 `<div class="divider"></div><h3>在电脑上使用</h3><p class="small muted">浏览器通过系统文件选择器读取照片。Windows 桌面版可直接扫描设备。其他电脑可解压通用离线版，双击 HTML。</p>${downloads()}`}`)
 if(!local)return
 const target=$('#devices')
 return scan(target,0)
}
async function scan(target,attempt){
 if(!target.isConnected||!dialog.open)return
 try{
   const entries=await api('devices',{})
   if(!target.isConnected||!dialog.open)return
   const roots=entries.filter(x=>x.event==='root')
   if(!roots.length){
     target.innerHTML=`<h3>${entries.length?'设备已连接，暂时读不到相册':'没有可读的设备目录'}</h3><p>${guide[platform()]}</p>`
     if(attempt<5){
       target.insertAdjacentHTML('beforeend','<small>等待授权或插入设备，稍后自动重试…</small>')
       setTimeout(()=>scan(target,attempt+1),5500)
     }
     return
   }
   target.innerHTML=`<div class="between"><h3>可读取的目录</h3><small>可用空间 ${size(S.info.free)}</small></div>
   <div class="roots">${roots.map(r=>`<label><input type="checkbox" value="${r.id}"> ${esc(r.title)}</label>`).join('')}</div>
   <div class="divider"></div><div class="between">${btn('probe','shield-check','试读 1 项')}<small>仅选一个目录，试完自动清理</small></div>
   <div class="row"><select aria-label="本次复制范围" id="usbLimit"><option value="20">先导入前 20 项</option><option value="100">前 100 项</option><option value="0">所选目录全部内容</option></select>${btn('copy','arrow-down-to-line','开始导入','primary')}</div>
   <small>试读和导入均不启用 AI。只有导入才会留存本地副本。</small>`
   const update=()=>{
     const n=$$('input:checked',target).length
     $('[data-do=probe]',target).disabled=n!==1
     $('[data-do=copy]',target).disabled=!n
   }
   target.onchange=update;update()
 }catch(e){target.textContent=e.message}
}

const tasks={
 scene:['中文画面搜索','Chinese-CLIP','照片与文字向量','Hugging Face，约 191 MB'],
 ocr:['照片文字识别','RapidOCR','图片中的文字',''],
 people:['人物分组','YuNet 与 SFace','脸部位置、候选分组和人脸特征','GitHub，约 39 MB']
}
export function intelligence(){
 const installed=local&&S.info.ai
 const controls=Object.entries(tasks).map(([k,[title,model,output,host]])=>{
   const ready=S.info.models?.includes(k)
   return `<button class="option" data-do="ask-${k}">${icon(k==='people'?'scan-face':k==='scene'?'image':'scan-text')}<span>${title} <small>${model} · ${ready?'可离线运行':'需下载 '+host}</small></span>${icon('chevron-right')}</button>`
 }).join('')
 modal('本地智能索引',`<div class="connection"><span class="line">${icon('shield-check')}基础功能无需 AI 或 API 密钥</span>
 <p>导入、去重、筛选、编辑和导出都可以离线使用。每项识别都需要手动开始，只分析本机普通可见照片和视频预览帧。</p></div>
 ${!installed?`<p>此版本未启用 AI。可按日期、文件信息和手工备注搜索。需要识别功能时，请使用含模型运行环境的完整版。</p>${downloads()}`:S.demo?btn('mine','images','先打开本机图库','primary'):controls}
 ${local&&!S.demo&&(S.info.hasAI||S.info.consent?.length)?btn('clearAI','trash-2','清除 AI 索引与分组'):''}
 <p class="muted small">模型下载会连接相应托管站点。照片、搜索词、识别结果都由本机处理。新导入的照片需手动补建索引。</p>`)
}
export function askAI(task){
 const [title,model,output,host]=tasks[task]
 const download=!S.info.models.includes(task)
 modal(title,`<p>使用 ${model} 在本机处理普通可见媒体，保存${output}。处理结果可能出错。</p>
 ${task==='people'?'<p class="error">人脸特征属于敏感信息。请先确认已取得必要的处理许可。识别结果只作候选，请人工核对。</p>':''}
 <p>${download?'将联网下载模型，来源为 '+host+'。下载后校验摘要。':'将使用已安装的本地模型，本次不允许联网下载。'}</p>
 <div class="line">${btn('ai','chevron-left','返回')+btn('run-'+task,'check',download?'同意下载并开始':'同意本次分析','primary')}</div>`)
}
