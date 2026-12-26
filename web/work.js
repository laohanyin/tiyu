
const room=document.createElement('div')
room.id='work'
app.after(room)
const navIcons=['house','layers','square-x','star','messages-square','sparkles','clock']
state.groups??=['基础医学','临床医学','考研复习']
state.folders??={}
let chapterRanges=[],selectedFolder='',draftGroup='',draftIndex=0
let materialPage=1,materialScale=1,reviewPage=1,reviewScale=1
let builder=null,activeMode=0,checkedDrafts=new Set(),reviewNotice=''
let aiOpen=false,aiBusy=false,aiDrafts={},pendingModel=''
const aiPrompts=[
 ['逐项分析','逐项分析这道题'],
 ['解释专业名词','请提取本题解析中的专业名词，按“名词、通俗解释、在本题中的作用”逐条说明，英文缩写请附全称。若没有解析，请先说明，再从题干和选项中提取。若尚未作答，请不要透露答案。'],
 ['记忆口诀','给我一个记忆口诀'],
 ['相似题','出一道相似题考我']
]
let middleTab='explain',peekPins=false,qSlot=0,ansSlot=0,activeOrder=null,activeOrderQ=null,requeued=new Set()
const aiScrollPos=new Map()
const kinds=['单选','多选','判断']
const hasArt=window.tiyuMedia?.has('0.png')&&!document.documentElement.hasAttribute('data-plain')
document.documentElement.toggleAttribute('data-art',!!hasArt)
const artLogo=()=>!hasArt?icon('book-open',28):'<span class="art logo"></span>'
function book(b,i){
 const parts=(b?.name||['学习资料','示例题库'][i]).split(' · ')
 const title=parts.length>1?parts[1]:parts[0]
 return `<span class="miniCover" aria-hidden="true"><b>${esc(title.slice(0,8))}</b>${icon('activity',22)}<em>题 屿</em></span>`
}
function leaveWork(){
 savePractice()
 closeGroupMenu()
 room.replaceChildren()
 document.body.classList.remove('working','practicing')
 document.title='题屿 · 自习室'
 builder=null
}
function work(tab,title,body){
 savePractice()
 closeGroupMenu()
 if(dialog.open)dialog.close()
 document.body.classList.remove('practicing')
 document.body.classList.add('working')
 document.title='题屿 · '+title
 const nav=menus.map((p,i)=>btn(p,icon(navIcons[i],20)+(i?titles[i]:'学习工作台'),tab===p?'active':'')).join('')
 room.innerHTML=`<div class="rail">
 <button class="workLogo" data-do="home" aria-label="题屿，返回自习室">${artLogo()}题屿</button>
 <div class="orn"></div>${btn('new',icon('plus',20)+'新建题库','wGold')}
 <div class="railNav">${nav}</div>
 <div class="folders"><div class="orn"></div><div class="wRow">题库分组${ib('addFolder','plus','新建分组',17)}</div>
 <div class="folderItems">${folderButtons(tab==='banks'?selectedFolder:'')}</div></div>
 <div class="railFoot">${btn('api',icon('code-xml',20)+'API 配置')+btn('theme',icon('settings',20)+'系统设置')}
 ${btn('profile','<span class="art avatar"></span>本地用户'+icon('chevron-right',14))}</div></div>
 <div class="workBody"><div class="workBar"><h1>${icon(tab==='new'?'folder-plus':navIcons[menus.indexOf(tab)]||'book-open',28)}${esc(title)}</h1>
 <div class="wTools">${tab==='new'?'':btn('lookup',icon('search',17)+'搜索题库、题目','wSearch')}
 ${musicButton()}<button class="apiBadge" data-do="api"><i></i>${chatConfig()?'模型设置':'API 配置'}</button>
 ${ib('logs','history','练习记录',20)}${ib('home','x','返回自习室',19)}</div></div>
 <div class="workInner">${body}</div></div>`
 refresh()
 window.scrollTo(0,0)
}
function library(tab,folder=''){
 if(tab==='studio')return openStudio()
 selectedFolder=folder
 const mistakes=tab==='errors'
 const isUngrouped=folder==='__ungrouped__'
 const activeErrors=lib.questions.filter(q=>q.last===0)
 const everErrors=lib.questions.filter(q=>q.errs>0&&q.last!==0)
 const list=lib.questions.filter(q=>mistakes?q.last===0:q.star)
 const banks=lib.banks.filter(b=>!folder||(isUngrouped?!state.folders[b.id]:state.folders[b.id]===folder))
 if(tab==='banks'){
  const ungroupedCount=lib.banks.filter(b=>!state.folders[b.id]).length
  const pills=[
   btn('folderAll',`全部 <small>${lib.banks.length}</small>`,'folderPill'+(!folder?' active':'')),
   ...state.groups.map((g,i)=>{
    const cnt=lib.banks.filter(b=>state.folders[b.id]===g).length
    return btn('folder:'+i,`${esc(g)} <small>${cnt}</small>`,'folderPill'+(folder===g?' active':''))
   }),
   btn('folderUngrouped',`未分组 <small>${ungroupedCount}</small>`,'folderPill'+(isUngrouped?' active':''))
  ].join('')
  const rows=banks.map((b,i)=>`<div class="bankTile"><button data-do="start:${b.id}">${book(b,i)}<span><strong>${esc(b.name)}</strong><small>${b.total} 题　·　已练 ${b.done} 题　${b.rate==null?'':(lib.questions.some(q=>q.bank===b.id&&isCard(q))?'自评掌握 ':'正确率 ')+b.rate+'%'}</small>${bar(Math.round(b.done*100/b.total))}</span>${icon('arrow-up-right',20)}</button>
  <div class="wRow"><select aria-label="题库分组" data-group="${b.id}"><option value="">未分组</option>${options(state.groups,state.folders[b.id])}</select>
  ${b.pdf?btn('reuse:'+b.id,'使用原资料出题'):''}${btn('start:'+b.id,b.done?'继续练习 →':'开始练习 →')}</div></div>`)
  const headingTitle=isUngrouped?'未分组':(folder||titles[menus.indexOf(tab)])
  return work(tab,headingTitle,`<div class="folderBar" role="tablist" aria-label="题库分类筛选">${pills}</div>
  <div class="wRow wSub"><span>${banks.length} 个题库</span>${btn('upload',icon('upload',16)+'导入 PDF','wGold')}</div>
  <div class="bankGrid">${rows.join('')||'<p>这里还没有题库</p>'}</div>`)
 }
 if(tab==='notes'){
  const noteQs=lib.questions.filter(q=>(lib.pins?.[q.id]?.length||0)>0||(lib.chats?.[q.id]?.length||0)>0)
  noteQs.sort((a,b)=>(lib.pins?.[b.id]?.length||0)-(lib.pins?.[a.id]?.length||0)||(lib.chats?.[b.id]?.length||0)-(lib.chats?.[a.id]?.length||0))
  const rows=noteQs.map(q=>{
   const ps=lib.pins?.[q.id]||[],cs=lib.chats?.[q.id]||[]
   const snippet=stripMd(ps[0]?.content||cs.at(-1)?.content||'').slice(0,110)
   const badges=[ps.length?`<span class="noteBadge pin">已固定 ${ps.length} 条</span>`:'',cs.length?`<span class="noteBadge">对话 ${cs.length} 条</span>`:''].join('')
   return btn('singleAi:'+q.id,`<div class="noteRowMain"><strong>${esc(q.stem)}</strong><p>${esc(snippet)}</p></div><div class="noteMeta"><span>${badges}</span><small>${esc(nameOf(q))}</small></div>`,'wList noteRow')
  })
  return work(tab,titles[menus.indexOf(tab)],`<div class="wRow wSub"><span>共 ${noteQs.length} 道题有 AI 问答或固定解析</span></div>
  <div class="wPane notesList">${rows.join('')||'<p>还没有 AI 问答或固定解析记录</p>'}</div>`)
 }
 let rows
 if(tab==='logs')rows=lib.logs.map(log=>btn('single:'+log.q,`<span>${esc(question(log.q).stem)}</span><small>${log.correct?'✓':'×'} ${esc(isCard(question(log.q))?ratings[log.correct?0:1]:log.choice)} · ${new Date(log.at.replace(' ','T')+'Z').toLocaleString()}</small>`,'wList'))
 else rows=list.map(q=>btn('single:'+q.id,`<span>${esc(q.stem)}</span><small>${esc(nameOf(q))}</small>`,'wList'))
 const markedList=tab==='stars'?lib.questions.filter(q=>q.mark):[]
 const extra=mistakes&&everErrors.length?`<div class="wRow wSub errorSectionHead"><span>曾答错 · 巩固复习（${everErrors.length} 题）</span>${btn('batch:everErrors','练习全部','wLine')}</div><div class="wPane">${everErrors.map(q=>btn('single:'+q.id,`<span>${esc(q.stem)}</span><small>曾错 ${q.errs} 次 · ${esc(nameOf(q))}</small>`,'wList')).join('')}</div>`:(tab==='stars'&&markedList.length?`<div class="wRow wSub errorSectionHead"><span>已标记题目（${markedList.length} 题）</span>${btn('batch:marks','标记练习','wLine')}</div><div class="wPane">${markedList.map(q=>btn('single:'+q.id,`<span>${esc(q.stem)}</span><small>⚑ ${esc(nameOf(q))}</small>`,'wList')).join('')}</div>`:'')
 work(tab,folder||titles[menus.indexOf(tab)],`<div class="wRow wSub"><span>${tab==='logs'?'最近 200 次作答':mistakes?'当前错题 '+activeErrors.length+' 道（答对后自动移出）':'已收藏 '+rows.length+' 道题'}</span>
 ${tab!=='logs'&&list.length?btn('batch:'+tab,'练习全部','wGold'):''}</div>
 <div class="wPane">${rows.join('')||'<p>这里还没有记录</p>'}</div>${extra}`)
}
function settings(){
 show('自定义模型 API',`<div class="wRow">接口类型 <small>本次会话有效</small></div>
 <div class="types">${btn('openai','OpenAI')+btn('custom','自定义兼容接口')}</div>
 <div class="wRow">接口地址 · Base URL <span>${btn('deepseek','DeepSeek')+btn('ollama','Ollama')}</span></div>
 ${field('endpoint','',model.url,'text','aria-label="接口地址"')}
 <div class="wRow">API Key <small>本地服务可留空</small></div>
 <div class="keyRow">${field('token','',model.key,'password','autocomplete="off" aria-label="API Key"')+btn('probe','测试连接')}</div>
 <div class="types">${field('model','出题模型',model.model)+field('verify','校验模型',model.verify||'','text','placeholder="可选，同一接口"')}</div>
 <div class="wRow"><small>测试会调用模型，密钥刷新后清除</small>${btn('apply','应用配置 →','accent')}</div>`)
 const mark=()=>dialog.querySelectorAll('.types button').forEach((el,i)=>el.classList.toggle('chosen',i===($('#endpoint').value.startsWith('https://api.openai.com/')?0:1)))
 $('#endpoint').oninput=mark
 mark()
}
function config(){
 const cfg={url:$('#endpoint').value.trim(),key:$('#token').value.trim(),model:$('#model').value.trim(),verify:$('#verify').value.trim()}
 if(!cfg.model||!cfg.url)throw Error('请填写地址和模型名')
 if(!/^https:\/\//i.test(cfg.url)&&!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?(\/|$)/i.test(cfg.url))throw Error('请使用 HTTPS 或本地接口')
 return cfg
}
function wTitle(symbol,title,extra=''){
 return `<div class="wTitle">${icon(symbol,22)}${title}<i></i>${extra}</div>`
}
function pageControls(review=false){
 const key=review?'proof':'material'
 return `<div class="paging">${ib(key+':-1','chevron-left','上一页',16)}<span id="${key}Number"></span>${ib(key+':1','chevron-right','下一页',16)}<i></i>${ib(key+'Zoom:-1','zoom-out','缩小',17)}<span id="${key}Scale"></span>${ib(key+'Zoom:1','zoom-in','放大',17)}</div>`
}
async function drawPage(proof=false){
 if(!pdf)return
 const key=proof?'proof':'material'
 const n=proof?reviewPage:materialPage,scale=proof?reviewScale:materialScale
 const box=$('#'+key+'Page')
 if(!box)return
 $('#'+key+'Number').textContent=n+' / '+pdf.numPages
 $('#'+key+'Scale').textContent=Math.round(scale*100)+'%'
 const holder=document.createElement('div')
 holder.className='pdfSheet'
 holder.style.width=scale*100+'%'
 if(!proof)holder.style.height=scale*100+'%'
 box.replaceChildren(holder)
 const q=proof?draft[draftIndex]:null
 await preview(pdf,{page:n,quote:q&&n===q.page?q.quote:''},holder)
}
async function chapters(doc){
 const toc=await doc.getOutline().catch(()=>null)
 let rows=[]
 for(const entry of (toc||[]).slice(0,120)){
  try{
   const dest=typeof entry.dest==='string'?await doc.getDestination(entry.dest):entry.dest
   const start=typeof dest[0]==='number'?dest[0]+1:await doc.getPageIndex(dest[0])+1
   if(start>0&&start<=doc.numPages&&start>(rows.at(-1)?.start||0))rows.push({start,title:entry.title})
  }catch{}
 }
 if(rows.length<2){
   rows=[]
   if(doc.numPages<=60){
     for(let n=1;n<=doc.numPages;n++){
       if(pdf!==doc)return []
       const {text}=await pageData(doc,n)
       const heading=text.split('\n').find(s=>/^第[一二三四五六七八九十百\d]+[章节]/.test(s.trim()))
       if(heading)rows.push({start:n,title:heading.trim().slice(0,45)})
     }
   }
   if(rows.length<2){
     rows=[]
     const step=doc.numPages<=12?1:Math.max(5,Math.ceil(doc.numPages/30))
     for(let n=1;n<=doc.numPages;n+=step)rows.push({start:n,title:step===1?'第 '+n+' 页':'页码分段 '+(rows.length+1)})
   }
 }
 if(rows[0]?.start>1)rows.unshift({start:1,title:'前言与目录'})
 return rows.map((r,i)=>({...r,end:(rows[i+1]?.start||doc.numPages+1)-1}))
}
function quantities(){
 const inputs=[...room.querySelectorAll('[data-count]')]
 return inputs.map((el,i)=>$('#type'+i).checked?Number(el.value):0)
}
function plan(){
 if(!$('#hint'))return
 const ai=activeMode===2||activeMode===4
 const extraction=activeMode===0||activeMode===1
 room.querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('picked',+el.dataset.mode===(activeMode===1?0:activeMode)))
 $('#extractOptions').hidden=!extraction
 $('#generation').hidden=!ai
 $('#localInfo').hidden=ai
 $('#localInfo').textContent=activeMode===3?'从编号标题提取背诵卡，保留原页供翻看和自评。':activeMode===1?'由所选模型识别原题并保留出处。':'识别带有 A. B. 等选项及答案的原题。每题用数字编号。'
 $('#total').textContent='共 '+quantities().reduce((s,v)=>s+v,0)+' 题'
 $('#hint').textContent=activeMode===0||activeMode===3?'本地解析 · 不调用模型':'发送所选文字至 '+model.url+' · '+model.model
 $('#verifyFlag').disabled=!model.verify||!ai
 if($('#verifyFlag').disabled)$('#verifyFlag').checked=false
 $('#verifyFlag').parentNode.title=model.verify?'调用校验模型，会产生额外费用':'请先在 API 配置中填写校验模型'
 $('#goLabel').textContent=ai?'开始生成':'预览题目'
 if(ai&&$('#verifyFlag').checked)$('#hint').textContent+=' · 另调用校验模型'

}


