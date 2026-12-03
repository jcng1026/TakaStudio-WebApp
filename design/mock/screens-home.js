// Home page (approved 3 Dec 2026) and the free-themes results it searches into.

const span = (s, e) => `left:${((s - 10) / 12) * 100}%;width:${((e - s) / 12) * 100}%`
const bar = (b, win) =>
  `<div class="bar wbar">${b.map(([s, e, k]) => `<i class="${k}" style="${span(s, e)}"></i>`).join('')}${win ? `<i class="win" style="${span(...win)}"></i>` : ''}</div>`

const RESULTS = [
  [
    'christmas',
    true,
    [[10, 13, 'res']],
    'ok',
    'Free for your whole time',
    'Own prices: Small Group from RM348',
  ],
  [
    'retro-bar',
    true,
    [[19, 21, 'res']],
    'ok',
    'Free for your whole time',
    'Reserved later, 19:00–21:00',
  ],
  [
    'classroom',
    false,
    [[16, 17, 'enq']],
    'warn',
    'Free, with 1 enquiry waiting for 16:00–17:00',
    'You can still ask for it; we review in order',
  ],
  ['cyberpunk', false, [[10, 22, 'res']], 'bad', 'Taken all day', ''],
]
const slotResults = () => `${pnav('themes')}
  <section class="wrap stack" style="--gap:20px;padding-top:16px">
    <div class="panel tight row spread wrapr" style="--gap:12px">
      <div class="row wrapr small" style="--gap:6px 18px"><span class="row" style="--gap:6px">${icon('calendar', 16)}Sat 12 Dec 2026</span><span class="row num" style="--gap:6px">${icon('clock', 16)}14:00–17:00 · 3 hours</span><span class="row" style="--gap:6px">${icon('users', 16)}6 people</span></div>
      <a class="btn sm ghost" data-go="home" href="#">Change</a>
    </div>
    <div class="stack" style="--gap:6px"><h1 class="display h2">3 themes are free for your time</h1>
      <p class="sec small">6 people for 3 hours fits Small Group, which includes 2 themes. Pick up to 2.</p></div>
    <div class="cols aside">
      <div>${RESULTS.map(([id, on, b, st, line, sub]) => {
        const t = theme(id)
        const taken = st === 'bad'
        return `<div class="res-row ${taken ? 'taken' : ''}">
          <div class="ph sq">${img(t.cover, t.pos, t.title)}</div>
          <div class="stack" style="--gap:8px;min-width:0">
            <div class="row wrapr" style="--gap:8px"><span class="strong">${t.title}</span>${t.state === 'limited' ? '<span class="tag warn">Until 31 Dec</span>' : ''}</div>
            ${bar(b, [14, 17])}
            <div class="row mono muted" style="justify-content:space-between;font-size:10px"><span>10:00</span><span>16:00</span><span>22:00</span></div>
            <div class="small">${status(st === 'ok' ? 'st-ok' : st === 'warn' ? 'st-warn' : 'st-bad', line)}</div>
            ${sub ? `<div class="small muted">${sub}</div>` : ''}
            ${taken ? `<div class="row wrapr" style="--gap:8px"><span class="small sec">Free instead:</span><span class="chip">Fri 11 Dec, all day</span><span class="chip">Sun 13 Dec, 10:00–12:00</span></div>` : ''}
          </div>
          ${taken ? '<span class="btn sm dis pick">Taken</span>' : `<label class="pick check small"><span class="box ${on ? 'on' : ''}">${on ? icon('check', 14) : ''}</span>${on ? 'Picked' : 'Pick'}</label>`}
        </div>`
      }).join('')}
        <p class="small muted" style="margin-top:12px">Ended themes aren't shown. Times are Malaysia time.</p></div>
      <div class="panel stack d-only" style="--gap:12px;position:sticky;top:80px">
        <span class="strong">Your pick</span>
        ${['christmas', 'retro-bar'].map((id) => `<div class="row" style="--gap:10px"><div class="ph" style="width:44px;height:44px;flex:none">${img(theme(id).cover, theme(id).pos)}</div><span class="small">${theme(id).title}</span></div>`).join('')}
        <div class="divider"></div>
        <div class="sum"><span class="sec">Small Group, 3 hours</span><span class="num">from RM328</span></div>
        <p class="small muted">The exact price depends on how many are students. You set that on the next step.</p>
        <a class="btn block" data-go="enquire" href="#">Enquire with these 2</a>
      </div>
    </div>
  </section>
  ${pfoot()}
  <div class="sticky-cta p-only"><div class="grow"><div class="small sec">2 themes picked</div><div class="num strong">from RM328</div></div><a class="btn" data-go="enquire" href="#">Enquire</a></div>`

// Promotions on the approved home. Real ones are posters uploaded in admin; slides 2 and 3 stand in for them.
const posterCard = (src, pos, big, line, sub) =>
  `<div class="ph promo-poster poster-d">${src ? img(src, pos) : ''}<div class="poster-text"><span class="mono">${sub}</span><b class="display">${big}</b><span>${line}</span></div></div>`
