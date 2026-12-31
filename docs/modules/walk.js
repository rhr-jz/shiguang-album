// Four galleries on a cross plan. All geometry, labels, and lighting are local.
import * as T from '../vendor/three.module.min.js'
const zones=[[0,0],[0,-10],[10,0],[0,10],[-10,0]],palette=['#305c53','#647e72','#506d8b','#9c6848','#306473']
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const artNames=['教室的光','窗外一阵风','沿着走廊','跑道尽头','树的影子','最后一排','穿过树下','湖面有风','林间小路','夜里归来','窗格之间','一场初雪','从街口回家','门前的树','一盏灯','四方的窗','屋檐','一桌饭','路上的风','车窗之外','去远处','山和山之间','海平线','一起回家']
function paper(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d');paint(g,w,h);const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return tex
}
function graphic(i,j){
 return paper(512,384,(g,w,h)=>{
 const palettes=[['#ede4ca','#b7c3a0','#5c8067','#2a5049','#dd9262'],['#e8eee8','#b3cad1','#6095a3','#335375','#b25034'],['#ffe4bc','#e0bc8c','#aa7853','#623e31','#a84824'],['#faf0d8','#b4d0c4','#519194','#1e5769','#ee8757']]
 const p=palettes[i-1];g.fillStyle=p[0];g.fillRect(0,0,w,h)
 const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 circle(120+(j*97)%300,107+(j*39)%96,32+j*4,p[4])
 if(i===1){
  for(let k=0;k<9;k++)circle(75*k,255+56*Math.cos(k*3+j),78,p[1])
  for(let k=0;k<8;k++)circle(64*k,308+38*Math.sin(k*2+j),69,p[2])
  g.fillStyle=p[3];for(let k=0;k<4;k++)g.fillRect(35+j*6+k*155,0,12,h)
  g.fillRect(0,38+j*8,w,10);g.fillRect(0,330,w,54)
 }else if(i===3){
  for(let k=0;k<9;k++){
   let x=(k%3)*185-30*(Math.floor(k/3)),y=159+86*Math.floor(k/3)+35*Math.sin(k+j)
   g.fillStyle=p[1+Math.floor(k/3)];g.beginPath();g.moveTo(x,y);g.lineTo(x+110,y-72);g.lineTo(x+216,y);g.lineTo(x+216,h);g.lineTo(x,h);g.fill()
   g.fillStyle=p[0];g.fillRect(x+109,y,22,37)}
 }else{
  for(let k=0;k<3;k++){
   g.fillStyle=p[k+1];g.beginPath();g.moveTo(0,h);for(let x=0;x<w+2;x+=2)g.lineTo(x,169+k*73+(45-k*9)*Math.sin(x/(64+j*5)+j+k)+13*Math.cos(x/38+k*3))
   g.lineTo(w,h);g.fill()}
  g.fillStyle=p[0];for(let k=0;k<14;k++)g.fillRect((k*137+j*31)%w,315+k*5,14+k*2,2)
  if(i===2){g.fillStyle=p[3];for(let k=0;k<7;k++){let m=8+k*4;g.fillRect(390-m,63+23*k,m*2,25);g.fillRect(382-m,62+23*k,m*2+16,5)}}
 }
 })
}
function word(line,sub,c='#24423e',large=false){
 return paper(large?1024:512,192,(g,w,h)=>{
 g.textAlign='center';g.textBaseline='middle';g.fillStyle=c;g.font=(large?'76':'49')+'px "LXGW WenKai GB Screen", sans-serif'
 g.fillText(line,w/2,sub?68:94,w-14)
 if(sub){g.font=(large?'42':'33')+'px "LXGW WenKai GB Screen", sans-serif';g.fillText(sub,w/2,146,w-15)}
 })
}
export function walk(host,rooms,ctx,onroom,open,initial=0){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'})
 const screen=renderer.domElement;screen.tabIndex=0;screen.setAttribute('aria-label','三维展厅，方向键前进转身，点作品放大')
 screen.style.cssText='display:block;width:100%;height:100%;touch-action:none;outline:none;cursor:grab'
 host.replaceChildren(screen)
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(65,1,.05,46)
 scene.background=new T.Color(0xf3eee3)
 const low=matchMedia('(max-width:760px)').matches||navigator.hardwareConcurrency<6
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,low?1.15:1.6))
 const light=new T.HemisphereLight(0xfffaf0,0xe1d5bf,2.02)
 scene.add(light)
 const sun=new T.DirectionalLight(0xfffcf2,1.22);sun.position.set(-5,9,6);scene.add(sun)
 const hit=[],arts=[],textures=new Set(),materials=new Set(),shapes=new Set(),meshes=[]
 function material(opt,lit=false){
  const m=lit?new T.MeshLambertMaterial(opt):new T.MeshBasicMaterial(opt);materials.add(m);if(opt.map)textures.add(opt.map);return m
 }
 const mats=new Map()
 function solid(color){if(!mats.has(color))mats.set(color,material({color},true));return mats.get(color)}
 const plane=new T.PlaneGeometry(1,1),cube=new T.BoxGeometry(1,1,1);shapes.add(plane);shapes.add(cube)
 function part(parent,geo,mat,x,y,z,w,h,d=1){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);meshes.push(m);return m
 }
 function box(p,c,x,y,z,w,h,d){return part(p,cube,c.isMaterial?c:solid(c),x,y,z,w,h,d)}
 function picture(p,tex,x,y,z,w,h,transparent=false){
  return part(p,plane,material({map:tex,transparent,depthWrite:!transparent}),x,y,z,w,h)
 }
 const oak=paper(1024,1024,(g,w,h)=>{
  for(let i=0;i<40;i++){
   const y=i*26;g.fillStyle=['#c9b396','#d9c6a9','#d3bea2','#d9c3a5','#d2bda0'][i*3%5];g.fillRect(0,y,w,26)
   g.fillStyle='#66513038';g.fillRect(0,y,w,1.5)
   for(let k=0;k<6;k++)g.fillRect(187*k+(127*i)%180,y,1,26)
   g.fillStyle='#94734819';for(let k=0;k<9;k++)g.fillRect((i*k*379)%900,y+(k*13)%26,190,1)
  }
  const v=g.createRadialGradient(512,512,240,512,512,680);v.addColorStop(0,'#ffffff22');v.addColorStop(1,'#4125093d');g.fillStyle=v;g.fillRect(0,0,w,h)
 })
 const wash=paper(256,256,g=>{
   const v=g.createRadialGradient(128,90,28,128,90,180);v.addColorStop(0,'#fffdf3');v.addColorStop(.75,'#e7e3d8');v.addColorStop(1,'#c9c2b2');g.fillStyle=v;g.fillRect(0,0,256,256)
 })
 const shade=paper(64,64,g=>{let t=g.createLinearGradient(0,0,0,64);t.addColorStop(0,'#2a170500');t.addColorStop(1,'#2a170539');g.fillStyle=t;g.fillRect(0,0,64,64)})
 function frame(group,x,r,j){
  const item=rooms[r-1].works[j],ratio=clamp((item?.width||4)/(item?.height||3),.55,2.2)
  const w=Math.min(2.65,1.94*ratio),h=w/ratio
  const p=new T.Group();p.position.set(x,1.76,.02);group.add(p)
  box(p,0x493727,0,0,.045,w+.28,h+.28,.095)
  box(p,0xfffdf6,0,0,.1,w+.22,h+.22,.025)
  const base=graphic(r,j)
  const art=picture(p,base,0,0,.118,w,h)
  art.userData={kind:'art',r,j};hit.push(art)
  const second=item?.taken?.slice(0,10)||'空间示意'
  picture(p,word(item?.sha?(item.caption||'常设作品'):artNames[(r-1)*6+j],second),0,-h/2-.43,.045,.98,.35,true)
  if(item?.sha)arts.push({art,item,base,r})
 }
 const loader=new T.TextureLoader()
 let current=0,alive=true
 const pending=[]
 function arrange(room){
  for(const a of arts){
   const need=(room===0?a.j===0||a.art.userData.j<2:a.r===room)
   a.needed=need
   if(!need&&a.tex){a.art.material.map=a.base;a.tex.dispose();a.tex=null}
   if(need&&!a.tex&&!a.loading&&!pending.includes(a))pending.push(a)
  }
 }
 let fetching=0
 function stream(){
  while(fetching<3&&pending.length){
   const a=pending.shift()
   if(!a.needed||a.tex||a.loading)continue
   a.loading=true;fetching++
   loader.load(ctx.img(a.item.sha),tex=>{
    fetching--;a.loading=false
    if(!alive||!a.needed){tex.dispose();return}
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
    a.tex=tex;a.art.material.map=tex;dirty=true
   },undefined,()=>{fetching--;a.loading=false})
  }
 }
 for(let r=0;r<5;r++){
  const zone=new T.Group();scene.add(zone);zone.position.set(zones[r][0],0,zones[r][1])
  const floor=picture(zone,oak,0,0,0,10,10);floor.rotation.x=-Math.PI/2;floor.userData.kind='floor';hit.push(floor)
  box(zone,0xe0dfd7,0,4.24,0,10.1,.12,10.1)
  const sky=material({color:0xfffef8})
  box(zone,0xc3bfb4,0,4.13,0,5.6,.11,4.7)
  box(zone,sky,0,4.059,0,5.34,.06,4.44)
  for(const x of [-1.34,0,1.34])box(zone,0xebe8dc,x,4.01,0,.049,.12,4.42)
  if(r){
    box(zone,0x78563c,0,.49,0,2.7,.1,.69)
    for(const x of [-1.1,1.1])box(zone,0x473d32,x,.23,0,.12,.46,.54)
  }else{
    const rug=picture(zone,word('拾 光','私人记忆博物馆','#4a5247',true),0,.012,0,3.35,.82,true)
    rug.rotation.x=-Math.PI/2
  }
  let j=0
  for(let k=0;k<4;k++){
   const wall=new T.Group();zone.add(wall);wall.rotation.y=-k*Math.PI/2
   wall.position.set(4.94*Math.sin(k*Math.PI/2),0,-4.94*Math.cos(k*Math.PI/2))
   const door=r===0||k===(r+1)%4
   function panel(x,y,w,h){
    box(wall,0xe7e3d9,x,y,-.045,w,h,.085)
    picture(wall,wash,x,y,.004,w,h)
    if(y<2.12){
     box(wall,0x856d53,x,.079,.014,w,.158,.042)
     picture(wall,shade,x,.315,.008,w,.63,true)
    }
   }
   if(door){
    for(const sign of [-1,1]){
     panel(3.21*sign,2.1,3.58,4.2)
     box(wall,0x7b593c,sign*1.425,1.51,.018,.12,3.04,.19)
    }
    panel(0,3.56,2.85,1.28)
    box(wall,0x7b593c,0,2.97,.018,2.97,.13,.19)
    const room=rooms[k],sign=picture(wall,word(r?'中央门厅':room.title,r?'拾光':room.subtitle,palette[r?0:k+1],true),0,3.56,.025,3.8,.79,true)
    sign.userData={kind:'portal',r:r?0:k+1};hit.push(sign)
    if(!r){
     const hint=picture(wall,word(room.lines[0],room.lines[1],palette[k+1],true),-3.2,1.72,.045,2.85,.82,true)
     hint.userData=sign.userData;hit.push(hint)
     box(wall,palette[k+1],3.3,1.65,.045,1.56,2.15,.08)
     const art=picture(wall,graphic(k+1,1),3.3,1.65,.096,1.39,1.98)
     art.userData=sign.userData;hit.push(art)
    }
   }else{
    panel(0,2.1,10,4.2)
    for(const x of [-2.24,2.24])frame(wall,x,r,j++)
   }
  }
 }
 let angle=0,pitch=0,goal=null,drag=null,dirty=true,moved=0,frameID=0,keys=new Set(),last=0,total=0,count=0,fps=0
 const ray=new T.Raycaster(),pointer=new T.Vector2()
 function zoneAt(x,z){return z< -5?1:x>5?2:z>5?3:x< -5?4:0}
 function inside(x,z){
  return zones.some(([a,b],r)=>Math.abs(x-a)<4.61&&Math.abs(z-b)<4.61&&(!r||Math.abs(x-a)>1.57||Math.abs(z-b)>.61))
   ||(Math.abs(x)<1.15&&Math.abs(Math.abs(z)-5)<.5)||(Math.abs(z)<1.15&&Math.abs(Math.abs(x)-5)<.5)
 }
 function pos(){return {r:current,x:cam.position.x,z:cam.position.z,angle,pitch}}
 function jump(r,saved){
  goal=null;r=clamp(r|0,0,4)
  const [x,z]=zones[r]
  angle=-(Math.max(r,1)-1)*Math.PI/2;pitch=0
  cam.position.set(x*.73,1.6,z*.73+(r===0?2.6:0))
  if(saved&&inside(saved.x,saved.z)&&Number.isFinite(saved.angle)){
    cam.position.set(saved.x,1.6,saved.z);angle=saved.angle;pitch=saved.pitch||0;r=zoneAt(saved.x,saved.z)
  }
  current=r;arrange(r);dirty=true;onroom(r)
 }
 function see(j){
  if(!current)jump(1)
  const p=hit.find(o=>o.userData.r===current&&o.userData.j===j)
  if(!p)return
  const loc=p.getWorldPosition(new T.Vector3()),norm=p.getWorldDirection(new T.Vector3())
  cam.position.copy(loc).addScaledVector(norm,2.95);cam.position.y=1.6
  angle=Math.atan2(norm.x,norm.z);pitch=.05;goal=null;dirty=true
 }
 function pick(e){
  let rect=screen.getBoundingClientRect()
  pointer.x=((e.clientX-rect.left)/rect.width)*2-1;pointer.y=1-((e.clientY-rect.top)/rect.height)*2
  ray.setFromCamera(pointer,cam)
  const p=ray.intersectObjects(hit,false).find(x=>x.distance<11&&(x.object.userData.kind!=='art'||x.object.userData.r===current))
  if(!p)return
  const d=p.object.userData
  if(d.kind==='art')open(d.r,d.j)
  if(d.kind==='portal')jump(d.r)
  if(d.kind==='floor'&&inside(p.point.x,p.point.z))goal=p.point
 }
 const abort=new AbortController()
 const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:abort.signal})
 listen(screen,'pointerdown',e=>{screen.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];moved=0;goal=null;screen.focus({preventScroll:true})})
 listen(screen,'pointermove',e=>{if(!drag)return
   let dx=e.clientX-drag[0],dy=e.clientY-drag[1]
   moved+=Math.abs(dx)+Math.abs(dy);angle-=dx*.005;pitch=clamp(pitch-dy*.004,-.82,.72);drag=[e.clientX,e.clientY];dirty=true})
 listen(screen,'pointerup',e=>{if(drag&&moved<6)pick(e);drag=null})
 listen(screen,'pointercancel',()=>drag=null)
 listen(screen,'keydown',e=>{if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);goal=null;e.preventDefault()}})
 listen(window,'keyup',e=>keys.delete(e.code))
 listen(window,'blur',()=>keys.clear())
 listen(screen,'blur',()=>keys.clear())
 const resize=new ResizeObserver(()=>{
   cam.aspect=host.clientWidth/Math.max(1,host.clientHeight);cam.updateProjectionMatrix()
   renderer.setSize(host.clientWidth,host.clientHeight,false);dirty=true})
 resize.observe(host)
 function run(t){
  if(!alive)return
  frameID=requestAnimationFrame(run)
  const dt=Math.min(.05,(t-last)/1000);last=t
  stream()
  if(!dirty&&!goal&&!keys.size)return
  const has=(...ks)=>ks.some(k=>keys.has(k))?1:0
  angle+=dt*1.65*(has('ArrowLeft')-has('ArrowRight'))
  let f=has('KeyW','ArrowUp')-has('KeyS','ArrowDown'),s=has('KeyD')-has('KeyA')
  let dx=-Math.sin(angle)*f+Math.cos(angle)*s,dz=-Math.cos(angle)*f-Math.sin(angle)*s
  const p=cam.position
  if(goal){
   dx=goal.x-p.x;dz=goal.z-p.z
   const l=Math.hypot(dx,dz)
   if(l<.08){goal=null;dx=dz=0}else{dx/=l;dz/=l}
  }
  const ox=p.x,oz=p.z,v=dt*2.2/Math.max(1,Math.hypot(dx,dz))
  if(inside(p.x+dx*v,p.z))p.x+=dx*v
  if(inside(p.x,p.z+dz*v))p.z+=dz*v
  if(goal&&ox===p.x&&oz===p.z)goal=null
  const r=zoneAt(p.x,p.z)
  if(r!==current){current=r;arrange(r);onroom(r)}
  cam.rotation.set(pitch,angle,0,'YXZ');renderer.render(scene,cam)
  dirty=false
  if(dt<.05){total+=dt;count++;if(count>=15){fps=Math.round(count/total);count=0;total=0}}
 }
 jump(initial);frameID=requestAnimationFrame(run)
 return {jump,see,pos,control(k,down){if(down){keys.add(k);goal=null}else keys.delete(k)},stats(){return {fps,textures:renderer.info.memory.textures}},dispose(){
  alive=false;abort.abort();resize.disconnect();cancelAnimationFrame(frameID)
  for(const a of arts)a.tex?.dispose()
  for(const x of [...textures,...materials,...shapes])x.dispose()
  renderer.dispose();renderer.forceContextLoss();screen.remove()
 }}
}