async function create(f=null,sample=false){
 if(f&&f.size>100*1024*1024)throw Error('PDF 不能超过 100 MB')
 let doc=null
 if(f){
   show('正在打开 PDF','<p>在浏览器内读取文档…</p>')
   const pending=$('#issue')
   try{doc=await openPDF(await f.arrayBuffer())}catch{throw Error('无法打开文件，请选择未加密的 PDF')}
   if(!dialog.open||!pending.isConnected){doc.destroy();return}
 }
 file=f;draft=[];pdf?.destroy();pdf=doc
 materialPage=1;materialScale=1;chapterRanges=[];builder=null
 activeMode=sample?0:mode?2:0
 const sources=lib.banks.filter(b=>b.pdf)
 const reuse=sources.length?`<select id="reusePdf" aria-label="从题库选择原资料"><option value="">从题库选择原资料</option>${sources.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>`:''
 const modes=['原题提取','智能出题','混合模式',...(f?['背诵卡']:[])]
 work('new','新建题库',`<div class="wTwin build">
 <section class="wPane material">${wTitle('book-open','资料管理',(f?btn('manual','粘贴文字','wLine'):'')+btn('upload',f?'更换 PDF':'＋ 添加资料','wLine'))}
 <div class="fileBar">${icon('file-text',23)}<span>${esc(f?.name||(sample?'示例题目':'文字资料'))}</span>${icon('circle-check',17)}</div>
 ${f?`<div id="materialPage"></div>${pageControls()}
 <div class="wRow range">${field('from','起始页',1,'number','min="1"')+field('to','结束页',Math.min(pdf.numPages,100),'number','min="1"')}</div>
 ${wTitle('layers','<span id="sectionLabel">选择章节</span>','<small id="chapterCount">按页码范围</small>')}<div id="toc">正在读取目录…</div>`:
 `<textarea id="manual" rows="10" aria-label="文字资料" placeholder="粘贴资料，或将 PDF 拖到此处&#10;&#10;${esc(example)}">${sample?esc(example):''}</textarea>
 <div class="wRow">${btn('sample','填入示例','wLine')}${reuse}</div>`}</section>
 <section class="wPane generate">${wTitle('settings','生成设置')}
 <div class="duo">${field('bankName','题库名称',f?f.name.replace(/\.pdf$/i,''):sample?'入门练习':'我的题库','text','maxlength="120"')}
 <label>所属分组<select id="group"><option value="">未分组</option>${options(state.groups,selectedFolder||state.groups[0])}</select></label></div>
 <div class="wTitle">生成模式<i></i></div>
 <div class="modeTabs">${modes.map((s,i)=>`<button data-mode="${[0,2,4,3][i]}"><u></u>${s}</button>`).join('')}</div>
 <div id="extractOptions" class="wRow"><label><input type="checkbox" id="aiRead"> 使用 AI 提取原题</label>${btn('setup','模型设置','wLine')}</div>
 <p id="localInfo"></p>
 <div id="generation">
 <div class="wTitle">题型与数量<i></i><small id="total"></small></div>
 ${kinds.map((s,i)=>`<div class="wRow kindRow"><label><input type="checkbox" id="type${i}" ${i?'':'checked'}>${s}题</label>
 <div class="counter">${btn('minus:'+i,'−')}<input type="number" aria-label="${s}题数量" data-count="${i}" min="1" max="30" value="${i?2:5}">${btn('plus:'+i,'＋')}</div></div>`).join('')}
 <div class="wTitle">难度分布<i></i><select id="level" aria-label="难度分布"><option>均衡</option><option>基础</option><option>适中</option><option>困难</option></select></div>
 <div class="bands"><i></i><i></i><i></i></div>
 <div class="dist"><span>简单 30%</span><span>中等 50%</span><span>困难 20%</span></div>
 <div class="wRow flags"><label><input id="detailFlag" type="checkbox" checked>详细解析</label><label><input type="checkbox" checked disabled>保留出处</label><label><input id="verifyFlag" type="checkbox">答案校验</label></div>
 <details><summary>高级设置</summary><textarea id="request" rows="2" maxlength="500" placeholder="补充出题要求"></textarea>${btn('setup','配置模型','wLine')}</details></div>
 <div class="wRow run"><small id="hint"></small>${btn('prepare','<span id="goLabel"></span>'+icon('arrow-right',17),'wGold')}</div>
 <p class="problem" role="alert"></p></section></div>`)
 plan()
 if(!f)return
 const toc=$('#toc')
 await drawPage()
 chapterRanges=await chapters(doc)
 if(!toc.isConnected)return
 if(chapterRanges.every(r=>r.title.startsWith('第 ')||r.title.startsWith('页码分段')))$('#sectionLabel').textContent='选择页码'
 toc.innerHTML=chapterRanges.map((r,i)=>`<label><input type="checkbox" data-chapter="${i}"><span>${esc(r.title)}</span><small>${r.start===r.end?r.start:r.start+' – '+r.end}</small></label>`).join('')
}
function chosenPages(){
 const selected=[...room.querySelectorAll('[data-chapter]:checked')].map(x=>chapterRanges[+x.dataset.chapter])
 const ranges=selected.length?selected:[{start:+$('#from').value,end:+$('#to').value}]
 const ids=[]
 for(const {start,end} of ranges){
   if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>pdf.numPages||ids.length+end-start>=100)throw Error('请选择有效页码，单次不超过 100 页')
   for(let i=start;i<=end;i++)ids.push(i)
 }
 return ids
}
async function prepare(){
 const hint=$('#hint'),pages={},method=activeMode
 const ai=method===2||method===4
 const counts=quantities(),total=counts.reduce((s,v)=>s+v,0)
 draftName=$('#bankName').value.trim();draftGroup=$('#group').value
 if(!draftName)throw Error('请填写题库名称')
 if(ai&&(!total||total>30||counts.some(x=>x<0||!Number.isInteger(x))))throw Error('总题量须在 1 至 30 题之间')
 if([1,2,4].includes(method)&&(!model.model||(model.url.startsWith('https://api.deepseek.com')&&!model.key)))return settings()
 if(file){
  for(const i of chosenPages()){
   if(!hint.isConnected)return
   hint.textContent='本地读取第 '+i+' 页'
   pages[i]=(await pageData(pdf,i)).text
  }
 }else pages[1]=$('#manual').value
 if(!hint.isConnected)return
 if(!Object.values(pages).join('').trim())throw Error('请先粘贴文字或选择 PDF。扫描件需先做 OCR。')
 const output=[]
 let rejected=0
 if(method===3)output.push(...cardDrafts(pages))
 if([0,1,4].includes(method)){
   hint.textContent='正在提取原题…'
   const r=await api('prepare',{pages,mode:method===1?'extract':'local',config:method===1?model:null})
   output.push(...r.questions);rejected+=r.rejected||0
 }
 if(ai){
  for(const [i,count] of counts.entries()){
   if(!count)continue
   if(!hint.isConnected)return
   hint.textContent='正在生成'+kinds[i]+'题…'
   const lvl=$('#level').value
   const res=await api('prepare',{pages,mode:'generate',config:model,count,kind:kinds[i],level:lvl==='均衡'?'适中':lvl,
    balanced:lvl==='均衡',detail:$('#detailFlag').checked,request:$('#request').value.trim(),verifier:$('#verifyFlag').checked?model.verify:''})
   output.push(...res.questions);rejected+=res.rejected||0
  }
 }
 if(!hint.isConnected)return
 plan()
 if(!output.length){
   if(!method&&file&&cardDrafts(pages).length){activeMode=3;plan();throw Error('没有找到选择题。已切换背诵卡，请再次预览。')}
   throw Error('没有可入库的题目，请检查原文或调整生成模式。')
 }
 draft=Array.from(new Map(output.map(q=>[q.stem,q])).values()).slice(0,500)
 checkedDrafts.clear();reviewNotice=rejected?'已过滤 '+rejected+' 题':''
 builder=$('.build')
 review(0)
}
function review(i,editing=false){
 draftIndex=i
 const q=draft[i],card=isCard(q)
 reviewPage=q.page;reviewScale=1
 work('banks','题库校对',`<div class="wRow wSub"><div>${ib('builder','arrow-left','返回生成设置',20)}　${esc(draftName)}</div><div>${reviewNotice}　${draft.length-checkedDrafts.size} 题待确认　${btn('commit',icon('upload',17)+'确认入库','wGold')}</div></div>
 <div class="wTwin proof"><section class="wPane">
 <div class="wRow proofTop"><span>${icon('file-text',20)} ${esc(file?.name||'原文资料')}</span>${file?pageControls(true):''}</div>
 <div id="proofPage">${file?'':esc($('#manual')?.value||builder?.querySelector('#manual')?.value||q.quote)}</div></section>
 <section class="wPane proofRight">
 ${wTitle('list-checks','题目校对',`<div class="paging">${ib('review:'+Math.max(0,i-1),'chevron-left','上一题',17)} ${i+1} / ${draft.length} ${ib('review:'+Math.min(draft.length-1,i+1),'chevron-right','下一题',17)}</div>`)}
 <div class="tags"><span>${card?'背诵卡':q.answer.length>1?'多选题':q.options.join()==='正确,错误'?'判断题':'单选题'}</span><span>第 ${q.page} 页</span><span>${checkedDrafts.has(i)?'已确认':'待校对'}</span></div>
 ${editing?`<label>题干<textarea id="stem" data-index="${i}">${esc(q.stem)}</textarea></label>
 ${card?'':`<label>选项（每行一个）<textarea id="opts" rows="4">${esc(q.options.join('\n'))}</textarea></label>${field('key','答案',q.answer)}`}
 <label>${card?'笔记':'答案解析'}<textarea id="explain">${esc(q.explanation)}</textarea></label>`:
 `<h2>${esc(q.stem)}</h2>${card?'':q.options.map((o,j)=>btn('correct:'+j,letters[j]+'　'+esc(o)+(q.answer.includes(letters[j])?icon('check',19):''),'proofOption '+(q.answer.includes(letters[j])?'correct':''))).join('')}
 <h3>${icon('circle-check',18)} ${card?'自评背诵':'正确答案　'+q.answer}</h3><h3>${icon('notebook-text',18)} ${card?'笔记':'答案解析'}</h3><div class="ansText md">${renderMd(q.explanation||'暂无补充说明')}</div>`}
 <blockquote>原文出处　${esc(q.quote)}</blockquote>
 <div class="wRow proofActions">${btn(editing?'saveEdit':'edit',icon('pencil',16)+(editing?'保存修改':'编辑'),'wLine')}
 ${draft.length>1?btn('discard:'+i,'移除本题','wLine'):''}
 ${btn('approve',i+1<draft.length?'通过并下一题 →':'确认本题','wGold')}</div><p class="problem" role="alert"></p></section></div>`)
 if(file)drawPage(true).catch(fail)
}


