let saveChain=Promise.resolve(),libraryDirty=false
function queuePersist(fn){
 saveChain=saveChain.then(fn).catch(err=>fail(err))
 return saveChain
}
async function flushLibrary(){
 await saveChain
 if(libraryDirty){libraryDirty=false;await reload()}
}
// 每次重练占用独立位置。目录跳转和插入重练题都不会改变已访问的记录。
let steps=[],backSteps=[],nextSteps=[]
function resetSteps(){
 steps=queue.map(()=>({}))
 backSteps=[];nextSteps=[];requeued.clear()
}
function scheduleRepeat(q){
 if(requeued.has(q.id))return
 const at=Math.min(pos+4,queue.length)
 queue.splice(at,0,q);steps.splice(at,0,{})
 requeued.add(q.id)
}
const progressKey='tiyu-practice-v1'
let canContinue=false
function saveStep(){
 Object.assign(steps[pos],{choice,result,showing,peekPins,middleTab,qSlot,ansSlot,order:getOrder(queue[pos]).slice()})
}
function savePractice(){
 if(!canContinue||!steps[pos]||!document.body.classList.contains('practicing'))return
 saveStep()
 const indices=new Map(steps.map((step,i)=>[step,i]))
 const snapshot={ids:queue.map(q=>q.id),pos,steps,back:backSteps.map(s=>indices.get(s)),
   next:nextSteps.map(s=>indices.get(s)),repeat:[...requeued],aiOpen}
 try{localStorage.setItem(progressKey,JSON.stringify(snapshot))}
 catch{toast('浏览器存储空间不足，练习进度未保存')}
}
window.addEventListener('pagehide',savePractice)
document.addEventListener('visibilitychange',()=>{if(document.hidden)savePractice()})
async function continueQuiz(){
 await flushLibrary()
 if(!lib.questions.length)await reload()
 let saved
 try{saved=JSON.parse(localStorage.getItem(progressKey))}catch{}
 const byId=new Map(lib.questions.map(q=>[q.id,q]))
 if(saved?.ids?.length&&saved.steps?.length===saved.ids.length&&saved.steps[saved.pos]&&
    saved.ids.every(id=>byId.has(id))&&[...saved.back,...saved.next].every(i=>saved.steps[i])){
   queue=saved.ids.map(id=>byId.get(id))
   steps=saved.steps
   backSteps=saved.back.map(i=>steps[i]);nextSteps=saved.next.map(i=>steps[i])
   requeued=new Set(saved.repeat);aiOpen=saved.aiOpen;canContinue=true
   return restoreStep(steps[saved.pos])
 }
 const last=byId.get(lib.logs?.[0]?.q)
 const remaining=last&&lib.questions.filter(q=>q.bank===last.bank&&q.last==null)
 if(remaining?.length)return start(remaining)
 toast('暂无未完成的练习，请选择题库')
 return library('banks')
}
function visitStep(target,direction){
 if(!target||target===steps[pos])return
 const current=steps[pos]
 saveStep()
 if(direction==='back')nextSteps.push(current)
 else backSteps.push(current)
 if(direction==='jump')nextSteps=[]
 return restoreStep(target)
}
function restoreStep(target){
 pos=steps.indexOf(target)
 choice=target.choice??'';result=target.result??null
 showing=target.showing??false;peekPins=target.peekPins??false
 middleTab=target.middleTab??'explain';qSlot=target.qSlot??0;ansSlot=target.ansSlot??0
 activeOrder=target.order??null;activeOrderQ=activeOrder?queue[pos].id:null
 return practice()
}
function start(list,openAi=null){
 canContinue=true
 showing=false;queue=list;pos=0;choice='';result=null
 peekPins=false;qSlot=0;ansSlot=0;activeOrder=null;activeOrderQ=null;resetSteps();middleTab='explain'
 aiOpen=Boolean(openAi)
 practice()
}
async function action(act,n,val){
 if(act==='home'){
   const returning=dialog.open||room.childElementCount>0
   leaveWork()
   if(dialog.open)dialog.close()
   window.scrollTo({top:0,behavior:'instant'})
   await saveChain;libraryDirty=false;await reload()
   if(!dialog.open){
     refreshShelf()
     toast(returning?'已返回自习室':'最近学习已刷新')
   }
   return
 }
 if(menus.includes(act)){await flushLibrary();return library(act)}
 switch(act){
 case 'bankSummary':return openBankSummary(n)
 case 'continueQuiz':return continueQuiz()
 case 'api':return settings()
 case 'setup':return settings()
 case 'custom':case 'openai':
   $('#endpoint').value=act==='openai'?'https://api.openai.com/v1':''
   $('#model').value='';$('#token').value='';$('#endpoint').oninput();$('#endpoint').focus();return
 case 'deepseek':case 'ollama':
   $('#endpoint').value=act==='deepseek'?'https://api.deepseek.com':'http://127.0.0.1:11434/v1'
   $('#model').value=act==='deepseek'?'deepseek-flash':''
   $('#token').value='';$('#issue').textContent='';$('#endpoint').oninput();return
 case 'probe':{
   const issue=$('#dialog #issue');issue.textContent='正在测试…'
   const res=await api('test',config())
   issue.textContent=res.ok?'已收到模型响应':'没有收到内容';return
 }
 case 'apply':{
    const cfg=config()
    model=cfg
    plan()
    if($('#verifyFlag'))$('#verifyFlag').checked=false
    const rows=[['接口地址',cfg.url],['出题模型',cfg.model],['校验模型',cfg.verify||'未启用']]
    if($('#bankName'))rows.push(['当前题库',$('#bankName').value],['生成模式',room.querySelector('.picked')?.textContent||''])
    show('配置预览','<div class="summaryRows">'+rows.map(([a,b])=>'<div class="wRow"><span>'+a+'</span><strong>'+esc(b)+'</strong></div>').join('')+'</div><div class="wRow"><small>仅本次会话有效，尚未生成题目</small>'+btn('close','完成 →','accent')+'</div>')
    return
 }
 case 'lookup':
   show('搜索题库和题目',field('query','关键词')+'<div id="hits"></div>')
   $('#query').oninput=e=>{
     const s=e.target.value.trim().toLowerCase()
     $('#hits').innerHTML=lib.questions.filter(q=>{
       const pinText=(lib.pins?.[q.id]||[]).map(p=>p.ask+p.content).join(' ')
       const chatText=(lib.chats?.[q.id]||[]).map(m=>m.content).join(' ')
       return (nameOf(q)+q.stem+pinText+chatText).toLowerCase().includes(s)
     }).slice(0,60).map(q=>btn('single:'+q.id,esc(q.stem),'entry')).join('')||'未找到题目'
   };$('#query').focus();return
 case 'new':{
   const original=lib.banks.find(b=>b.pdf)
   if(original&&!room.querySelector('.build'))return workspaceAction('reuse',original.id)
   return create()
 }
 case 'manual':return create()
 case 'reader':return studyPageView(queue[pos],studyPage+n)
 case 'readerScale':studyScale=Math.max(.5,Math.min(2.5,studyScale+n*.25));return studyPageView(queue[pos],studyPage)
 case 'sample':return create(null,true)
 case 'upload':upload.value='';upload.click();return
 case 'prepare':{
   const pane=room.querySelector('.generate')
   if(!pane||pane.inert)return
   pane.inert=true
   try{await prepare()}finally{pane.inert=false}
   return
 }
 case 'review':saveDraft();return review(n)
 case 'discard':checkedDrafts.clear();draft.splice(n,1);return review(Math.min(n,draft.length-1))
 case 'commit':{
   saveDraft()
   const form=new FormData()
   form.append('bank',JSON.stringify({name:draftName,questions:draft}))
   if(file)form.append('pdf',file)
   const b=await api('banks',form)
   state.folders[b.id]=draftGroup;saveFolders()
   await reload();render();start(lib.questions.filter(q=>q.bank===b.id));return
 }
 case 'folderAll':return library('banks','')
 case 'folderUngrouped':return library('banks','__ungrouped__')
 case 'batch':return start(lib.questions.filter(q=>val==='errors'?q.last===0:val==='everErrors'?q.errs>0:val==='marks'?q.mark:q.star))
 case 'single':return start([question(n)])
 case 'singleAi':{
   const q=question(n)
   if(!q)return
   showing=true;peekPins=true;middleTab='explain';qSlot=0;ansSlot=0;activeOrder=null;activeOrderQ=null
   canContinue=false;queue=[q];resetSteps();pos=0;choice='';result=null;aiOpen=true
   return practice()
 }
 case 'exitPractice':
   savePractice()
   document.body.classList.remove('practicing')
   await flushLibrary()
   return library('banks',selectedFolder)
 case 'toggleMix':
   state.mix=!state.mix;save();activeOrder=null;activeOrderQ=null;qSlot=0
   toast(state.mix?'已开启选项打乱':'已关闭选项打乱')
   return practice()
 case 'middleTab':
   middleTab=val;ansSlot=0
   if(val==='explain'&&result===null&&!isCard(queue[pos]))peekPins=peekPins||false
   return practice()
 case 'openExplanation':
   middleTab='explain';ansSlot=0
   practice()
   room.querySelector('.shiyiGrid')?.classList.add('reading')
   return
 case 'backToQuestion':
   room.querySelector('.shiyiGrid')?.classList.remove('reading')
   return
 case 'toggleSource':
   middleTab=middleTab==='source'?'explain':'source';ansSlot=0
   return practice()
 case 'peekPins':
   peekPins=true;middleTab='explain';ansSlot=0
   return practice()
 case 'jumpPin':
   return jumpToPin(false)
 case 'showPast':
   return visitStep(backSteps.pop(),'back')
 case 'toggleAi':{
   aiOpen=!aiOpen
   const grid=room.querySelector('.shiyiGrid')
   if(grid){
     grid.classList.toggle('chatOpen',aiOpen)
     if(aiOpen)$('#aiInput')?.focus({preventScroll:true})
     return
   }
   return practice()
 }
 case 'mark':{
   const q=(!Number.isNaN(n)&&question(n))||queue[pos]
   if(!q)return
   const nextVal=q.mark?0:1
   q.mark=nextVal
   if(question(q.id))question(q.id).mark=nextVal
   updateMarkButtons(q.id,nextVal)
   toast(nextVal?'已标记':'已取消标记')
   queuePersist(()=>api('mark/'+q.id,{}).catch(err=>{
     const prev=nextVal?0:1
     q.mark=prev
     if(question(q.id))question(q.id).mark=prev
     updateMarkButtons(q.id,prev)
     throw err
   }))
   return
 }
 case 'suggestAi':{
   const el=$('#aiInput'),q=queue[pos]
   if(!el||!q)return
   el.value=aiDrafts[q.id]=aiPrompts[n]?.[1]||''
   el.focus();return
 }
 case 'sendAi':{
   if(aiBusy)return
   const q=queue[pos],el=$('#aiInput')
   if(!q||!el)return
   const text=el.value.trim()
   if(!text)throw Error('请输入问题')
   const payload={q:q.id,message:text,choice}
   payload.config=chatConfig()
   pendingModel=payload.config?.model||'AI 助手'
   aiBusy=true;aiDrafts[q.id]='';practice()
   try{
     const res=await api('ai/chat',payload)
     lib.chats[q.id]=res.messages
   }catch(err){
     aiDrafts[q.id]=text
     throw err
   }finally{
     aiBusy=false;pendingModel=''
     if(document.body.classList.contains('practicing'))practice()
   }
   return
 }
 case 'clearAi':{
   const q=queue[pos]
   if(!q||aiBusy)return
   if(!confirm('清空此题聊天记录？已固定到解析的内容会保留。'))return
   await api('ai/clear/'+q.id,{})
   lib.chats[q.id]=[]
   toast('已清空对话，固定解析已保留')
   return practice()
 }
 case 'pinMsg':{
   const q=queue[pos]
   if(!q)return
   const chats=lib.chats?.[q.id]||[],m=chats[n]
   if(!m||m.role!=='assistant')return
   const existing=findPinForMsg(q,n)
   if(existing){
     await api('pins/'+existing.id+'/delete',{})
     lib.pins[q.id]=(lib.pins[q.id]||[]).filter(p=>p.id!==existing.id)
     toast('已取消固定')
     return practice()
   }
   const ask=n>0&&chats[n-1].role==='user'?chats[n-1].content:''
   const order=getOrder(q)
   const option_order=order.map((orig,i)=>letters[i]+'．'+q.options[orig]).join('\n')
   const res=await api('pins/'+q.id,{ask,content:m.content,option_order})
   lib.pins[q.id]=res.pins
   toast('已固定到解析')
   return practice()
 }
 case 'unpin':{
   const q=queue[pos]
   await api('pins/'+n+'/delete',{})
   if(q)lib.pins[q.id]=(lib.pins[q.id]||[]).filter(p=>p.id!==n)
   toast('已取消固定')
   return practice()
 }
 case 'start':{
   const qs=lib.questions.filter(q=>q.bank===n)
   return start([...qs.filter(q=>q.last==null),...qs.filter(q=>q.last!=null)])
 }
 case 'star':{
   const q=queue[pos]
   const nextVal=q.star?0:1
   q.star=nextVal
   if(question(q.id))question(q.id).star=nextVal
   if(room.querySelector('.shiyiGrid')){updateStarButtons(q.id,nextVal);toast(nextVal?'已收藏':'已取消收藏')}
   else practice()
   queuePersist(()=>api('star/'+q.id,{}).catch(err=>{
     const prev=nextVal?0:1
     q.star=prev
     if(question(q.id))question(q.id).star=prev
     if(room.querySelector('.shiyiGrid'))updateStarButtons(q.id,prev)
     else practice()
     throw err
   }))
   return
 }
 case 'pick':{
   if(result!==null)return
   const q=queue[pos],order=getOrder(q),origLetter=letters[order[n]]
   if(!origLetter)return
   if(q.answer.length===1){choice=origLetter;return action('submit')}
   const added=!choice.includes(origLetter)
   choice=added?choice+origLetter:choice.replace(origLetter,'')
   const btnEl=room.querySelector(`.qPanel .qOpt[data-do="pick:${n}"]`)
   if(btnEl)btnEl.classList.toggle('selected',added)
   else practice()
   return
 }
 case 'giveUp':{
   if(result!==null)return
   choice='不会'
   return action('submit')
 }
 case 'hard':{
   const q=queue[pos]
   if(!q)return
   scheduleRepeat(q)
   toast('已安排稍后重练')
   return action('advance')
 }
 case 'submit':{
   if(!choice)throw Error('请选择答案')
   if(result!==null)return
   const q=queue[pos]
   const normChoice=choice==='不会'?'不会':[...new Set(choice)].sort().join('')
   choice=normChoice
   const ok=normChoice!=='不会'&&normChoice===q.answer
   const wasDone=q.last!=null
   const utcNow=new Date().toISOString().replace('T',' ').slice(0,19)

   result=ok
   q.last=ok?1:0
   if(!ok)q.errs=(q.errs||0)+1
   const qRef=question(q.id)
   if(qRef){qRef.last=q.last;qRef.errs=q.errs}
   const bRef=bank(q.bank)
   if(bRef&&!wasDone)bRef.done=(bRef.done||0)+1
   lib.logs=[{id:Date.now(),q:q.id,choice:normChoice,correct:ok?1:0,at:utcNow},...(lib.logs||[])].slice(0,200)
   if(!ok&&!isCard(q))scheduleRepeat(q)
   middleTab=isCard(q)?'source':'explain'
   ansSlot=0
   libraryDirty=true
   renderAnswered(q)
   queuePersist(()=>api('answer/'+q.id,{choice:normChoice}))
   return
 }
 case 'pickCard':
   return show('练习目录',btn('resume','返回当前题')+queue.map((q,i)=>btn('jumpCard:'+i,'<span>'+(i+1)+'. '+esc(q.stem)+'</span><small>第 '+q.page+' 页</small>','entry')).join(''))
 case 'jumpCard':dialog.close();return visitStep(steps[n],'jump')
 case 'reveal':showing=true;middleTab='source';return practice()

 case 'rate':choice=letters[n];return action('submit')
 case 'advance':
   if(nextSteps.length)return visitStep(nextSteps.pop(),'forward')
   if(result===null)return
   if(pos+1===queue.length){
     if(canContinue)localStorage.removeItem(progressKey)
     canContinue=false
     await flushLibrary();render();return library('logs')
   }
   return visitStep(steps[pos+1],'forward')
 case 'resume':dialog.close();return practice()
 case 'close':return dialog.close()

    case "quiet":
      quietView(!quiet);
      return;
    case "toggleFocus":
      if(until){updateFocus();until=0}
      else {if(!left)left=sessionLength;until=Date.now()+left*1000}
      updateFocus();return;
    case "resetFocus":
      until=0;left=sessionLength;updateFocus();return;
    case "duration":
      return modal("专注时长",'<div class="durations">'+[15,25,45,60,90].map(m=>btn('durationSet:'+m,m+' 分钟','outline '+(m===sessionLength/60?'chosen':''))).join('')+'</div>'+(until||left!==sessionLength?'<p class="small">选择新时长将重置本轮计时。</p>':''));
    case "durationSet":
      until=0;state.minutes=n;sessionLength=left=n*60;dialog.close();save();return render();
    case "theme":
      return modal(
        "系统设置 · 学习场景",
        Object.values(rooms)
          .map(
            (x, i) =>
              `<button class="block outline scene" data-do="scene:${i}" style="background-image:linear-gradient(transparent,#0009),${["url(assets/forest-public.webp)", "url(assets/snow-public.webp)", "linear-gradient(120deg,#31231c,#123c31)", "url(assets/sea-public.webp)"][i]}">${x} ${state.theme === Object.keys(rooms)[i] ? "✓" : ""}</button>`,
          )
          .join("") +
          '<label class="motion-setting"><input id="motionSwitch" type="checkbox" ' +
          (state.motion !== false ? "checked" : "") +
          ">界面动效与视频背景</label>" +
          `<div class="clipControls"><label>为当前场景选择本地视频<input id="localClip" type="file" accept="video/mp4,video/webm"></label>${btn("resetClip","恢复默认")}</div>`,
      );
    case "resetClip":
      motion.useLocalClip(null);dialog.close();return
    case "scene":
      state.theme = Object.keys(rooms)[n];
      document.dispatchEvent(new CustomEvent('room-select',{detail:state.theme}));
      dialog.close();
      save();
      if($("#roomName"))$("#roomName").textContent=rooms[state.theme];return motion.theme(state.theme);

 case 'profile':return show('本地工作区','<p>题库、PDF、答题和收藏保存在本机 data/tiyu.db，关闭页面后仍可使用。当前为单人模式。</p>')
 default:return workspaceAction(act,n)
 }
}
function fail(err){
 if(workError(err))return
 if(dialog.open&&$('#issue')){$('#issue').textContent=err.message;$('#issue').scrollIntoView({block:'nearest'})}
 else toast(err.message)
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]')
 if(!el||el.dataset.do==='music')return
 if(!dialog.open&&room.querySelector('.problem'))room.querySelector('.problem').textContent=''
 const [act,val]=el.dataset.do.split(':')
 el.disabled=true
 try{await action(act,Number(val),val)}catch(err){fail(err)}finally{
   if(!((act==='pick'||act==='rate')&&result!==null&&el.classList.contains('qOpt')))el.disabled=false
 }
})
document.onchange=e=>{
 if(e.target.id==='localClip'&&e.target.files[0]){
   const file=e.target.files[0]
   if(!document.createElement('video').canPlayType(file.type))return toast('请选择浏览器支持的 MP4 或 WebM 视频')
   state.motion=true;save();motion.useLocalClip(file);motion.configure(true);dialog.close()
   return toast(motion.enabled?'当前场景已切换，刷新后恢复默认':'请先关闭系统的减少动态效果设置')
 }
 if(e.target.id==='motionSwitch'){state.motion=e.target.checked;motion.configure(state.motion);save()}
 if(e.target.name==='source')mode=Number(e.target.value)
}
upload.multiple=false
upload.onchange=()=>{if(upload.files[0])create(upload.files[0]).catch(fail)}
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])create(e.dataTransfer.files[0]).catch(fail)}
function refreshShelf(){
 const row=$('.shelfRow'),box=$('.importBox')
 row.innerHTML=recent()
 row.append(box)
 refresh()
}
dialog.onclose=()=>{
 if(dialog.open)return

 dialog.replaceChildren()
 refreshShelf()
}
app.className='lounge'
document.body.dataset.theme=state.theme
motion.configure(state.motion)
render()
reload().then(render).catch(fail)

document.addEventListener('keydown',e=>{
 if(e.target.matches?.('textarea,input,select')||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
 if(dialog.open)return
 if(!document.body.classList.contains('practicing')||(innerWidth<1060&&room.querySelector('.shiyiGrid.chatOpen')))return
 const q=queue[pos]
 if(!q)return
 if(e.key==='ArrowLeft'){e.preventDefault();action('showPast').catch(fail);return}
 if(e.key==='ArrowRight'&&(result!==null||nextSteps.length)){e.preventDefault();action('advance').catch(fail);return}
 if(e.key===' '||e.key==='Enter'){
   if(result!==null){e.preventDefault();action('advance').catch(fail)}
   else if(isCard(q)&&!showing){e.preventDefault();action('reveal').catch(fail)}
   else if(!isCard(q)&&q.answer.length>1&&choice){e.preventDefault();action('submit').catch(fail)}
   return
 }
 if(result===null&&!isCard(q)){
   const up=e.key.toUpperCase()
   let j=letters.indexOf(up)
   if(j<0&&/^[1-8]$/.test(e.key))j=Number(e.key)-1
   if(j>=0&&j<q.options.length){e.preventDefault();action('pick',j).catch(fail)}
 }
})

