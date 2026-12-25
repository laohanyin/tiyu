const summaryJobs=new Map()
async function openBankSummary(id){
 const b=bank(id)
 if(!b)return toast('题库不存在，请刷新')
 const modes={topics:'知识点总结',errors:'错题分析',plan:'三天复习提纲'}
 const pending=[...summaryJobs.keys()].find(k=>k.startsWith(id+':'))
 let mode=pending?.split(':')[1]||'topics'
 const drafts={}
 show('AI 题库总结',`<section id="bankBrief">
   <div class="briefName"><strong>${esc(b.name)}</strong><small>共 ${b.total} 题 · 已练 ${b.done} 题</small></div>
   <div class="briefModes">${Object.entries(modes).map(([k,label])=>`<button data-brief="${k}">${label}</button>`).join('')}</div>
   <label>补充要求（选填）<textarea maxlength="400" rows="2" placeholder="例如，整理易混淆的疾病，用表格对比鉴别要点"></textarea></label>
   <small class="briefInfo"></small>
   <div class="actions"><button data-do="api">模型 API 设置</button><button class="accent" id="makeBrief" disabled>生成总结</button></div>
   <div class="briefStatus" role="status"></div>
   <article hidden><div class="actions"><small></small><button id="copyBrief">复制总结</button></div><div class="md"></div></article>
 </section>`)
 const panel=$('#bankBrief'),find=s=>panel.querySelector(s)
 const input=find('textarea'),run=find('#makeBrief'),info=find('.briefInfo'),status=find('.briefStatus'),article=find('article')
 let revision=0
 function display(data){
   article.hidden=!data
   if(!data)return
   find('article small').textContent=data.model+' · '+data.count+' 题 · '+new Date(data.at).toLocaleString('zh-CN')
   find('.md').innerHTML=renderMd(data.text)
   find('#copyBrief').onclick=async()=>{
     try{await navigator.clipboard.writeText(data.text);toast('已复制总结')}
     catch{const range=document.createRange();range.selectNodeContents(find('.md'));getSelection().removeAllRanges();getSelection().addRange(range);status.textContent='已选中总结，请复制'}
   }
 }
 async function loadMode(next){
   const token=++revision
   mode=next
   const key=id+':'+next
   const active=()=>panel.isConnected&&token===revision
   for(const el of panel.querySelectorAll('[data-brief]'))el.setAttribute('aria-pressed',String(el.dataset.brief===next))
   run.disabled=true;input.disabled=true;article.hidden=true
   input.value='';info.textContent='正在读取题库…';status.textContent=''
   run.textContent='生成总结'
   try{
     const data=await api('summary/'+id+'?mode='+next)
     if(!active())return
     display(data.saved)
     input.value=drafts[next]??data.saved?.focus??''
     const ready=chatConfig()||lib.ai_ready
     info.textContent=data.count?`覆盖 ${data.count} 题 · 预计调用模型 ${data.calls} 次。生成时将题目、参考答案、解析、原文摘录和作答统计发送至所选接口，可能产生费用。`:'这个题库还没有答错过的题目。'
     const wait=async job=>{
       input.disabled=run.disabled=true
       status.textContent='正在整理，请稍候。可关闭弹窗，完成后重新打开查看。'
       run.textContent='生成中…'
       try{
         const saved=await job
         if(active()){display(saved);status.textContent='已保存到本地 · 复习时请核对原题'}
       }catch(err){if(active())status.textContent=err.message}
       finally{if(active()){run.disabled=input.disabled=false;run.textContent=article.hidden?'重新尝试':'重新生成'}}
     }
     run.onclick=()=>{
       if(!active()||summaryJobs.has(key))return
       const job=api('summary/'+id,{mode:next,focus:input.value.trim(),config:chatConfig()}).finally(()=>summaryJobs.delete(key))
       summaryJobs.set(key,job)
       wait(job)
     }
     if(summaryJobs.has(key))return wait(summaryJobs.get(key))
     run.textContent=data.saved?'重新生成':'生成总结'
     input.disabled=!data.count
     run.disabled=!data.count||!ready
     if(data.count&&!ready)status.textContent='请先配置模型 API，再回来生成总结。'
   }catch(err){if(active()){info.textContent='';status.textContent=err.message}}
 }
 input.oninput=()=>drafts[mode]=input.value
 for(const el of panel.querySelectorAll('[data-brief]'))el.onclick=()=>loadMode(el.dataset.brief)
 await loadMode(mode)
}