function workError(err){
 const problem=room.querySelector('.problem')
 if(!problem||dialog.open)return false
 problem.textContent=err.message
 problem.scrollIntoView({block:'nearest'})
 return true
}
room.addEventListener('click',e=>{
 const target=e.target.closest('[data-mode]')
 if(!target)return
 activeMode=+target.dataset.mode
 if(activeMode===0&&$('#aiRead').checked)activeMode=1
 plan()
})
room.addEventListener('change',e=>{
 const t=e.target
 if(t.id==='reusePdf'&&t.value)action('reuse',Number(t.value)).catch(fail)
 if(t.dataset.group){state.folders[t.dataset.group]=t.value;saveFolders();library('banks',selectedFolder)}
 if(!$('#hint'))return
 if(t.id==='aiRead')activeMode=t.checked?1:0
 if(t.id==='level'){
   const values=t.value==='均衡'?[30,50,20]:['基础','适中','困难'].map(x=>x===t.value?100:0)
   values.forEach((v,i)=>{room.querySelectorAll('.bands i')[i].style.width=v+'%';room.querySelectorAll('.dist span')[i].textContent=['简单','中等','困难'][i]+' '+v+'%'})
 }
 if(t.matches('#from,#to'))room.querySelectorAll('[data-chapter]').forEach(v=>v.checked=false)
 if(t.matches('[data-chapter],#from,#to')){
   const picked=room.querySelectorAll('[data-chapter]:checked').length
   $('#chapterCount').textContent=picked?'已选 '+picked+' 段':'按页码范围'
   if(t.checked||t.id==='from'){
     materialPage=t.checked?chapterRanges[t.dataset.chapter].start:Math.max(1,Math.min(pdf.numPages,+t.value||1))
     drawPage().catch(fail)
   }
 }
 plan()
})
function saveDraft(){
 if($('#stem'))readEdit()
}
async function workspaceAction(act,n){
 switch(act){
 case 'folder':return library('banks',state.groups[n])
 case 'addFolder':return groupForm(-1)
 case 'saveFolder':return changeGroup(+dialog.querySelector('#folderName').dataset.index)
 case 'removeGroup':return changeGroup(n,true)
 case 'reuse':{
   const b=bank(n)
   const blob=await api('pdf/'+n)
   return create(new File([blob],b.name.split(' · ')[0]+'.pdf',{type:'application/pdf'}))
 }
 case 'material':case 'proof':case 'proofZoom':case 'materialZoom':{
   const proof=act.startsWith('proof')
   const scale=x=>Math.min(2.5,Math.max(.5,x+n*.25))
   const page=x=>Math.min(pdf.numPages,Math.max(1,x+n))
   if(act==='proof')reviewPage=page(reviewPage)
   if(act==='material')materialPage=page(materialPage)
   if(act==='proofZoom')reviewScale=scale(reviewScale)
   if(act==='materialZoom')materialScale=scale(materialScale)
   return drawPage(proof)
 }
 case 'minus':case 'plus':{
   const el=room.querySelector('[data-count="'+n+'"]')
   el.value=Math.min(30,Math.max(1,+el.value+(act==='plus'?1:-1)))
   $('#type'+n).checked=true;return plan()
 }
 case 'builder':
   work('new','新建题库','')
   $('.workInner').append(builder)
   plan();return
 case 'correct':{
   const q=draft[draftIndex],l=letters[n]
   q.answer=q.answer.length===1?l:q.answer.includes(l)?q.answer.replace(l,''):[...q.answer,l].sort().join('')
   checkedDrafts.delete(draftIndex)
   return review(draftIndex)
 }
 case 'edit':return review(draftIndex,true)
 case 'saveEdit':saveDraft();checkedDrafts.delete(draftIndex);return review(draftIndex)
 case 'approve':saveDraft();checkedDrafts.add(draftIndex);return review(Math.min(draftIndex+1,draft.length-1))
 }
}


