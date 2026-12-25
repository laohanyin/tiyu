/* 固定解析只保存渲染后文字的位置，不改写原始 Markdown。 */
const pinInk = (() => {
  const tools = [['yellow','荧光笔'],['red','标红'],['erase','擦除']]
  function storageKey(q,pin){
    let hash=0
    for(const ch of pin.content)hash=(Math.imul(hash,31)+ch.codePointAt(0))>>>0
    return 'tiyu-ink-v1:'+q.id+':'+pin.id+':'+hash
  }
  function read(key){
    try{
      const spans=JSON.parse(localStorage.getItem(key)||'[]')
      return spans.filter(([a,b,c])=>Number.isInteger(a)&&a>=0&&Number.isInteger(b)&&b>a&&['yellow','red'].includes(c))
    }catch{return []}
  }
  function paint(root,spans){
    root.querySelectorAll('mark[data-ink]').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)))
    root.normalize()
    const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    const parts=[]
    while(nodes.nextNode())parts.push(nodes.currentNode)
    let base=0
    for(const node of parts){
      const text=node.data,end=base+text.length
      let cursor=0
      const frag=document.createDocumentFragment()
      for(const [a,b,color] of spans){
        if(b<=base)continue
        if(a>=end)break
        const start=Math.max(0,a-base),stop=Math.min(b-base,text.length)
        if(start>cursor)frag.append(text.slice(cursor,start))
        const m=document.createElement('mark')
        m.dataset.ink=color
        m.textContent=text.slice(start,stop)
        frag.append(m)
        cursor=stop
      }
      if(cursor){frag.append(text.slice(cursor));node.replaceWith(frag)}
      base=end
    }
  }
  function html(q,pin){
    const key=storageKey(q,pin)
    const root=document.createElement('div')
    root.className='noteText md'
    root.innerHTML=renderMd(pin.content)
    const spans=read(key)
    if(spans.length)paint(root,spans)
    return `<div class="pinInk" data-key="${key}">${root.outerHTML}</div>`
  }
  function toolbar(){
    const buttons=[...tools,['undo','撤销']].map(([id,label])=>{
      const glyph=id==='erase'?icon('eraser',15):id==='undo'?icon('undo-2',15):''
      return `<button type="button" title="${label}" aria-label="${label}" data-tool="${id}" ${id==='undo'?'disabled':'aria-pressed="false"'}>${glyph}<span>${label}</span></button>`
    }).join('')
    return `<div class="inkTools" role="group" aria-label="固定解析标注">${buttons}</div>`
  }
  function selection(box){
    const sel=window.getSelection()
    if(!sel.rangeCount||sel.isCollapsed)return
    const root=box.querySelector('.noteText'),range=sel.getRangeAt(0)
    if(!root.contains(range.commonAncestorContainer)||!range.toString().trim())return
    const prefix=document.createRange()
    prefix.selectNodeContents(root)
    prefix.setEnd(range.startContainer,range.startOffset)
    const a=prefix.toString().length
    return [a,a+range.toString().length]
  }
  function update(spans,[a,b],mode){
    const parts=[]
    for(const [l,r,c] of spans){
      if(r<=a||b<=l)parts.push([l,r,c])
      else{
        if(l<a)parts.push([l,a,c])
        if(r>b)parts.push([b,r,c])
      }
    }
    if(mode!=='erase')parts.push([a,b,mode])
    const merged=[]
    for(const span of parts.sort((x,y)=>x[0]-y[0])){
      const last=merged.at(-1)
      if(last&&last[1]===span[0]&&last[2]===span[2])last[1]=span[1]
      else merged.push(span)
    }
    return merged
  }
  const histories=new WeakMap()
  function apply(box,mode,range){
    const bar=box.closest('.ansPanel').querySelector('.inkTools')
    const key=box.dataset.key,old=read(key),history=histories.get(bar)||[]
    const next=mode==='undo'?history.at(-1)?.old:update(old,range,mode)
    if(!next)return
    window.getSelection().removeAllRanges()
    if(JSON.stringify(old)===JSON.stringify(next))return
    try{
      if(next.length)localStorage.setItem(key,JSON.stringify(next))
      else localStorage.removeItem(key)
    }catch{return toast('标注保存失败，请检查浏览器存储空间')}
    if(mode==='undo')history.pop()
    else{history.push({box,old});if(history.length>30)history.shift()}
    histories.set(bar,history)
    bar.querySelector('[data-tool="undo"]').disabled=!history.length
    paint(box.querySelector('.noteText'),next)
  }
  function activate(box,id){
    box.dataset.mode=id
    box.closest('.ansPanel').querySelectorAll('.pinInk').forEach(note=>note.dataset.mode=id)
    box.querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===id)))
  }
  // 先框选再点颜色，或先启用笔再连续划选。
  function selectedNote(bar){
    const anchor=window.getSelection()?.anchorNode
    const box=(anchor?.nodeType===1?anchor:anchor?.parentElement)?.closest('.pinInk')
    if(!box||!bar.closest('.ansPanel').contains(box))return
    const range=selection(box)
    if(range)return {box,range}
  }
  let pending
  document.addEventListener('pointerdown',e=>{
    const button=e.target.closest('.inkTools button')
    pending=button?{button,selected:selectedNote(button.closest('.inkTools'))}:null
  })
  document.addEventListener('mousedown',e=>{
    if(e.target.closest('.inkTools button'))e.preventDefault()
  })
  document.addEventListener('click',e=>{
    const button=e.target.closest('.inkTools button')
    if(!button)return
    const bar=button.closest('.inkTools'),id=button.dataset.tool
    const selected=pending?.button===button?pending.selected:selectedNote(bar)
    pending=null
    if(id==='undo'){
      const entry=histories.get(bar)?.at(-1)
      if(entry)apply(entry.box,id)
      return
    }
    if(selected)return apply(selected.box,id,selected.range)
    activate(bar,bar.dataset.mode===id?'':id)
  })
  document.addEventListener('pointerup',e=>{
    const root=e.target.closest('.pinInk .noteText')
    if(!root||e.pointerType==='touch')return
    const box=root.closest('.pinInk'),mode=box.dataset.mode
    if(!mode)return
    const range=selection(box)
    if(range)return apply(box,mode,range)
    const mark=e.target.closest('mark[data-ink]')
    if(mode==='erase'&&mark){
      const r=document.createRange()
      r.selectNodeContents(root);r.setEndBefore(mark)
      const start=r.toString().length
      const span=read(box.dataset.key).find(([l,h])=>l<=start&&start<h)
      if(span)apply(box,mode,span)
    }
  })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')document.querySelectorAll('.inkTools[data-mode]').forEach(box=>activate(box,''))
    if(e.target.closest('.inkTools')&&['Enter',' '].includes(e.key))e.stopImmediatePropagation()
  })
  function excerpts(q,pin){
    const spans=read(storageKey(q,pin))
    if(!spans.length)return []
    const root=document.createElement('div')
    root.innerHTML=renderMd(pin.content)
    const text=root.textContent
    return spans.map(([a,b,color])=>({color,text:text.slice(a,b)})).filter(x=>x.text.trim())
  }
  return {html,toolbar,excerpts}
})()
