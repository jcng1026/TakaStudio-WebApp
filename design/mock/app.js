// TakaStudio design mock: shared helpers, sample data and the viewer.
// Screens register themselves on window.SCREENS from screens-public.js, screens-home.js and screens-admin.js.
window.SCREENS = []

const P = window.MOCK_ASSETS || '../assets/web/'

// Lucide-style line icons, 24px grid, drawn at 18px with a 1.5 stroke.
const ICONS = {
  instagram:
    '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download:
    '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  inbox:
    '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  chevronL: '<path d="M15 6l-6 6 6 6"/>',
  chevronR: '<path d="M9 6l6 6-6 6"/>',
  chevronD: '<path d="M6 9l6 6 6-6"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  trash:
    '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  external:
    '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sparkle: '<path d="M12 3v18M3 12h18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  megaphone: '<path d="M3 11l16-6v14L3 13z"/><path d="M7 13.5V18a2 2 0 0 0 4 0v-3"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
}
const icon = (n, s = 18) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`

// Sample data. Dates are in 2026, studio time (Asia/Kuala_Lumpur). "Today" in the mock is Wed 2 Dec 2026.
const THEMES = [
  {
    id: 'cyberpunk',
    no: '01',
    title: 'Cyberpunk',
    state: 'open',
    note: 'Open',
    cover: 'cyberpunk/3.webp',
    pos: '50% 40%',
    photos: ['cyberpunk/3.webp', 'cyberpunk/1.webp', 'cyberpunk/2.webp', 'cyberpunk/4.webp'],
    blurb:
      'A reactor room with neon rings, steel grating and hanging cables. Built for sci-fi, mecha and dystopia cosplay.',
    props: [
      'Reactor ring lights',
      'Steel barrels',
      'Chains and cables',
      'Pipe railing',
      'Smoke machine',
    ],
    tags: ['Sci-fi', 'Neon', 'Industrial'],
  },
  {
    id: 'christmas',
    no: '02',
    title: 'Fantasy Christmas',
    state: 'limited',
    note: 'Until 31 Dec',
    cover: 'fantasy-christmas-theme/3.webp',
    pos: '50% 62%',
    photos: [
      'fantasy-christmas-theme/3.webp',
      'fantasy-christmas-theme/1.webp',
      'fantasy-christmas-theme/2.webp',
      'fantasy-christmas-theme/179560872825.webp',
    ],
    blurb:
      'A cosy living room for the holidays: fireplace, a giant teddy bear, a golden star tree and a crystal decanter corner.',
    props: ['Fireplace', 'Giant teddy bear', 'Christmas tree', 'Gift boxes', 'Crystal decanter'],
    tags: ['Seasonal', 'Cosy', 'Warm light'],
  },
  {
    id: 'retro-bar',
    no: '03',
    title: 'Retro Bar',
    state: 'open',
    note: 'Open',
    cover: 'retro-bar/2.webp',
    pos: '50% 50%',
    photos: ['retro-bar/2.webp', 'retro-bar/1.webp'],
    blurb:
      'A hidden bar for grown-ups: a wall of bottles, a leather armchair, a fireplace and warm lamplight.',
    props: ['Bar counter', 'Bottle wall', 'Leather armchair', 'Vintage lamp', 'Fireplace'],
    tags: ['Vintage', 'Moody', 'Warm light'],
  },
  {
    id: 'classroom',
    no: '04',
    title: 'Japanese Classroom',
    state: 'open',
    note: 'Open',
    cover: 'japanese-classroom/retouch_2026.webp',
    pos: '50% 88%',
    photos: ['japanese-classroom/retouch_2026.webp'],
    blurb: 'A daylight school classroom with wooden desks, a chalkboard and steel lockers.',
    props: ['Wooden desks', 'Chalkboard', 'Lockers', 'Teacher’s desk'],
    tags: ['Daylight', 'School', 'Slice of life'],
  },
  {
    id: 'halloween',
    no: '05',
    title: 'Halloween Temple',
    state: 'ended',
    note: 'Ended 30 Nov',
    cover: 'halloween-temple/2.webp',
    pos: '50% 50%',
    photos: ['halloween-temple/2.webp', 'halloween-temple/1.webp'],
    blurb: 'A dark temple of candles, stained glass and pumpkins. Ran 1 Oct to 30 Nov 2026.',
    props: ['Stained glass arch', 'Candles', 'Skulls', 'Pumpkins', 'Red drapes'],
    tags: ['Seasonal', 'Gothic', 'Candlelight'],
  },
]
const theme = (id) => THEMES.find((t) => t.id === id)
const STATE = {
  open: ['st-ok', 'Open'],
  limited: ['st-warn', 'Limited time'],
  ended: ['', 'Ended'],
  upcoming: ['st-info', 'Upcoming'],
}

const img = (src, pos = '50% 50%', alt = '') =>
  `<img src="${P}${src}" style="object-position:${pos}" alt="${alt}">`
const status = (cls, text) => `<span class="status ${cls}"><span class="dot"></span>${text}</span>`
const logo = () => `<img class="logo-w" src="${P}logo-white.png" alt="Studio logo">`
const wordmark = () => '<span class="wordmark">TAKA <b>STUDIO</b></span>'

// The QR is a placeholder pattern, not a real DuitNow code.
function qr() {
  let cells = ''
  let seed = 7
  for (let y = 0; y < 25; y++)
    for (let x = 0; x < 25; x++) {
      seed = (seed * 9301 + 49297) % 233280
      const finder = (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17)
      const on = finder
        ? (x % 6 === 0 || y % 6 === 0 || (x % 6 > 1 && x % 6 < 5 && y % 6 > 1 && y % 6 < 5)) &&
          !(x === 6 && y > 17)
        : seed / 233280 > 0.55
      if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`
    }
  return `<svg class="qr" viewBox="0 0 25 25" shape-rendering="crispEdges" fill="#111">${cells}</svg>`
}