const options=(values,current)=>values.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('')

let studyPage=0,studyScale=1
async function studyPageView(q,n){
 const box=$('#readingPage')
 if(!box)return
 if(!bank(q.bank).pdf){box.textContent=q.quote;return}
 const doc=await loadReference(q)
 if(!box.isConnected)return
 studyPage=Math.max(1,Math.min(doc.numPages,n))
 $('#readerNav').innerHTML=`${ib('reader:-1','chevron-left','上一页',17)}${studyPage} / ${doc.numPages}${ib('reader:1','chevron-right','下一页',17)}<i></i>${ib('readerScale:-1','zoom-out','缩小',16)}${Math.round(studyScale*100)}%${ib('readerScale:1','zoom-in','放大',16)}`
 const holder=document.createElement('div')
 holder.className='pdfSheet'
 holder.style.width=studyScale>1?studyScale*100+'%':''
 box.classList.toggle('zoomed',studyScale>1)
 box.replaceChildren(holder)
 await preview(doc,{page:studyPage,quote:studyPage===q.page?q.quote:''},holder)
}
function findPinForMsg(q,idx){
 const chats=lib.chats?.[q.id]||[],pins=lib.pins?.[q.id]||[]
 const m=chats[idx]
 if(!m||m.role!=='assistant')return null
 const ask=idx>0&&chats[idx-1].role==='user'?chats[idx-1].content:''
 return pins.find(p=>p.content===m.content&&p.ask===ask)||null
}
function pinsHTML(q){
 const pins=lib.pins?.[q.id]||[]
 if(!pins.length)return ''
 return `<div class="aiPins">${pins.map((p,i)=>`<div class="aiPinCard"><div class="pinHead"><b>${icon('pin',15)} AI 补充 · ${i+1}</b>${btn('unpin:'+p.id,'取消固定','pinBtn saved')}</div>${p.ask?`<div class="noteQ">${esc(p.ask)}</div>`:''}${pinInk.html(q,p)}${p.option_order?`<details><summary>提问时的选项顺序</summary><div>${esc(p.option_order)}</div></details>`:''}<small>AI 生成，仅供复习</small></div>`).join('')}</div>`
}
function shuffleArr(a){
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function getOrder(q){
 if(activeOrder&&activeOrderQ===q.id&&activeOrder.length===q.options.length)return activeOrder
 const arr=q.options.map((_,i)=>i)
 if(state.mix&&!isCard(q)&&!q.options.some(t=>/以上|下列各项/.test(t)))shuffleArr(arr)
 activeOrder=arr
 activeOrderQ=q.id
 return arr
}
function isShuffled(order){return order.some((v,i)=>v!==i)}
function formatChoiceDisp(rawChoice,order,q){
 if(!rawChoice||rawChoice==='不会')return '不会'
 return [...rawChoice].map(ch=>{
  const origIdx=letters.indexOf(ch)
  const dispIdx=order.indexOf(origIdx)
  return dispIdx>=0?letters[dispIdx]:ch
 }).sort().join('')
}
function paginateBox(box,n=0){
 if(!box)return
 const flow=box.querySelector('.sheetFlow'),nav=box.querySelector('.qPaging')
 if(!flow||!nav||!flow.clientWidth)return
 const vp=flow.parentElement
 const countPages=()=>Math.max(1,Math.round(flow.scrollWidth/Math.max(1,vp.getBoundingClientRect().width)))
 nav.hidden=true
 let total=countPages()
 if(total>1){
  nav.hidden=false
  total=countPages()
 }
 const index=Math.max(0,Math.min(n,total-1))
 if(box.classList.contains('qPanel'))qSlot=index
 if(box.classList.contains('ansPanel'))ansSlot=index
 flow.style.transform=`translateX(${-100*index}%)`
 flow.dataset.index=String(index)
 nav.innerHTML=`<button type="button" ${index?'':'disabled'}>‹ 上页</button><span>${index+1} / ${total}</span><button type="button" ${index===total-1?'disabled':''}>下页 ›</button>`
 nav.firstElementChild.onclick=()=>paginateBox(box,index-1)
 nav.lastElementChild.onclick=()=>paginateBox(box,index+1)
 const vpLeft=vp.getBoundingClientRect().left
 const vpWidth=vp.clientWidth
 for(const el of flow.querySelectorAll('button,a,summary')){
  const left=el.getBoundingClientRect().left-vpLeft
  el.tabIndex=left>=-1&&left<vpWidth-1?0:-1
 }
}
function jumpToPin(last=false){
 if(middleTab!=='explain'){middleTab='explain';peekPins=true;practice()}
 const panel=room.querySelector('.ansPanel')
 if(!panel)return
 const pins=panel.querySelectorAll('.aiPinCard')
 const el=last?pins[pins.length-1]:pins[0]
 if(el)el.scrollIntoView({behavior:'smooth',block:'start'})
}
function updateMarkButtons(qid,val){
 document.querySelectorAll(`[data-do="mark"],[data-do="mark:${qid}"]`).forEach(el=>{
  el.classList.toggle('marked',!!val)
  el.setAttribute('aria-pressed',val?'true':'false')
  el.textContent=val?'⚑ 已标记':'⚐ 标记'
 })
}
function updateStarButtons(qid,val){
 document.querySelectorAll('.shiyiGrid [data-do="star"]').forEach(el=>{
  el.classList.toggle('starred',!!val)
  el.setAttribute('aria-pressed',val?'true':'false')
  el.textContent=val?'★ 已收藏':'☆ 收藏'
 })
}
window.addEventListener('resize',()=>{
 if(!document.body.classList.contains('practicing'))return
 const qPanel=room.querySelector('.shiyiGrid .qPanel')
 const flow=qPanel?.querySelector('.sheetFlow')
 if(qPanel&&flow)paginateBox(qPanel,Number(flow.dataset.index||0))
})
function aiPaneHTML(q){
 const chats=lib.chats?.[q.id]||[]
 const ready=Boolean(chatConfig()||lib.ai_ready)
 const bubbles=chats.length?chats.map((m,idx)=>{
  if(m.role==='user')return `<div class="aiBubble mine"><small>我</small><div class="md">${renderMd(m.content)}</div></div>`
  const pinned=Boolean(findPinForMsg(q,idx))
  return `<div class="aiBubble"><div class="pinHead"><small>${esc(m.model||"AI 助手")}</small>${btn('pinMsg:'+idx,pinned?'已固定 · 取消':'固定到解析','pinBtn'+(pinned?' saved':''))}</div><div class="md">${renderMd(m.content)}</div></div>`
 }).join(''):`<div class="aiEmpty"><b>这道题，哪里没想通？</b><p>可以问某个选项为什么错，也可以让 AI 出一道相似题，回复可一键固定到解析。</p></div>`
 return `<section class="wPane aiPanel">
 <div class="wRow aiHead"><span>${icon('sparkles',17)} AI 问答</span><div><small class="aiStatus${ready?' ok':''}"><i></i>${ready?'就绪':'未配置'}</small>${chats.length?btn('clearAi','清空','qMiniBtn'):''}${btn('toggleAi','关闭','qMiniBtn aiCloseBtn')}</div></div>
 <div class="aiBody">
  <div class="aiMessages" id="aiMessages" tabindex="0" aria-label="AI 对话记录" aria-live="polite">${bubbles}${aiBusy?`<div class="aiBubble"><small>${esc(pendingModel)}</small><div>正在思考…</div></div>`:''}</div>
 </div>
 <div class="aiFoot">
  <div class="aiSuggestions">${aiPrompts.map(([label],i)=>btn('suggestAi:'+i,label,'aiChip')).join('')}</div>
  <div class="aiCompose"><textarea id="aiInput" rows="2" maxlength="2500" placeholder="针对本题提问… Enter 发送" ${aiBusy?'disabled':''}></textarea>${btn('sendAi',aiBusy?'发送中':'发送','wGold')}</div>
  <div class="aiCost">发送时附本题与解析 · 仅供学习</div>
 </div></section>`
}
function renderAnswered(q){
 const grid=room.querySelector('.shiyiGrid')
 if(!grid){practice();return}
 const card=isCard(q),hasPdf=Boolean(bank(q.bank)?.pdf)
 const order=getOrder(q),shuffled=isShuffled(order)
 const pinList=lib.pins?.[q.id]||[]
 const dispAns=card?ratings[0]:formatChoiceDisp(q.answer,order,q)
 const dispAnsText=!card&&q.answer.length===1?' · '+esc(q.options[letters.indexOf(q.answer)]||''):''
 const dispPick=!card?formatChoiceDisp(choice,order,q):''

 // 1. Top title remaining count & progress bar
 const titleSmall=room.querySelector('.qTopTitle small')
 if(titleSmall)titleSmall.textContent=`第 ${pos+1} / ${queue.length} 题 · 剩余 ${Math.max(0,queue.length-pos-1)}`
 const progBar=room.querySelector('.qProgress i')
 if(progBar)progBar.style.width=`${Math.round((pos+1)/queue.length*100)}%`

 // 2. Enable ‹ 上一题 button
 const backBtn=grid.querySelector('.qCardTop .backBtn')
 if(backBtn)backBtn.disabled=!backSteps.length

 // 3. Update option buttons in-place (zero layout shift!)
 if(!card){
  grid.querySelectorAll('.qPanel .qOpt').forEach(btnEl=>{
   const j=Number(btnEl.dataset.do.split(':')[1])
   const origL=letters[order[j]]
   btnEl.disabled=true
   btnEl.classList.remove('selected','good','bad')
   if(q.answer.includes(origL))btnEl.classList.add('good')
   else if(choice!=='不会'&&choice.includes(origL))btnEl.classList.add('bad')
  })
 }else{
  const recallP=grid.querySelector('.cardRecall p')
  if(recallP)recallP.textContent='核对原页或解析后，请评估自己的掌握程度。'
 }

 // 4. Update bottom actions bar
 const acts=grid.querySelector('.qActions')
 if(acts){
  const leftHint=`${hasPdf?btn('toggleSource',middleTab==='source'?'看解析':'原页对照','qLinkBtn'):''}${btn('openExplanation','看解析','qSecBtn mobileOnly')}`
  const rightBtns=`${result===true&&!requeued.has(q.id)?btn('hard','不熟，再练','qSecBtn'):''}${btn('advance',!nextSteps.length&&pos===queue.length-1?'完成练习 →':'下一题 →','wGold')}`
  acts.innerHTML=`<div class="qActLeft">${leftHint}</div><div class="qActRight">${rightBtns}</div>`
 }

 // 5. Update middle answer panel (leaving .aiPanel completely untouched!)
 const ansPanel=grid.querySelector('.ansPanel')
 if(ansPanel){
  const topHtml=`<div class="ansTop">${btn('backToQuestion','‹ 题目','qMiniBtn mobileOnly')}<div class="ansTabs">${btn('middleTab:explain','答案解析','ansTab'+(middleTab==='explain'?' active':''))}${hasPdf?btn('middleTab:source','原页对照','ansTab'+(middleTab==='source'?' active':'')):''}</div>${pinList.length&&middleTab==='explain'?pinInk.toolbar()+btn('jumpPin','已固定 '+pinList.length,'pinChip'):''}</div>`
  let bodyHtml
  if(middleTab==='source'&&hasPdf){
   bodyHtml=`<div class="ansSourceBar"><div id="readerNav" class="paging"></div></div><div id="readingPage" class="qReadingPage">正在读取原文…</div>`
  }else{
   const fb=`<div class="qFeedback ${result?'good':'bad'}"><b>${card?ratings[result?0:1]:(result?'答对了':'再记一次')+'　参考答案 '+esc(dispAns)+dispAnsText}</b><div class="small">${!card&&choice==='不会'?'标记为不会　':(!card?'你的选择 '+esc(dispPick)+'　':'')}${shuffled?'（原卷 '+esc(q.answer)+'）　':''}${!result&&!card?'本轮稍后重练':''}</div></div>`
   bodyHtml=`${fb}<div class="ansScroll" tabindex="0"><h3>${card?'原文提示':'答案解析'}</h3><div class="ansText md">${renderMd(q.explanation||(card?'图表和续文可切换到「原页对照」查看。':'暂无解析'))}</div><details class="ansQuote"><summary>原文出处</summary><div>${esc(q.quote)}</div></details>${pinsHTML(q)}</div>`
  }
  ansPanel.innerHTML=topHtml+bodyHtml
  if(middleTab==='source'&&hasPdf){
   studyPageView(q,q.page).catch(fail)
  }
 }
}
function practice(){
 closeGroupMenu()
 if(dialog.open)dialog.close()
 const q=queue[pos]
 if(!q)return library('banks',selectedFolder)
 const done=result!==null,card=isCard(q),hasPdf=Boolean(bank(q.bank)?.pdf)
 const order=getOrder(q),shuffled=isShuffled(order)
 const pinList=lib.pins?.[q.id]||[]
 const isMulti=!card&&q.answer.length>1
 const tag=card?'背诵卡 · 自评':isMulti?'多选题':q.options.join()==='正确,错误'?'判断题':'单选题'
 const pastCount=backSteps.length
 const dispAns=card?ratings[0]:formatChoiceDisp(q.answer,order,q)
 const dispAnsText=!card&&q.answer.length===1?' · '+esc(q.options[letters.indexOf(q.answer)]||''):''
 const dispPick=done&&!card?formatChoiceDisp(choice,order,q):''
 const revealed=done||(card&&showing)||peekPins

 document.body.classList.add('working','practicing')
 document.title='题屿 · 刷题'

 const optionsHtml=card
  ? `<div class="cardRecall"><strong>自主回忆</strong><p>${showing?'核对原页或解析后，请评估自己的掌握程度。':'先尝试回忆本题核心要点，再点击下方「翻看原页」自评。'}</p></div>`
  : order.map((origIdx,j)=>{
     const origL=letters[origIdx]
     const cls=done
      ?(q.answer.includes(origL)?'good':(choice!=='不会'&&choice.includes(origL)?'bad':''))
      :(choice.includes(origL)?'selected':'')
     return `<button type="button" ${done?'disabled':''} class="qOpt ${cls}" data-do="pick:${j}"><span>${letters[j]}</span><em>${esc(q.options[origIdx])}</em></button>`
    }).join('')

 const leftHint=done
  ? `${hasPdf?btn('toggleSource',middleTab==='source'?'看解析':'原页对照','qLinkBtn'):''}${btn('openExplanation','看解析','qSecBtn mobileOnly')}`
  : card
   ? `<small>自评背诵 · ← 回看</small>${hasPdf?btn('toggleSource',middleTab==='source'?'看解析':'原页对照','qLinkBtn'):''}`
   : `<small>${isMulti?'多选题 · 选完提交':(shuffled?'选项已打乱':'按 A–'+letters[q.options.length-1]+' 选择')+' · ← 回看'}</small>${hasPdf?btn('middleTab:source','原页','qLinkBtn'):''}`

 const rightBtns=done
  ? `${result===true&&!requeued.has(q.id)?btn('hard','不熟，再练','qSecBtn'):''}${btn('advance',!nextSteps.length&&pos===queue.length-1?'完成练习 →':'下一题 →','wGold')}`
  : card
   ? (showing?`${btn('rate:1',ratings[1],'qSecBtn')}${btn('rate:0',ratings[0],'wGold')}`:btn('reveal','翻看原页','wGold'))
   : (isMulti?`${btn('giveUp','不会，查看答案','qSecBtn')}${btn('submit','提交答案 →','wGold')}`:btn('giveUp','不会，查看答案','qSecBtn'))

 let ansBodyHtml
 if(middleTab==='source'&&hasPdf){
  ansBodyHtml=`<div class="ansSourceBar"><div id="readerNav" class="paging"></div></div><div id="readingPage" class="qReadingPage">正在读取原文…</div>`
 }else if(!revealed){
  ansBodyHtml=`<div class="ansWaiting"><h3>答案解析</h3><p>作答后，在这里查看参考答案、解题思路与原页出处。</p>${pinList.length?btn('peekPins','本题已有 '+pinList.length+' 条固定 AI 补充 · 点击查看','qSecBtn'):''}</div>`
 }else{
  const fb=done
   ? `<div class="qFeedback ${result?'good':'bad'}"><b>${card?ratings[result?0:1]:(result?'答对了':'再记一次')+'　参考答案 '+esc(dispAns)+dispAnsText}</b><div class="small">${!card&&choice==='不会'?'标记为不会　':(!card?'你的选择 '+esc(dispPick)+'　':'')}${shuffled?'（原卷 '+esc(q.answer)+'）　':''}${!result&&!card?'本轮稍后重练':''}</div></div>`
   : ''
  ansBodyHtml=`${fb}<div class="ansScroll" tabindex="0"><h3>${card?'原文提示':'答案解析'}</h3><div class="ansText md">${renderMd(q.explanation||(card?'图表和续文可切换到「原页对照」查看。':'暂无解析'))}</div><details class="ansQuote"><summary>原文出处</summary><div>${esc(q.quote)}</div></details>${pinsHTML(q)}</div>`
 }

 const reading=middleTab==='source'||peekPins||room.querySelector('.shiyiGrid.reading')&&room.querySelector('.quizShell')?.dataset.question===String(q.id)
 const gridClasses='shiyiGrid'+(aiOpen?' chatOpen':'')+(reading?' reading':'')
 room.innerHTML=`<div class="quizShell" data-question="${q.id}">
  <div class="quizTop">
   <div class="qTopLeft">${btn('exitPractice',icon('chevron-left',16)+'返回题库','qTopBtn')}${btn('toggleMix',icon('shuffle',14)+(state.mix?'选项乱序: 开':'选项乱序: 关'),'qTopBtn'+(state.mix?' on':''))}</div>
   <div class="qTopTitle"><strong>${esc(nameOf(q))}</strong><small>第 ${pos+1} / ${queue.length} 题 · 剩余 ${Math.max(0,queue.length-pos-(done?1:0))}</small></div>
   <div class="qTopRight">${btn('pickCard',icon('list',15)+'目录','qTopBtn')}${musicButton()}${btn('api',icon('sliders-horizontal',15)+'API','qTopBtn')}${ib('home','x','返回自习室',17)}</div>
  </div>
  <div class="qProgress"><i style="width:${Math.round((pos+(done?1:0))/queue.length*100)}%"></i></div>
  <div class="${gridClasses}">
   <section class="wPane qPanel">
    <div class="qCardTop">
     <button type="button" class="qMiniBtn backBtn" ${pastCount?'':'disabled'} data-do="showPast">‹ 上一题</button>
     <span class="qMeta">${tag} · 第 ${q.page} 页${shuffled?' · 已打乱':''}</span>
     <div class="qFlagRow">${btn('toggleAi','问 AI','qMiniBtn askMobile')}<button type="button" class="qMiniBtn flagBtn${q.mark?' marked':''}" aria-pressed="${q.mark?'true':'false'}" data-do="mark">${q.mark?'⚑ 已标记':'⚐ 标记'}</button><button type="button" class="qMiniBtn starBtn${q.star?' starred':''}" aria-pressed="${q.star?'true':'false'}" data-do="star">${q.star?'★ 已收藏':'☆ 收藏'}</button></div>
    </div>
    <div class="qViewport"><div class="sheetFlow"><h2 class="qStem">${esc(q.stem)}</h2>${optionsHtml}</div></div>
    <div class="qPaging" hidden></div>
    <div class="qActions"><div class="qActLeft">${leftHint}</div><div class="qActRight">${!done&&nextSteps.length?btn('advance','下一题 →','qSecBtn'):''}${rightBtns}</div></div>
    <p class="problem" role="alert"></p>
   </section>
   <section class="wPane ansPanel" aria-live="polite">
    <div class="ansTop">${btn('backToQuestion','‹ 题目','qMiniBtn mobileOnly')}
     <div class="ansTabs">${btn('middleTab:explain','答案解析','ansTab'+(middleTab==='explain'?' active':''))}${hasPdf?btn('middleTab:source','原页对照','ansTab'+(middleTab==='source'?' active':'')):''}</div>
     ${pinList.length&&revealed&&middleTab==='explain'?pinInk.toolbar()+btn('jumpPin','已固定 '+pinList.length,'pinChip'):''}
    </div>
    ${ansBodyHtml}
   </section>
   ${aiPaneHTML(q)}
  </div>
 </div>`
 refresh()

 const qPanel=room.querySelector('.qPanel')
 if(qPanel)paginateBox(qPanel,qSlot)

 const input=$('#aiInput'),box=$('#aiMessages')
 if(input){
  input.value=aiDrafts[q.id]||''
  input.oninput=()=>aiDrafts[q.id]=input.value
  input.onkeydown=e=>{
   e.stopPropagation()
   if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
    e.preventDefault()
    if(!aiBusy)action('sendAi').catch(fail)
   }
  }
 }
 if(box){
  const chats=lib.chats?.[q.id]||[]
  const saved=aiScrollPos.get(q.id)
  if(saved&&saved.len===chats.length)box.scrollTop=saved.top
  else box.scrollTop=box.scrollHeight
  box.onscroll=()=>{
   if(box.isConnected&&box.clientHeight){
    aiScrollPos.set(q.id,{top:box.scrollTop,len:chats.length})
   }
  }
 }
 if(middleTab==='source'&&hasPdf)studyPageView(q,q.page).catch(fail)
}


