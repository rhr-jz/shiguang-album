'use strict'
const entries=[...document.querySelectorAll('article')],q=document.querySelector('#search'),kind=document.querySelector('#kind')
const notice=document.querySelector('#notice'),dialog=document.querySelector('dialog'),field=dialog.querySelector('textarea')
let timer
function filter(){
 const query=q.value.trim().toLowerCase()
 for(const item of entries)item.hidden=!item.dataset.kind.includes(kind.value)||!item.innerText.toLowerCase().includes(query)
 const n=entries.filter(item=>!item.hidden).length
 document.querySelector('output').textContent=n+' 条'
 document.querySelector('#empty').hidden=n!==0
}
q.oninput=kind.onchange=filter
for(const item of entries){
 item.querySelector('button').onclick=async()=>{
   const text=document.querySelector('#intro').textContent+'\n\n'+item.querySelector('h2').textContent+'\n'+item.querySelector('p').textContent
   try{
     await navigator.clipboard.writeText(text)
     clearTimeout(timer);notice.textContent='已复制第 '+item.id.slice(1)+' 条和隐私约定'
     timer=setTimeout(()=>notice.textContent='',2500)
   }catch{
     field.value=text;dialog.showModal();field.focus();field.select()
   }
 }
}
function jump(){
 const article=entries.find(x=>'#'+x.id===location.hash)
 if(!article)return
 if(article.hidden){q.value='';kind.value='';filter()}
 article.scrollIntoView({block:'start'})
}
window.addEventListener('hashchange',jump)
document.fonts.ready.then(jump)
