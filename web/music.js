;(() => {
  const audio = new Audio()
  const panel = document.createElement('section')
  panel.id='musicPanel'
  panel.setAttribute('popover','auto')
  panel.setAttribute('aria-label','自习室音乐')
  const control=(id,name,glyph)=>`<button id="${id}" title="${name}" aria-label="${name}">${icon(glyph,17)}</button>`
  panel.innerHTML=`
    <div class="mrow"><span>自习室音乐</span><button id="addMusic">${icon('plus',14)} 本地音乐</button>${control('closeMusic','收起','x')}</div>
    <input id="musicFiles" type="file" accept="audio/*" multiple hidden>
    <div class="mrow song"><div class="album"></div><div><strong id="songName"></strong><small id="musicState" role="status"></small></div></div>
    <div class="mrow times"><span id="elapsed">0:00</span><input type="range" id="seekSong" aria-label="播放进度" min="0" max="1" step=".1" value="0"><span id="lengthSong">0:00</span></div>
    <div class="mrow transport">${control('repeatSong','单曲循环','repeat-1')}${control('previousSong','上一首','skip-back')}${control('playSong','播放','play')}${control('nextSong','下一首','skip-forward')}${control('trackList','播放列表','list-music')}</div>
    <div class="mrow">${control('muteSong','静音','volume-2')}<input id="songVolume" type="range" min="0" max="100" aria-label="音乐音量"><span id="level"></span></div>
    <div id="songs"></div>`
  document.body.append(panel)
  const get=id=>panel.querySelector('#'+id)
  const tracks=[
    {scene:'forest',name:'林间慢语',file:'woods.mp3'},
    {scene:'snow',name:'雪山回响',file:'alpine.mp3'},
    {scene:'sea',name:'落日灯塔',file:'sea.m4a'}
  ].filter(t=>window.tiyuMedia?.has(t.file)).map(t=>({...t,src:'assets/'+t.file}))
  const seaTrack=tracks.findIndex(t=>t.scene==='sea')
  const initial=()=>Math.max(0,tracks.findIndex(t=>t.scene===state.theme))
  let index=initial()
  let sceneMusic=false
  const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
  const setIcon=(id,title,glyph)=>{
    const button=get(id)
    button.title=title
    button.setAttribute('aria-label',title)
    button.innerHTML=icon(glyph,18)
  }
  function sync(){
    const playing=!audio.paused&&!audio.error
    for(const name of ['previousSong','nextSong','repeatSong','trackList'])get(name).disabled=!tracks.length
    document.body.classList.toggle('withMusic',playing)
    get('musicState').textContent=audio.error?'无法播放，请换一首':(playing?'正在播放':audio.currentTime?'已暂停':'准备播放')+' · '+(audio.loop?'单曲循环':'列表循环')
    setIcon('playSong',playing?'暂停':'播放',playing?'pause':'play')
    setIcon('muteSong',audio.muted?'取消静音':'静音',audio.muted||!audio.volume?'volume-x':'volume-2')
    get('songVolume').value=Math.round(audio.volume*100)
    get('level').textContent=(audio.muted?0:get('songVolume').value)+'%'
    get('repeatSong').setAttribute('aria-pressed',String(audio.loop))
    if(!tracks.length){
      get('songName').textContent='添加本地音乐'
      get('musicState').textContent='仅在本次打开的页面中播放'
      setIcon('playSong','选择音乐','folder-open')
    }
    refresh()
  }
  function progress(){
    const end=Number.isFinite(audio.duration)?audio.duration:0
    get('elapsed').textContent=time(audio.currentTime)
    get('lengthSong').textContent=time(end)
    get('seekSong').disabled=!end
    get('seekSong').max=end||1
    get('seekSong').value=audio.currentTime
  }
  async function play(){
    try{await audio.play()}catch(e){if(e.name!=='AbortError')get('musicState').textContent='播放失败，请换一首或重新播放'}
  }
  function select(i,start=true,fromScene=false){
    if(sceneMusic && !fromScene) audio.loop=false
    sceneMusic=fromScene
    if(fromScene) audio.loop=true
    index=(i+tracks.length)%tracks.length
    const track=tracks[index]
    audio.src=track.src
    get('songName').textContent=track.name
    get('songName').title=track.name
    panel.querySelector('.album').classList.toggle('winter',(track.scene||state.theme)==='snow')
    panel.querySelector('.album').classList.toggle('seaside',index===seaTrack)
    get('songs').replaceChildren(...tracks.map((item,j)=>{
      const line=document.createElement('button')
      line.textContent=String(j+1).padStart(2,'0')+'　'+item.name
      line.title=item.name
      line.setAttribute('aria-current',String(j===index))
      line.onclick=()=>select(j)
      return line
    }))
    progress()
    sync()
    if(start)play()
  }
  audio.preload='metadata'
  audio.volume=Number(localStorage.getItem('tiyu-volume')??0.36)
  audio.onloadedmetadata=audio.ontimeupdate=progress
  audio.onplay=audio.onpause=audio.onerror=sync
  audio.onended=()=>select(index+1)
  get('playSong').onclick=()=>!tracks.length?get('musicFiles').click():audio.paused?play():audio.pause()
  get('nextSong').onclick=()=>select(index+1)
  get('previousSong').onclick=()=>select(index-1)
  get('seekSong').oninput=e=>audio.currentTime=+e.target.value
  get('songVolume').oninput=e=>{
    audio.muted=false
    audio.volume=e.target.value/100
    localStorage.setItem('tiyu-volume',audio.volume)
    sync()
  }
  get('repeatSong').onclick=()=>{audio.loop=!audio.loop;sync()}
  get('muteSong').onclick=()=>{audio.muted=!audio.muted;sync()}
  get('trackList').onclick=()=>get('songs').hidden=!get('songs').hidden
  get('addMusic').onclick=()=>get('musicFiles').click()
  get('musicFiles').onchange=e=>{
    const first=tracks.length
    for(const file of e.target.files)tracks.push({name:file.name.replace(/\.[^.]+$/,''),src:URL.createObjectURL(file)})
    e.target.value=''
    if(first<tracks.length){select(first);get('songs').hidden=false;get('songs').children[first].scrollIntoView({block:'nearest'})}
  }
  get('closeMusic').onclick=()=>panel.hidePopover()
  document.addEventListener('room-select',({detail})=>{
    if(detail==='sea'&&seaTrack>=0){
      if(index!==seaTrack || !sceneMusic) select(seaTrack,true,true)
      else if(audio.paused) play()
    }else if(sceneMusic){
      audio.pause()
      select(initial(),false)
    }
  })
  if(tracks.length)select(index,false,index===seaTrack)
  else{sync();progress()}
})()