function folderButtons(active){
 return state.groups.map((g,i)=>`<button data-do="folder:${i}" aria-haspopup="menu" class="${active===g?'active':''}">${icon('folder',18)}${esc(g)}</button>`).join('')
}
function groupForm(i){
 show(i<0?'添加题库分组':'重命名分组',
   field('folderName','分组名称',state.groups[i]||'','text','data-index="'+i+'" maxlength="40"')+
   '<div class="actions">'+btn('close','取消')+btn('saveFolder','保存','accent')+'</div>')
 const input=$('#folderName')
 input.select()
 input.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();dialog.querySelector('[data-do=saveFolder]').click()}
 }
}
function refreshGroups(oldName,newName){
 const mapped=g=>oldName!==undefined&&g===oldName?newName:g
 selectedFolder=mapped(selectedFolder)
 draftGroup=mapped(draftGroup)
 for(const [id,g] of Object.entries(state.folders))state.folders[id]=mapped(g)
 saveFolders()
 if(room.querySelector('.bankGrid'))return library('banks',selectedFolder)
 const items=room.querySelector('.folderItems')
 if(items)items.innerHTML=folderButtons('')
 for(const select of new Set([$('#group'),builder?.querySelector('#group')])){
   if(!select)continue
   const value=oldName===undefined&&newName?newName:mapped(select.value)
   select.replaceChildren(new Option('未分组',''),...state.groups.map(g=>new Option(g,g)))
   select.value=value
 }
 refresh()
}
function changeGroup(i,remove=false){
 const old=state.groups[i]
 const name=remove?'':$('#folderName').value.trim()
 if(!remove&&(!name||name==='未分组'||state.groups.some((g,j)=>j!==i&&g===name)))throw Error('请输入非空且不重复的分组名称，“未分组”为保留名称。')
 if(remove)state.groups.splice(i,1)
 else if(i<0)state.groups.push(name)
 else state.groups[i]=name
 dialog.close()
 refreshGroups(old,name)
 toast(remove?'分组已删除，题库已保留':i<0?'已添加分组':'已保存分组名称')
}

