
const menus=['home','banks','errors','stars','studio','notes','logs'],titles=['自习室','我的题库','错题本','我的收藏','AI 工作台','AI 笔记','练习记录']
const state=JSON.parse(localStorage.getItem('tiyu-local')||'{"theme":"snow","motion":true}')
state.mix??=false
let mode=1,toastTimer,lib={banks:[],questions:[],logs:[],groups:null,folders:{},chats:{},pins:{},ai_ready:false},draft=[],file=null,pdf=null,queue=[],pos=0,choice='',result=null,draftName=''
let model={url:'https://api.deepseek.com',key:'',model:'deepseek-flash'}
function chatConfig(){
 if(!model.model)return null
 const host=new URL(model.url).hostname
 return !model.key&&host==='api.deepseek.com'?null:model
}
const save=()=>localStorage.setItem('tiyu-local',JSON.stringify(state))
const saveFolders=()=>{save();return api('folders',{groups:state.groups,folders:state.folders}).catch(()=>{})}
const question=id=>lib.questions.find(x=>x.id===id)
const bank=id=>lib.banks.find(x=>x.id===id)
const nameOf=q=>bank(q.bank).name
const letters='ABCDEFGH'
const example=`1. 下列哪一项是时间单位？
A. 米
B. 秒
C. 克
答案：B
解析：秒是时间单位。

2. 以下哪些是偶数？
A. 2
B. 3
C. 4
答案：AC`
async function api(path,data){
 const form=data instanceof FormData
 const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'X-Tiyu':'local',...(!form&&data?{'Content-Type':'application/json'}:{})},body:form?data:JSON.stringify(data)})
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(typeof e.detail==='string'?e.detail:'请检查输入、题量或本地服务')}
 return path.startsWith('pdf/')?r.arrayBuffer():r.json()
}
async function reload(){
 lib=await api('library')
 if(Array.isArray(lib.groups)&&lib.groups.length)state.groups=lib.groups
 if(lib.folders&&typeof lib.folders==='object')state.folders=lib.folders
 lib.chats??={}
 lib.pins??={}
 save()
}
function recent(){
 return [0,1].map(i=>{
 const b=lib.banks[i]
 if(!b)return `<button class="studyBook" data-do="${i?'sample':'upload'}">${book(null,i)}<span class="studyInfo"><strong>${i?'试用示例题':'导入第一份资料'}</strong><small>${i?'无需模型 · 2 道题':'选择可复制文字的 PDF'}</small></span></button>`
 const percent=Math.round(100*b.done/b.total)
 return `<button class="studyBook" data-do="start:${b.id}">${book(b,i)}<span class="studyInfo"><strong>${esc(b.name)}</strong><small>${b.total} 题 · ${b.rate==null?'尚未练习':(lib.questions.some(q=>q.bank===b.id&&isCard(q))?'自评掌握 ':'正确率 ')+b.rate+'%'}</small><span class="readLine">${bar(percent)}${percent}%</span></span>${icon("arrow-up-right",17)}</button>`
 }).join('')
}
function render(){
 leaveWork()
 dialog.close()
 app.innerHTML='<main class="home">'+home()+'</main>'
 updateFocus();refresh()
}
function show(title,content){
 modal(title,`<div class="desk">${content}<p id="issue" role="alert"></p></div>`)
 dialog.scrollTop=0
}
const field=(id,label,value='',type='text',attrs='')=>`<label>${label}<input id="${id}" type="${type}" value="${esc(value)}" ${attrs}></label>`
const select=(id,label,items)=>`<label>${label}<select id="${id}">${items.map(s=>`<option>${s}</option>`).join('')}</select></label>`
let pdfjs
async function openPDF(buffer){
 pdfjs??=await import('./pdfjs/pdf.min.mjs')
 pdfjs.GlobalWorkerOptions.workerSrc='/pdfjs/pdf.worker.min.mjs'
 return pdfjs.getDocument({data:buffer,cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs/standard_fonts/',isEvalSupported:false,useWasm:false}).promise
}
async function pageData(doc,n){
 const page=await doc.getPage(n),items=(await page.getTextContent()).items.filter(x=>x.str!=null)
 return {page,items,text:items.map(t=>t.str+(t.hasEOL?'\n':'')).join('')}
}
async function preview(doc,q,box=$('#sourceView')){
 if(!doc||!box)return
 const {page,items}=await pageData(doc,q.page)
 const vp=page.getViewport({scale:1.65}),canvas=document.createElement('canvas')
 canvas.width=vp.width;canvas.height=vp.height
 const ctx=canvas.getContext('2d')
 await page.render({canvasContext:ctx,viewport:vp}).promise
 const norm=s=>s.replace(/[\s\x00]/g,'')
 const at=norm(items.map(x=>x.str).join('')).indexOf(norm(q.quote))
 let index=0,first=null
 if(q.quote&&at>=0)for(const item of items){
   const next=index+norm(item.str).length
   if(next>at&&index<at+norm(q.quote).length&&item.str.trim()){
     const m=pdfjs.Util.transform(vp.transform,item.transform),h=Math.hypot(m[2],m[3])
     ctx.fillStyle='rgba(255,190,0,.34)';ctx.fillRect(m[4],m[5]-h,item.width*vp.scale,h*1.25)
     first??=m[5]-h
   }
   index=next
 }
 box.replaceChildren(canvas)
 const scroller=box.classList.contains('pdfSheet')?box.parentNode:box
 if(scroller)scroller.scrollTop=first==null?0:Math.max(0,first*canvas.clientWidth/canvas.width-60)
}
function readEdit(){
 const q=draft[+$('#stem').dataset.index]
 if(isCard(q)){
   if(!$('#stem').value.trim())throw Error('标题不能为空')
   q.stem=$('#stem').value.trim();q.explanation=$('#explain').value;return
 }
 const opts=$('#opts').value.split('\n').map(x=>x.trim()).filter(Boolean)
 const key=$('#key').value.trim().toUpperCase()
 if(!$('#stem').value.trim()||opts.length<2||opts.length>8||!key||[...key].some(x=>!letters.slice(0,opts.length).includes(x)))throw Error('请核对题干、选项和答案字母')
 Object.assign(q,{stem:$('#stem').value.trim(),options:opts,answer:key,explanation:$('#explain').value})
}