// ---------- viewer ----------
// The screen is kept in the URL as a plain #screen-id so links can point at one screen.
// Size lives in memory. Screenshots can pass #s=..&view=..&export=1 for one full-height frame.
const view = {
  view: innerWidth < 900 ? 'phone' : 'both',
  s: '',
  exp: false,
}

function readHash() {
  const h = decodeURIComponent(location.hash.slice(1))
  if (h.includes('=')) {
    const q = new URLSearchParams(h)
    view.view = q.get('view') || view.view
    view.s = q.get('s') || view.s
    view.exp = q.get('export') === '1'
  } else if (h) view.s = h
}

function fit() {
  if (view.exp) return
  const avail = document.getElementById('stage').clientWidth - 32
  const side = view.view === 'both' && avail >= 390 + 1280 * 0.72 + 32
  for (const fr of document.querySelectorAll('.frame')) {
    const base = fr.classList.contains('phone') ? 390 : 1280
    const z = side && base === 1280 ? 0.72 : Math.min(1, avail / base)
    fr.style.zoom = String(z)
  }
}

function render() {
  const { exp } = view
  const screen = SCREENS.find((x) => x.id === view.s) || SCREENS[0]
  document.title = `${screen.title} · TakaStudio design mock`

  const sel = document.getElementById('screen')
  if (!sel.options.length) {
    let group = ''
    for (const x of SCREENS) {
      if (x.group !== group) {
        group = x.group
        sel.insertAdjacentHTML('beforeend', `<optgroup label="${group}"></optgroup>`)
      }
      sel.lastElementChild.insertAdjacentHTML(
        'beforeend',
        `<option value="${x.id}">${x.title}</option>`,
      )
    }
  }
  sel.value = screen.id
  for (const b of document.querySelectorAll('[data-set]')) {
    const [k, v] = b.dataset.set.split('=')
    b.setAttribute('aria-pressed', String(view[k] === v))
  }
  document.getElementById('desc').textContent = screen.note || ''

  const stage = document.getElementById('stage')
  stage.className = `stage ${view.view}`
  const frames = view.view === 'both' ? ['phone', 'desktop'] : [view.view]
  stage.innerHTML = frames
    .map(
      (f) =>
        `<div class="frame-wrap">${exp ? '' : `<span>${f === 'phone' ? 'Phone · 390 px' : 'Desktop · 1280 px'}</span>`}<div class="frame ${f}${exp && !screen.fixed ? ' export' : ''}">${screen.html(f)}</div></div>`,
    )
    .join('')
  document.querySelector('.viewer').classList.toggle('exporting', exp)
  fit()
}

