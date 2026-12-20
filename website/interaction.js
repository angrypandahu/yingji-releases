'use strict'
const find = selector => document.querySelector(selector)
const all = selector => Array.from(document.querySelectorAll(selector))
document.documentElement.classList.remove('no-js')

// 手机导航使用同一组链接，关闭时让键盘焦点回到菜单。
const menu = find('.menu')
function showMenu(open) {
  find('.mast').classList.toggle('show-menu', open)
  menu.setAttribute('aria-expanded', String(open))
  menu.setAttribute('aria-label', open ? '关闭导航' : '打开导航')
  menu.firstElementChild.src = open ? 'assets/icons/X.svg' : 'assets/icons/Menu.svg'
}
menu.onclick = event => {
  const open = menu.getAttribute('aria-expanded') !== 'true'
  showMenu(open)
  if (open && event.detail === 0) find('nav a').focus()
}
document.addEventListener('focusin', event => {
  if (menu.getAttribute('aria-expanded') === 'true' && !find('.mast').contains(event.target)) showMenu(false)
})
document.addEventListener('click', event => {
  if (menu.getAttribute('aria-expanded') === 'true' && !menu.contains(event.target)) showMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    showMenu(false)
    menu.focus()
  }
})

// 复制正式站安装区，只允许沿用已登记来源。
const channel = new URLSearchParams(location.search).get('src')
const channels = ['douyin', 'xhs', 'bili', 'group', 'v2ex']
const installURL = 'https://jingshenkeji.cn/' + (channels.includes(channel) ? '?src=' + channel : '') + '#install'
for (const button of all('.copy')) {
  const status = document.getElementById(button.getAttribute('aria-describedby'))
  const field = status.nextElementSibling
  field.value = installURL
  field.onclick = () => field.select()
  button.onclick = async () => {
    button.disabled = true
    field.hidden = true
    status.textContent = '正在复制…'
    try {
      await navigator.clipboard.writeText(installURL)
      button.firstElementChild.src = 'assets/icons/Check.svg'
      button.lastElementChild.textContent = '已复制链接'
      status.textContent = '已复制。粘贴到微信「文件传输助手」，在电脑上打开。'
    } catch {
      button.firstElementChild.src = 'assets/icons/Copy.svg'
      button.lastElementChild.textContent = '重新复制链接'
      status.textContent = '请长按下方链接复制，发给自己后在电脑上打开。'
      field.hidden = false
      field.focus()
      field.select()
    } finally {
      button.disabled = false
    }
  }
}
const windows = find('#download-windows')
if (windows && /^Win/i.test(navigator.userAgentData?.platform || navigator.platform)) {
  const mac = find('#download')
  mac.before(windows)
  windows.classList.remove('outline')
  mac.classList.add('outline')
  const releases = find('.releases')
  releases.prepend(releases.lastElementChild)
}

const original = find('#original')
const recording = find('#recording')
const film = find('#film')
const cues = all('.cue')
const tracks = all('[data-start]')
const points = cues.map(row => Number(row.dataset.at))
let previewIndex = 1

function makeCurrent(list, index) {
  list.forEach((item, i) => {
    if (i === index) item.setAttribute('aria-current', 'true')
    else item.removeAttribute('aria-current')
  })
}

function showExcerpt(index) {
  previewIndex = (index + cues.length) % cues.length
  const cue = cues[previewIndex]
  const still = cue.querySelector('img')
  const time = cue.querySelector('time').textContent
  const image = find('#hero-frame')
  image.hidden = false
  find('.paper .image-error')?.remove()
  image.src = still.src
  image.alt = still.alt
  find('#hero-time').textContent = time
  find('.scene').setAttribute('aria-label', '对照原片中 ' + time + ' 的画面')
  find('#excerpt').textContent = cue.querySelector('b').textContent
  find('#summary').textContent = cue.querySelector('.description').textContent
}
for (const button of all('[data-step]')) {
  button.onclick = () => showExcerpt(previewIndex + Number(button.dataset.step))
}

// 不预载两条影片。点击章节后才加载，重试时保留用户选中的起点。
function mediaController(video) {
  const state = video.nextElementSibling
  const status = state.querySelector('p')
  const retry = state.querySelector('button')
  const open = state.querySelector('a')
  let target = 0
  let autoPlay = false
  let timer

  function clear() {
    clearTimeout(timer)
    state.hidden = true
  }
  function wait() {
    clear()
    timer = setTimeout(() => {
      state.classList.add('loading')
      status.textContent = '正在载入…'
      retry.hidden = open.hidden = true
      state.hidden = false
    }, 400)
  }
  function failed() {
    clearTimeout(timer)
    state.classList.remove('loading')
    status.textContent = '暂时无法播放，请检查网络后重试。'
    retry.hidden = open.hidden = false
    state.hidden = false
  }
  function start() {
    video.play().catch(error => {
      if (error.name === 'NotAllowedError') clear()
      else if (error.name !== 'AbortError') failed()
    })
  }

  // 两条原片均由支持 Range 的 OSS 提供，浏览器按需读取所选位置。
  function position() {
    video.currentTime = target
  }

  function jump(seconds, play) {
    target = seconds
    autoPlay = play
    video.pause()
    if (video.readyState === 0 || video.error) {
      wait()
      video.preload = 'auto'
      video.load()
    } else {
      clear()
      position()
    }
    if (autoPlay) start()
  }
  video.addEventListener('loadedmetadata', position)
  video.addEventListener('waiting', wait)
  for (const name of ['canplay', 'playing', 'seeked']) video.addEventListener(name, clear)
  video.addEventListener('error', failed)
  retry.onclick = () => jump(target, autoPlay)
  return jump
}
const seekOriginal = mediaController(original)
const seekFilm = mediaController(recording)

