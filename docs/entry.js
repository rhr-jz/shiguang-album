import local from './bridge.js'

// Keep the desktop launcher and the self-contained file on the album screen.
try{
  if(local)await import('./main.js')
  else{
    const {mount}=await import('./portal.js')
    await mount()
  }
}catch(error){
  console.error(error)
  const opening=document.getElementById('opening')
  opening.hidden=false
  opening.innerHTML='<p>拾光暂时没有加载完成。请检查连接后重试，或用系统浏览器打开。</p><button>重新打开</button>'
  opening.querySelector('button').onclick=()=>location.reload()
}
