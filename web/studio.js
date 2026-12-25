const openStudio=(()=>{
 const store='tiyu-studio-v1'
 const scopes={mark:'标记题',red:'标红',yellow:'荧光',errors:'当前错题',stars:'收藏',pins:'固定解析',all:'全部题目',none:'自由对话'}
 const typeOf=q=>isCard(q)?'背诵卡':q.options.join()==='正确,错误'?'判断题':q.answer.length>1?'多选题':'单选题'
 const prompts=['按题型和知识点归纳我标记的题，列出代表题号','对比这些题里容易混淆的概念，用表格整理','根据这些题考我，一次只出一道，等我答完再讲解']
 const blank=()=>({scope:'mark',bank:'',type:'',turns:[],excluded:[],draft:''})
 let chat=blank(),busy=false,notice='',progress='',cancel=false
 try{const saved=JSON.parse(localStorage.getItem(store));if(saved&&Array.isArray(saved.turns)&&Object.hasOwn(scopes,saved.scope))chat=saved}catch{}
 function persist(){
   try{localStorage.setItem(store,JSON.stringify(chat))}
   catch{notice='本机存储空间不足，这次对话仅在当前页面保留。'}
 }
 let redraw=()=>{}
 function split(rows){
   const chunks=[]
   let chunk=''
   for(const line of rows){
     if(chunk&&chunk.length+line.length+1>12500){chunks.push(chunk);chunk=''}
     chunk+=line+'\n'
   }
   if(chunk)chunks.push(chunk)
   return chunks.length?chunks:['']
 }
 function calls(n){let count=n;while(n>1){n=Math.ceil(n/4);count+=n}return count}
 async function ask(question,scope,chunks){
   const config=chatConfig()
   if(!config&&!lib.ai_ready)return settings()
   const total=calls(chunks.length)
   if(total>5&&!confirm('选中资料较多，预计调用模型 '+total+' 次，可能产生费用。继续吗？'))return
   const history=chat.turns.slice(-8).map(t=>({role:t.role,content:((t.scope?'范围：'+t.scope+'\n':'')+t.content).slice(0,3500)}))
   busy=true;cancel=false;notice='';let step=0
   chat.draft=question
   try{
     while(true){
       const answers=[]
       for(const material of chunks){
         if(cancel)throw Error('已停止后续调用')
         progress=total===1?'正在思考…':'正在分析资料 · '+(++step)+' / '+total
         redraw(step>1)
         const result=await api('ai/workspace',{config,message:question,scope,material,history,intermediate:chunks.length>1})
         if(cancel)throw Error('已停止后续调用')
         answers.push(result)
       }
       if(answers.length===1){
         const result=answers[0]
         chat.turns.push({role:'user',content:question,scope},{role:'assistant',content:result.answer,model:result.model})
         chat.draft=''
         persist()
         break
       }
       chunks=[]
       for(let i=0;i<answers.length;i+=4)chunks.push('分组笔记：\n'+answers.slice(i,i+4).map(x=>x.answer.slice(0,4000)).join('\n\n'))
     }
   }catch(e){notice=e.message;persist()}
   finally{busy=false;progress='';redraw()}
 }
 return function(){
   work('studio','AI 工作台',`<div id="studio">
     <aside class="wPane stSources">
      <div class="stHeading">${icon('layers',18)} 选择学习资料</div>
      <div class="stFilters">
       <select aria-label="选择题库" id="stBank"><option value="">跨题库 · 全部题库</option>${lib.banks.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>
       <select aria-label="选择题型" id="stType"><option value="">全部题型</option>${['单选题','多选题','判断题','背诵卡'].map(t=>'<option>'+t+'</option>').join('')}</select>
      </div>
      <div class="stPills"></div>
      <div class="stPick"><strong></strong><button id="stAll"></button></div>
      <div class="stList"></div>
      <button id="stMore">显示更多</button>
      <button id="stArchive" hidden>查看该题库的历史总结</button>
     </aside>
     <section class="wPane stChat">
      <div class="stHead"><span>${icon('messages-square',19)} 复习对话</span><button id="stNew">${icon('plus',15)} 新对话</button></div>
      <div class="stFeed" role="log"></div>
      <div class="stCompose">
       <div class="stContext"></div>
       <textarea maxlength="2500" rows="3" placeholder="问问 AI，例如：我标记的题里，哪些知识点反复出现？" aria-label="给 AI 发消息"></textarea>
       <div class="stBottom"><small></small><button class="wGold" id="stSend"></button></div>
      </div>
     </section>
   </div>`)
   const panel=$('#studio'),find=s=>panel.querySelector(s)
   const bankSelect=find('#stBank'),typeSelect=find('#stType'),feed=find('.stFeed'),input=find('textarea')
   const banks=new Map(lib.banks.map(b=>[b.id,b.name]))
   if(!banks.has(Number(chat.bank)))chat.bank=''
   const ink=new Map()
   for(const q of lib.questions){
     const notes=(lib.pins[q.id]||[]).flatMap(p=>pinInk.excerpts(q,p))
     if(notes.length)ink.set(q.id,notes)
   }
   const match=(q,k)=>k==='yellow'||k==='red'?ink.get(q.id)?.some(x=>x.color===k):({mark:q.mark,stars:q.star,errors:q.last===0,pins:lib.pins[q.id]?.length,all:true,none:false})[k]
   const excerpt=q=>(ink.get(q.id)||[]).filter(v=>!['red','yellow'].includes(chat.scope)||v.color===chat.scope).map(v=>(v.color==='red'?'标红':'荧光')+'：'+v.text).join('；')
   const record=q=>{
     const data={编号:'Q'+q.id,题库:banks.get(q.bank),题型:typeOf(q),题干:q.stem.slice(0,650),页码:q.page,答错次数:q.errs||0,最近:q.last==null?'未练':q.last?'答对':'答错'}
     if(['red','yellow'].includes(chat.scope))data.划线=excerpt(q).slice(0,4500)
     else{
       data.选项=q.options.map(v=>v.slice(0,150))
       data.答案=isCard(q)?'自评':q.answer
       data.解析=(q.explanation||q.quote||'').slice(0,650)
       if(chat.scope==='pins')data.固定解析=lib.pins[q.id].map(v=>v.content).join('\n').slice(0,4000)
     }
     return JSON.stringify(data)
   }
   let pool=[],selected=[],scope='',chunks=[],limit=50
   function change(){
     chat.excluded=[];limit=50;notice='';persist();sources();messages()
   }
   function update(){
     const excluded=new Set(chat.excluded)
     selected=pool.filter(q=>!excluded.has(q.id))
     chunks=split(selected.map(record))
     scope=chat.scope==='none'?'自由对话 · 不附题目':[banks.get(+chat.bank)||'跨题库',chat.type||'全部题型',scopes[chat.scope],selected.length+' 题'].join(' · ')
     find('.stPick strong').textContent='已选 '+selected.length+' / '+pool.length+' 题'
     find('#stAll').textContent=selected.length===pool.length?'取消全选':'全选'
     find('#stAll').disabled=busy||!pool.length
     find('.stContext').textContent=scope
     find('.stBottom small').textContent=(chatConfig()?.model|| (lib.ai_ready?'默认模型':'请配置模型'))+' · '+calls(chunks.length)+' 次调用 · 发送所选资料和最近对话'
     find('#stSend').disabled=!busy&&chat.scope!=='none'&&!selected.length
   }
   function sources(){
     bankSelect.value=chat.bank;typeSelect.value=chat.type
     const all=lib.questions.filter(q=>(!chat.bank||q.bank===+chat.bank)&&(!chat.type||typeOf(q)===chat.type))
     find('.stPills').innerHTML=Object.entries(scopes).map(([key,label])=>`<button data-scope="${key}" aria-pressed="${key===chat.scope}">${label} <small>${key==='none'?'':all.filter(q=>match(q,key)).length}</small></button>`).join('')
     pool=all.filter(q=>match(q,chat.scope))
     const excluded=new Set(chat.excluded)
     find('.stList').innerHTML=pool.slice(0,limit).map(q=>`<label><input type="checkbox" value="${q.id}" ${excluded.has(q.id)?'':'checked'}><span><small>${esc(banks.get(q.bank))} · Q${q.id}</small>${esc(q.stem.slice(0,100))}${['red','yellow'].includes(chat.scope)?'<em>'+esc(excerpt(q).slice(0,150))+'</em>':''}</span></label>`).join('')||'<p>'+(chat.scope==='none'?'直接向 AI 提问，不附题库资料。':'此范围暂无题目，可切换上方筛选。')+'</p>'
     find('#stMore').hidden=pool.length<=limit
     find('#stArchive').hidden=!chat.bank
     panel.querySelectorAll('.stSources input,.stSources select,.stPills button,#stMore').forEach(el=>el.disabled=busy)
     update()
   }
   function messages(){
     const welcome=chat.scope==='none'?'想复习什么？':chat.scope==='mark'?'一起看看你标记的题':'一起复习所选资料'
     const first=chat.scope==='mark'?prompts[0]:['red','yellow'].includes(chat.scope)?'把我划出的重点整理成一份速记清单':chat.scope==='none'?'帮我制定考前一周的复习计划':'按知识点总结这些资料，列出代表题号'
     feed.innerHTML=chat.turns.map((m,i)=>`<div class="stTurn ${m.role==='user'?'mine':''}"><small>${esc(m.role==='user'?m.scope:m.model)}</small><div class="md">${m.role==='user'?esc(m.content):renderMd(m.content)}</div>${m.role==='assistant'?'<button data-copy="'+i+'">复制回答</button>':''}</div>`).join('')||`<div class="stWelcome">${icon('sparkles',32)}<h2>${welcome}</h2><p>选择资料后直接提问，也可以接着追问。</p>${[first,...prompts.slice(1)].map(t=>`<button data-ask="${esc(t)}">${esc(t)} ↗</button>`).join('')}</div>`
     if(busy||notice){
       const line=document.createElement('p')
       line.className='stStatus'
       line.textContent=busy?progress:notice
       feed.append(line)
     }
     input.disabled=busy;input.value=busy?'':chat.draft
     find('#stSend').textContent=busy?'停止':chatConfig()||lib.ai_ready?'发送 ↑':'配置 API'
     find('#stNew').disabled=busy
     refresh()
     feed.scrollTop=feed.scrollHeight
   }
   redraw=(progressOnly=false)=>{
     if(!panel.isConnected)return
     if(progressOnly&&find('.stStatus')){find('.stStatus').textContent=progress;return}
     sources();messages()
   }
   bankSelect.onchange=()=>{chat.bank=bankSelect.value;change()}
   typeSelect.onchange=()=>{chat.type=typeSelect.value;change()}
   find('.stPills').onclick=e=>{const target=e.target.closest('button');if(target&&!busy){chat.scope=target.dataset.scope;change()}}
   find('.stList').onchange=e=>{const id=+e.target.value;chat.excluded=chat.excluded.filter(i=>i!==id);if(!e.target.checked)chat.excluded.push(id);persist();update()}
   find('#stAll').onclick=()=>{chat.excluded=selected.length===pool.length?pool.map(q=>q.id):[];persist();sources()}
   find('#stMore').onclick=()=>{limit+=50;sources()}
   find('#stArchive').onclick=()=>openBankSummary(+chat.bank)
   input.oninput=()=>{chat.draft=input.value}
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();find('#stSend').click()}}
   find('#stNew').onclick=()=>{
     if(chat.turns.length&&!confirm('清空这段对话并重新开始？题库和标注会保留。'))return
     chat.turns=[];chat.draft='';notice='';persist();messages()
   }
   find('#stSend').onclick=()=>{
     if(busy){cancel=true;progress='当前调用完成后停止';messages();return}
     if(!chatConfig()&&!lib.ai_ready)return settings()
     if(!input.value.trim())return input.focus()
     ask(input.value.trim(),scope,chunks)
   }
   feed.onclick=async e=>{
     const button=e.target.closest('button')
     if(!button||busy)return
     if(button.dataset.ask){input.value=chat.draft=button.dataset.ask;input.focus()}
     if(button.dataset.copy){
       try{await navigator.clipboard.writeText(chat.turns[+button.dataset.copy].content);toast('已复制回答')}
       catch{toast('请选中回答后复制')}
     }
   }
   const onClose=()=>{if(panel.isConnected){update();messages()}}
   dialog.addEventListener('close',onClose)
   const observer=new MutationObserver(()=>{
     if(!panel.isConnected){dialog.removeEventListener('close',onClose);observer.disconnect()}
   })
   observer.observe(room,{childList:true})
   redraw()
 }
})()