function compare(index) {
  makeCurrent(cues, index)
  // 取该帧内偏后 1 毫秒，避免浏览器把 26 + 19/30 舍入到前一帧。
  seekOriginal(points[index] + .001, false)
}
cues.forEach((row, index) => {
  row.onclick = event => {
    event.preventDefault()
    compare(index)
    const box = original.getBoundingClientRect()
    if (box.top < find('.mast').offsetHeight || box.bottom > innerHeight) {
      find('.theatre').scrollIntoView({block:'start'})
    }
  }
})
for (const link of all('[data-jump]')) {
  link.onclick = event => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) compare(previewIndex)
  }
}
original.addEventListener('timeupdate', () => {
  if (!original.seeking) {
    const now = original.currentTime
    makeCurrent(cues, now >= points[2] ? 2 : now >= points[1] ? 1 : 0)
  }
})

let opener
function playFilm(seconds) {
  original.pause()
  makeCurrent(tracks, tracks.filter(t => Number(t.dataset.start) <= seconds).length - 1)
  seekFilm(seconds, true)
}
for (const link of all('[data-film]')) {
  link.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || !film.showModal) return
    event.preventDefault()
    opener = link
    film.showModal()
    playFilm(Number(link.dataset.film))
  }
}
for (const track of tracks) track.onclick = () => playFilm(Number(track.dataset.start))
recording.addEventListener('timeupdate', () => {
  if (!recording.seeking) {
    makeCurrent(tracks, tracks.filter(t => Number(t.dataset.start) <= recording.currentTime).length - 1)
  }
})
find('.close').onclick = () => film.close()
film.onclick = event => { if (event.target === film) film.close() }
film.addEventListener('close', () => {
  recording.pause()
  opener?.focus({preventScroll:true})
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    recording.pause()
    original.pause()
  }
})

for (const image of all('#hero-frame,.still')) {
  function failed() {
    if (image.hidden) return
    image.hidden = true
    const big = image.id === 'hero-frame'
    const retry = document.createElement(big ? 'button' : 'span')
    retry.className = big ? 'image-error big' : 'image-error mini'
    retry.textContent = big ? '图片载入失败，点此重试' : '重试配图'
    if (!big) {
      retry.tabIndex = 0
      retry.setAttribute('role', 'button')
      retry.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          retry.click()
        }
      }
    }
    retry.onclick = event => {
      event.preventDefault()
      event.stopPropagation()
      retry.remove()
      image.hidden = false
      image.src = image.src
    }
    if (big) image.parentNode.after(retry)
    else image.after(retry)
  }
  image.addEventListener('error', failed)
  if (image.complete && !image.naturalWidth) failed()
}

// 仅在正式官网与本机试用服务启用，始终需要主动选择。
const opt=document.querySelector('#stats'), state=document.querySelector('#stats-state')
const official=['https://jingshenkeji.cn','https://www.jingshenkeji.cn'].includes(location.origin)
const local=location.protocol==='http:'&&location.hostname==='127.0.0.1'
if(!official&&!local){
  opt.closest('.consent').hidden=true
}else{
  opt.disabled=false
  if(local)document.querySelector('#stats-info').textContent='本机试用，数据仅留在本机。'
  const source=channels.includes(channel)?channel:'direct'
  function track(kind){
    if(!opt.checked)return
    try{
      const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10)
      let key=localStorage.getItem('yj-day')||''
      if(!key.startsWith(day+':')||!/^[0-9a-f]{32}$/.test(key.slice(11))){
        key=day+':'+crypto.randomUUID().replaceAll('-','')
        localStorage.setItem('yj-day',key)
      }
      fetch('/events',{method:'POST',keepalive:true,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,source,id:key.slice(11)})})
        .then(r=>{if(!r.ok)throw Error()})
        .catch(()=>{if(opt.checked)state.textContent=' 统计暂不可用，不影响下载。'})
    }catch{state.textContent=' 当前浏览器无法启用统计。'}
  }
  opt.checked=false
  opt.onchange=()=>{
    state.textContent=''
    try{
      if(opt.checked){localStorage.setItem('yj-pilot','1');track('visit')}
      else{localStorage.removeItem('yj-pilot');localStorage.removeItem('yj-day')}
    }catch{opt.checked=false;state.textContent=' 浏览器未允许保存统计选项。'}
  }
  try{opt.checked=localStorage.getItem('yj-pilot')==='1'}catch{}
  window.addEventListener('storage',event=>{
    if(!event.key||event.key==='yj-pilot')opt.checked=event.newValue==='1'
  })
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return
    try{opt.checked=localStorage.getItem('yj-pilot')==='1'}catch{opt.checked=false}
  })
  track('visit')
  document.querySelector('#download').addEventListener('click',()=>track('mac'))
  document.querySelector('#download-windows')?.addEventListener('click',()=>track('windows'))
}
