const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dialog = $("#dialog"),
  upload = $("#upload");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const icon = (i, size = 26) =>
  `<i data-lucide="${i}" width="${size}" height="${size}" stroke-width="1.65"></i>`;
const btn = (action, label, cls = "") =>
  `<button class="${cls}" data-do="${action}">${label}</button>`;
const ib = (a, i, title, s = 24) =>
  `<button data-do="${a}" aria-label="${title}" title="${title}">${icon(i, s)}</button>`;
const line = '<div class="rule"></div>',
  sep = '<span class="vline"></span>';
const heading = (i, t, extra = "") =>
  `<div class="title">${icon(i, 34)}<h2>${t}</h2>${line}${extra}</div>`;
const bar = (n) => `<div class="bar fill"><i style="width:${n}%"></i></div>`;
const musicButton = () => ib('music','music-2','音乐播放器',18).replace('<button ','<button popovertarget="musicPanel" ')
const refresh = () => lucide.createIcons();
function toast(t) {
  clearTimeout(toastTimer);
  $("#notice").textContent = t;
  motion.notify();
  toastTimer = setTimeout(() => ($("#notice").textContent = ""), 2500);
}
function brandButton(inDialog=false){
  const label=inDialog?'返回自习室':'刷新最近学习'
  return `<button type="button" class="studyLogo" data-do="home" title="${label}" aria-label="题屿，${label}">${artLogo()}题屿</button>`
}
function positionBrand(){
  const logo=$('.workLogo')||$('.roomBrand .studyLogo')
  if(!dialog.open||!logo)return
  const rect=logo.getBoundingClientRect()
  dialog.style.setProperty('--logo-left',rect.left+'px')
  dialog.style.setProperty('--logo-top',Math.max(8,rect.top)+'px')
}
window.addEventListener('resize',positionBrand)
function modal(t, html) {
  dialog.innerHTML =
    `<div class="sp"><h3>${esc(t)}</h3>${ib("close", "x", "关闭")}</div>` +
    html + brandButton(true);
  if (!dialog.open) dialog.showModal();
  positionBrand();
  refresh();
  motion.open(dialog);
}
const rooms={forest:'森林木屋',snow:'雪山暮蓝',classic:'暗黑学院',sea:'落日灯塔'}
let quiet=false, sessionLength=(state.minutes||25)*60, left=sessionLength, until=0
function updateFocus(){
  if(until){
    left=Math.max(0,Math.ceil((until-Date.now())/1000))
    if(!left){
      until=0
      toast('专注结束，休息一下吧')
    }
  }
  if(!$('#focusTime'))return
  const value=[Math.floor(left/60),left%60].map(x=>String(x).padStart(2,'0')).join(':')
  if($('#focusTime').textContent!==value)$('#focusTime').textContent=value
  $('#focusArc').style.strokeDashoffset=100*(1-left/sessionLength)
  $('#focusStatus').textContent=until?'专注中':!left?'专注完成':left===sessionLength?'专注计时':'已暂停'
  $('#focusLabel').textContent=until?'暂停专注':!left?'再来一轮':left===sessionLength?'开始专注':'继续专注'
  $('.clockFace').classList.toggle('ticking',!!until)
  $('#resetFocus').hidden=left===sessionLength&&!until
}
setInterval(updateFocus,500)
function home(){
 return `<div class="studyTop">
 <div class="roomBrand">${brandButton()}
 <button class="roomSelector" data-do="theme">${icon('mountain',15)}<span id="roomName">${rooms[state.theme]}</span>${icon("chevron-down",13)}</button></div>
 <nav>${menus.map((p,i)=>p==='studio'?'':btn(p,titles[i])).join('')}</nav>
 <div class="roomTools">${musicButton()}${ib('lookup','search','搜索题库',18)}${ib('logs','history','练习记录',18)}${btn('api',icon('sliders-horizontal',15)+'模型 API','modelLink')}${ib('quiet','maximize','隐藏界面，欣赏窗景',17)}<button data-do="profile" aria-label="本地数据" class="art avatar"></button></div></div>
 <section class="focusCenter">
 <div class="clockFace">
 <svg class="dial" viewBox="0 0 260 260" aria-hidden="true"><circle cx="130" cy="130" r="126" fill="none" stroke="#fff7dd54" stroke-width=".8"/><circle cx="130" cy="130" r="117" fill="none" stroke="#fff7dd24" stroke-width=".8"/><circle id="focusArc" cx="130" cy="130" r="126" transform="rotate(-90 130 130)" pathLength="100" stroke-dasharray="100" stroke-linecap="round" fill="none" stroke="#ffe0a6" stroke-width="2"/></svg>
 <span id="focusStatus"></span>
 <button id="focusTime" title="设置专注时长" data-do="duration"></button>
 <button data-do="duration" class="duration">${icon('timer',13)} ${sessionLength/60} 分钟 ${icon('chevron-down',12)}</button></div>
 <div class="focusControls"><button data-do="toggleFocus" class="toggleFocus">${icon('play',14)}${icon('pause',14)}<span id="focusLabel"></span></button>
 <button class="continueQuiz" data-do="continueQuiz" title="回到上次练习">${icon('book-open',16)}继续刷题${icon('arrow-right',14)}</button>
 <span id="resetFocus" hidden>${ib('resetFocus','rotate-ccw','重置专注',16)}</span></div>
 </section>
 <section class="shelf">
 <div class="shelfHead"><span>最近学习</span>${btn('banks','全部题库 '+icon('chevron-right',14))}</div>
 <div class="shelfRow">
 ${recent()}
 <div class="importBox"><div class="sp">${btn("new",icon('folder-plus',18)+'新建题库')}${btn('upload',icon('upload',14)+'上传 PDF','pdfButton')}</div>
 <div class="sourceChoice">${['提取已有题目','根据资料出题'].map((s,i)=>`<label><input type="radio" name="source" value="${i}" ${mode===i||mode===2&&i===1?'checked':''}>${s}</label>`).join('')}</div></div></div></section>
 <button class="exitQuiet" data-do="quiet" title="显示界面 (Esc)">${icon('minimize',16)} 返回自习室</button>`
}
function quietView(value){
  quiet=value
  $('.home')?.classList.toggle('quiet',quiet)
  for(const el of document.querySelectorAll('.home .studyTop, .home .shelf, .home .focusCenter'))el.inert=quiet
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&quiet)quietView(false)})