const groupMenu=document.createElement('div')
groupMenu.id='groupMenu'
groupMenu.popover='auto'
groupMenu.setAttribute('role','menu')
document.body.append(groupMenu)
let groupAnchor
function closeGroupMenu(){
 if(groupMenu.matches(':popover-open'))groupMenu.hidePopover()
}
function openGroupMenu(anchor,x,y){
 closeGroupMenu()
 groupAnchor=anchor
 const i=Number(anchor.dataset.do.split(':')[1]),name=state.groups[i]
 const count=lib.banks.filter(b=>state.folders[b.id]===name).length
 groupMenu.setAttribute('aria-label',name+'的分组操作')
 const item=(cmd,glyph,label,disabled=false)=>`<button type="button" role="menuitem" data-command="${cmd}" ${disabled?'disabled':''}>${icon(glyph,16)}${label}</button>`
 groupMenu.innerHTML=`<div class="groupLabel"><span>${esc(name)}</span><small>${count} 个题库</small></div>`+
   item('create','folder-plus','在此分组新建题库')+item('rename','pencil','重命名分组')+'<hr>'+
   item('up','arrow-up','上移',i===0)+item('down','arrow-down','下移',i===state.groups.length-1)+'<hr>'+
   item('delete','trash-2','删除分组')
 refresh()
 groupMenu.showPopover()
 const edge=8
 groupMenu.style.left=Math.max(edge,Math.min(x,innerWidth-groupMenu.offsetWidth-edge))+'px'
 groupMenu.style.top=Math.max(edge,Math.min(y,innerHeight-groupMenu.offsetHeight-edge))+'px'
 groupMenu.querySelector('button').focus({preventScroll:true})
 groupMenu.onclick=e=>{
   const cmd=e.target.closest('button')?.dataset.command
   if(!cmd)return
   closeGroupMenu()
   if(cmd==='rename')return groupForm(i)
   if(cmd==='delete')return show('删除分组',`<p>确定删除「${esc(name)}」吗？分组内的 ${count} 个题库将移到「未分组」，题目和练习记录都会保留。</p><div class="actions">${btn('close','取消')}${btn('removeGroup:'+i,'确认删除','accent')}</div>`)
   if(cmd==='create'){
     selectedFolder=name
     return create().catch(fail)
   }
   const next=i+(cmd==='up'?-1:1)
   state.groups.splice(next,0,...state.groups.splice(i,1))
   refreshGroups()
   room.querySelector('[data-do="folder:'+next+'"]')?.focus()
 }
}
room.addEventListener('contextmenu',e=>{
 const anchor=e.target.closest('.folderItems button')
 if(!anchor)return
 e.preventDefault()
 const r=anchor.getBoundingClientRect()
 openGroupMenu(anchor,e.clientX||r.right,e.clientY||r.top)
})
room.addEventListener('keydown',e=>{
 const anchor=e.target.closest('.folderItems button')
 if(!anchor||!(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')))return
 e.preventDefault()
 const r=anchor.getBoundingClientRect()
 openGroupMenu(anchor,r.right,r.top)
})
groupMenu.onkeydown=e=>{
 if(e.key==='Escape'||e.key==='Tab'){
   closeGroupMenu()
   if(e.key==='Escape'){e.preventDefault();groupAnchor?.focus()}
   return
 }
 if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
 e.preventDefault()
 const list=[...groupMenu.querySelectorAll('button:enabled')]
 const next=list.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)
 list[e.key==='Home'?0:e.key==='End'?list.length-1:(next+list.length)%list.length].focus()
}
window.addEventListener('resize',closeGroupMenu)
document.addEventListener('scroll',e=>{if(e.target!==groupMenu)closeGroupMenu()},true)
