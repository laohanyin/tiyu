
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch()
 try{
 const p=await b.newPage({viewport:{width:1280,height:820}})
 p.on('pageerror',e=>console.error(e.message))
 p.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,180))})
 p.setDefaultTimeout(8000)
 const c=a=>p.locator('[data-do="'+a+'"]:visible').first().click()
 await p.goto(process.env.TIYU_TEST_URL||'http://127.0.0.1:8765/')
 await p.waitForTimeout(400)
 await p.screenshot({path:'home.png'})
 await p.setInputFiles('#upload','demo.pdf')
 await p.locator('[data-mode="0"]').click();await c('prepare')
 await p.waitForSelector('canvas')
 await p.screenshot({path:'qa.png'})
 await c('commit')
 await c('pick:0');await c('submit')
 await p.waitForSelector('.incorrect')
 await c('star');await p.waitForTimeout(180)
 await p.waitForSelector('canvas')
 await p.reload();await p.waitForTimeout(300)
 for(const tab of ['stars','logs','errors']){await c(tab);await p.waitForSelector('.wList');await c('home')}
 await c('new');await c('manual');await c('sample');await c('prepare');await c('review:1');await c('edit')
 assert.equal(await p.inputValue('#key'),'AC')
 await c('home');await c('api');await c('close')
 await c('theme');await c('scene:0')
 await c('music');await cPlay()
 async function cPlay(){await p.locator('#playSong').click()}
 console.log('OK')
 }finally{await b.close()}
})()