const PROMO_SLIDES = [
  {
    poster: `<div class="ph promo-poster">${img('promo/christmas-20.webp', '50% 50%', 'Christmas set offer, 20% off')}</div>`,
    when: '1–31 Dec 2026',
    title: 'Christmas set offer: 20% off',
    text: 'Our thank-you for a year of shoots. 20% off bookings on the Fantasy Christmas set this month.',
    fine: 'The discount is applied when we approve your enquiry.',
    cta: 'Book the Christmas set',
    go: 'theme',
  },
  {
    poster: posterCard(
      'retro-bar/1.webp',
      '50% 40%',
      'Full Studio',
      'Every set · 12 people · 7 hours',
      'Bring the whole crew',
    ),
    when: 'Any day',
    title: 'Take over the whole studio',
    text: 'Full Studio gives a crew of 12 every set for 7 hours, fitting room included. Extra people are RM50 each.',
    fine: 'RM712 adult, RM432 student; mixed groups pay one blended price.',
    cta: 'Plan a Full Studio day',
    go: 'enquire',
  },
  {
    poster: posterCard('', '', 'Gothic Chapel', 'Opens 15 Jan 2027', 'New limited-time set'),
    when: 'From 15 Jan 2027',
    title: 'New set: Gothic Chapel',
    text: 'Candles, stone arches and a long aisle. A limited run from 15 Jan to 28 Feb 2027.',
    fine: 'Photos of the set go up before opening day.',
    cta: 'See the calendar',
    go: 'calendar',
  },
]

// ---------- Home: studio front page with promotions and limited-time themes ----------
const homePage = () => {
  const xmas = theme('christmas')
  const hall = theme('halloween')
  const tile = (src, pos, title, note) =>
    `<a class="ph" data-go="theme" href="#">${img(src, pos, title)}<span class="cap"><b>${title}</b><span>${note}</span></span></a>`
  return `${pnav('themes')}
  <section class="wrap front">
    <div class="collage">
      ${tile('cyberpunk/3.webp', '50% 40%', 'Cyberpunk', 'Open')}
      ${tile('retro-bar/2.webp', '50% 45%', 'Retro Bar', 'Open')}
      ${tile('fantasy-christmas-theme/1.webp', '50% 62%', 'Fantasy Christmas', 'Until 31 Dec')}
    </div>
    <div class="copy stack" style="--gap:20px">
      <h1 class="display h1">Themed photo sets for cosplay and portraits</h1>
      <p class="lead">Rooms in the Klang Valley, from a neon reactor to a candlelit bar. Book by the hour, or bring the whole crew.</p>
      <form class="quick" onsubmit="return false">
        <label class="field"><span>Date</span><div class="input">Sat 12 Dec<span class="end">${icon('calendar', 16)}</span></div></label>
        <label class="field"><span>People</span><div class="input num">6<span class="end">${icon('chevronD', 16)}</span></div></label>
        <a class="btn" data-go="slot-results" href="#">See free themes</a>
      </form>
      <a class="link small" data-go="calendar" href="#" style="align-self:flex-start">Or open the full calendar</a>
    </div>
  </section>

  <section class="cream cream-band">
    <div class="wrap">
      <div class="row spread" style="margin-bottom:16px;--gap:12px"><h2 class="display h2">Promotions</h2><span class="small muted">${PROMO_SLIDES.length} running</span></div>
      <div class="strip">${PROMO_SLIDES.map(
        (p, i) =>
          `<a class="pcard2" data-promo="${i}" href="#" aria-label="${p.title}: see details">${p.poster}<span class="d">${p.when}</span><span class="t">${p.title}</span></a>`,
      ).join('')}</div>
      <p class="small muted p-only" style="margin-top:12px">Swipe for more · tap a poster for details</p>
      <p class="small muted d-only" style="margin-top:12px">Select a poster for details</p>
    </div>
  </section>

  <section class="wrap section">
    <div class="row spread wrapr" style="margin-bottom:16px;--gap:8px"><h2 class="display h2">Limited-time themes</h2><span class="small muted">Here for a short run, then gone</span></div>
    <div class="limited">
      <a class="ltile big" data-go="theme" href="#">
        <div class="ph">${img(xmas.photos[3], '50% 58%', xmas.title)}</div>
        <div class="row spread wrapr" style="--gap:8px"><h3 class="display h3">${xmas.title}</h3><span class="tag warn">Until 31 Dec</span></div>
        <div class="daysleft" aria-label="29 of 31 days left"><i style="width:94%"></i></div>
        <div class="row spread small"><span class="sec">29 days left</span><span class="num sec">Basic from <span class="ink">RM190</span> first hour</span></div>
        <p class="small sec">${xmas.blurb}</p>
      </a>
      <a class="ltile" data-go="home" href="#">
        <div class="ph soon-ph">${icon('sparkle', 22)}<span class="small">Photos soon</span></div>
        <div class="row spread wrapr" style="--gap:8px"><h3 class="display h3">Gothic Chapel</h3><span class="tag accent">Opens 15 Jan</span></div>
        <p class="small sec">Candles, stone arches and a long aisle. Runs 15 Jan to 28 Feb 2027.</p>
      </a>
      <a class="ltile" data-go="theme-ended" href="#">
        <div class="ph ended">${img(hall.cover, hall.pos, hall.title)}</div>
        <div class="row spread wrapr" style="--gap:8px"><h3 class="display h3">${hall.title}</h3><span class="tag">Ended 30 Nov</span></div>
        <p class="small sec">Ran 1 Oct to 30 Nov 2026. Still here to look at, no longer bookable.</p>
      </a>
    </div>
  </section>
  ${themesSection('All themes')}
  ${packagesSection()}
  ${howSection()}
  ${pfoot()}`
}
SCREENS.splice(
  0,
  0,
  {
    id: 'home',
    group: 'Public',
    title: 'Home',
    note: 'Collage and date search, promotions (poster strip), limited-time themes, then all themes, packages and how booking works',
    html: homePage,
  },
  {
    id: 'slot-results',
    group: 'Public',
    title: 'Free themes for a time slot',
    note: 'Results of the home page date search: which themes are free, what is taken, and picking themes for the package',
    html: slotResults,
  },
)
