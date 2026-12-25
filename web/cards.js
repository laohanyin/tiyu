
const ratings=['我已掌握','需要再练']
function isCard(q){
 return q.options.length===2&&q.options.every((v,i)=>v===ratings[i])&&q.answer==='A'
}
function cardDrafts(pages){
 const questions=[],seen=new Set()
 for(const [page,text] of Object.entries(pages)){
  const lines=text.split('\n')
  for(const raw of lines){
   const match=raw.trim().match(/^\d{1,3}[、．.\x00）)]\s*(.+)$/)
   if(!match)continue
   const anchor=match[1].replace(/（[^）]*）$/,'').split(/[\x00：:]/)[0].trim()
   const stem=anchor.replace(/(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g,'').replace(/[，。；：、]$/,'')
   if(stem.length<2||stem.length>42||seen.has(stem)||/^[\d\W]+$/.test(stem)&&!/\p{L}/u.test(stem))continue
   if(/(?:为|有|是|按|分为|包括) +\S|\d+ *(?:h|个月|岁)|[，；。]/.test(anchor))continue
   if(/^[\d. ]|[=<>≥≤]|[。，；]|——|[有为是] +\S|[年月日岁] +\d|^.{2,}包括 +/.test(stem))continue
   seen.add(stem)
   questions.push({page:+page,stem,quote:raw.trim().split(anchor)[0].replace(/\x00/g,' ')+anchor,
    answer:'A',options:ratings,explanation:''})
  }
 }
 return questions.slice(0,500)
}
let showing=false,sourceDoc=null,sourceId=null
async function loadReference(q){
 if(sourceId!==q.bank){
  sourceDoc?.destroy()
  sourceDoc=await openPDF(await api('pdf/'+q.bank))
  sourceId=q.bank
 }
 return sourceDoc
}
