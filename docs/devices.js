// Use only browser-reported hints. No device identifier, network lookup or storage.
const names={
  android:'Android 手机',harmony:'鸿蒙设备',iphone:'iPhone',ipad:'iPad',
  windows:'Windows 电脑',mac:'Mac 电脑',linux:'Linux 电脑',chrome:'Chromebook',
  mobile:'手机或平板',unknown:'当前设备'
}
export const packages={
  windows:{name:'Windows 版',chip:'64 位 · Intel / AMD',file:'Shiguang-Windows-x64.zip',size:'139 MB',open:'Shiguang.exe',feature:'适合用数据线导入手机照片。支持长期保存，也可开启文字识别、画面搜索和人物分组。'},
  'mac-arm64':{name:'Mac 版',chip:'Apple 芯片 · M 系列',file:'Shiguang-macOS-arm64.tar.gz',size:'39 MB',open:'Open.command'},
  'mac-x64':{name:'Mac 版',chip:'Intel 芯片',file:'Shiguang-macOS-x64.tar.gz',size:'40 MB',open:'Open.command'},
  'linux-x64':{name:'Linux 版',chip:'Intel / AMD · x64',file:'Shiguang-Linux-x64.tar.gz',size:'56 MB',open:'Shiguang'},
  'linux-arm64':{name:'Linux 版',chip:'ARM64',file:'Shiguang-Linux-arm64.tar.gz',size:'55 MB',open:'Shiguang'},
  offline:{name:'通用离线版',chip:'电脑浏览器 · 无需安装',file:'Shiguang-Offline.zip',size:'18 MB',open:'Shiguang.html',feature:'解压后可断网使用。适合偶尔创作，手动选文件，关掉页面前请先导出作品。'}
}
export function detect(nav,hints={}){
  const ua=nav.userAgent||'',d=nav.userAgentData||{},platform=d.platform||nav.platform||''
  const key=platform+' '+ua
  let os='unknown'
  if(/HarmonyOS|OpenHarmony/i.test(key))os='harmony'
  else if(/ipad/i.test(key)||/Mac/i.test(platform)&&nav.maxTouchPoints>1)os='ipad'
  else if(/iphone|ipod/i.test(key))os='iphone'
  else if(/android/i.test(key))os='android'
  else if(/CrOS|Chrome OS/i.test(key))os='chrome'
  else if(d.mobile||/Mobi|Windows Phone/i.test(ua))os='mobile'
  else if(/win32|win64|windows/i.test(key))os='windows'
  else if(/mac|darwin/i.test(key))os='mac'
  else if(/linux/i.test(key))os='linux'
  const mobile=['iphone','ipad','android','harmony','mobile'].includes(os)
  const tablet=os==='ipad'||os==='android'&&!/Mobile/i.test(ua)&&!d.mobile||os==='harmony'&&/Tablet|Pad/i.test(ua)
  const label=os==='android'&&tablet?'Android 平板':names[os]
  let arch=''
  if(!mobile&&['windows','mac','linux'].includes(os)){
    if(hints.bitness==='32')arch='32'
    else if(hints.architecture==='arm')arch=hints.bitness==='64'?'arm64':''
    else if(hints.architecture==='x86')arch=hints.bitness==='64'?'x64':''
    else if(/arm64|aarch64/i.test(key))arch='arm64'
    // A Mac's compatibility UA can say Intel even on Apple silicon.
    else if(os!=='mac'&&/x86_64|x64|amd64|win64/i.test(key))arch='x64'
  }
  let recommended='offline'
  if(mobile||os==='chrome'||os==='unknown')recommended='web'
  else if(os==='windows'&&arch==='x64')recommended='windows'
  else if(packages[os+'-'+arch])recommended=os+'-'+arch
  return {os,arch,mobile,tablet,label,recommended,embedded:/MicroMessenger|FBAN|FBAV|Instagram|; wv\)/i.test(ua)}
}

export async function identify(nav=navigator){
  try{
    const client=nav.userAgentData
    if(client?.getHighEntropyValues){
      const hints=await Promise.race([client.getHighEntropyValues(['architecture','bitness']),
        new Promise(ok=>setTimeout(()=>ok({}),600))])
      return detect(nav,hints)
    }
  }catch{/* Private modes may withhold hints. */}
  return detect(nav)
}