function go(id) {
  view.s = id
  if (location.hash.slice(1) !== id) location.hash = id
  else render()
}

function step(by) {
  const i = SCREENS.findIndex((x) => x.id === document.getElementById('screen').value)
  go(SCREENS[(i + by + SCREENS.length) % SCREENS.length].id)
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('screen').addEventListener('change', (e) => go(e.target.value))
  document.getElementById('prev').addEventListener('click', () => step(-1))
  document.getElementById('next').addEventListener('click', () => step(1))
  for (const b of document.querySelectorAll('[data-set]'))
    b.addEventListener('click', () => {
      const [k, v] = b.dataset.set.split('=')
      view[k] = v
      render()
    })
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    step(e.key === 'ArrowRight' ? 1 : -1)
  })
  // Links inside screens use data-go to jump to another screen.
  document.getElementById('stage').addEventListener('click', (e) => {
    // Promotions: a poster opens its details in a sheet over the visible part of the frame.
    const card = e.target.closest('[data-promo]')
    if (card) {
      e.preventDefault()
      const frame = card.closest('.frame')
      const p = PROMO_SLIDES[Number(card.dataset.promo)]
      frame.querySelector('.promo-sheet')?.remove()
      frame.insertAdjacentHTML(
        'beforeend',
        `<div class="overlay promo-sheet" style="inset:auto 0;top:${frame.scrollTop}px;height:${frame.clientHeight}px">
          <div class="sheet stack" style="--gap:12px" role="dialog" aria-label="${p.title}">
            <div class="grabber"></div>
            <div class="row spread"><span class="when">${p.when}</span><button class="iconbtn" data-close aria-label="Close">${icon('x')}</button></div>
            <div class="sheet-poster">${p.poster}</div>
            <h3 class="display h3">${p.title}</h3>
            <p class="small sec">${p.text}</p>
            <p class="small muted">${p.fine}</p>
            <a class="btn block" data-go="${p.go}" href="#">${p.cta}</a>
          </div></div>`,
      )
      return
    }
    if (e.target.closest('[data-close]') || e.target.classList.contains('promo-sheet')) {
      e.target.closest('.frame').querySelector('.promo-sheet')?.remove()
      return
    }
    // Availability image: switch month, or "download" (the mock only confirms; artifacts cannot download).
    const mb = e.target.closest('[data-month]')
    if (mb) {
      const fr = mb.closest('.frame')
      const box = fr.querySelector('.availimg')
      const i = Math.max(
        0,
        Math.min(AV_MONTHS.length - 1, Number(box.dataset.mi) + Number(mb.dataset.month)),
      )
      box.dataset.mi = String(i)
      box.innerHTML = availImage(i)
      fr.querySelector('.mlabel').textContent = monthName(i)
      fr.querySelector('[data-month="-1"]').disabled = i === 0
      fr.querySelector('[data-month="1"]').disabled = i === AV_MONTHS.length - 1
      fr.querySelector('.dl-done').hidden = true
      return
    }
    const dl = e.target.closest('[data-download]')
    if (dl) {
      const fr = dl.closest('.frame')
      const i = Number(fr.querySelector('.availimg').dataset.mi)
      const note = fr.querySelector('.dl-done')
      note.textContent = `Saved cyberpunk-${MONTHS[AV_MONTHS[i].m].toLowerCase()}-${AV_MONTHS[i].y}.png (1080 × 1350)`
      note.hidden = false
      return
    }
    const link = e.target.closest('[data-go]')
    if (link) {
      e.preventDefault()
      go(link.dataset.go)
      document.getElementById('stage').scrollTo(0, 0)
    }
  })
  window.addEventListener('hashchange', () => {
    readHash()
    render()
  })
  window.addEventListener('resize', fit)
  readHash()
  render()
})
