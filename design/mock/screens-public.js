// Public screens: what customers see. Each screen's html() returns markup that adapts to its frame width.

const pnav = (on) => `
  <header class="pnav">
    <a class="brand" data-go="home" href="#">${logo()}${wordmark()}</a>
    <a class="nl d-only ${on === 'themes' ? 'on' : ''}" data-go="home" href="#">Themes</a>
    <a class="nl d-only ${on === 'calendar' ? 'on' : ''}" data-go="calendar" href="#">Calendar</a>
    <a class="nl d-only" data-go="home" href="#">Packages</a>
    <a class="nl d-only" data-go="home" href="#">How to book</a>
    <a class="iconbtn" href="#" aria-label="Instagram">${icon('instagram')}</a>
    <a class="iconbtn p-only" href="#" aria-label="Menu">${icon('menu', 20)}</a>
  </header>`

const pfoot = () => `
  <footer class="pfoot">
    <div class="cols c3">
      <div class="stack" style="--gap:10px"><div class="brand" style="flex:none">${logo()}${wordmark()}</div>
        <p>Themed photo studio for cosplay and portraits in the Klang Valley.</p></div>
      <div class="stack" style="--gap:6px"><div class="label">Hours</div><p class="num">Daily 10:00 to 22:00</p><p>Closed on public holidays</p></div>
      <div class="stack" style="--gap:6px"><div class="label">Address</div><p>Shared on your status page once your booking is reserved</p>
        <a class="link" href="#">${icon('instagram', 14)} Message us on Instagram</a></div>
    </div>
  </footer>`

const themeCard = (t, go = 'theme') => {
  const [cls, label] = STATE[t.state]
  return `<a class="tcard" data-go="${t.state === 'ended' ? 'theme-ended' : go}" href="#" style="text-decoration:none">
    <div class="ph r45 ${t.state === 'ended' ? 'ended' : ''}">${img(t.cover, t.pos, t.title)}<span class="idx">${t.no}</span></div>
    <div class="t">${t.title}</div>
    <div class="m">${status(cls, t.state === 'open' ? label : t.note + (t.state === 'ended' ? ' · view only' : ''))}</div></a>`
}

const PACKAGES = [
  [
    'Basic',
    '4 people',
    '1 theme',
    'By the hour',
    'RM170',
    'first hour, then RM120/h',
    'RM120',
    'first hour, then RM70/h',
  ],
  ['Small Group', '6 people', '2 themes', '3 hours', 'RM328', '', 'RM208', ''],
  ['Medium Group', '9 people', '3 themes', '5 hours', 'RM520', '', 'RM320', ''],
  ['Full Studio', '12 people', 'All themes', '7 hours', 'RM712', '', 'RM432', ''],
]

// Sections shared by every home layout.
const themesSection = (title = 'Themes') => `
    <section class="wrap section">
      <div class="row spread wrapr" style="--gap:16px;margin-bottom:16px">
        <h2 class="display h2">${title} <span class="mono muted">5 sets</span></h2>
        <div class="chips"><span class="chip on">All</span><span class="chip">Open</span><span class="chip">Limited time</span><span class="chip">Upcoming</span><span class="chip">Ended</span></div>
      </div>
      <div class="tgrid">${THEMES.map((x) => themeCard(x)).join('')}
        <div class="tcard"><div class="ph r45" style="display:grid;place-items:center;text-align:center;border:1px dashed var(--line);background:transparent"><div class="stack" style="--gap:6px;padding:16px">${icon('sparkle')}<span class="small sec">Gothic Chapel</span><span class="mono muted">From 15 Jan 2027</span></div></div>
          <div class="t">Gothic Chapel</div><div class="m">${status('st-info', 'Upcoming · photos soon')}</div></div>
      </div>
    </section>`
const packagesSection = () => `
    <section class="wrap section">
      <h2 class="display h2" style="margin-bottom:8px">Packages</h2>
      <p class="sec small" style="margin-bottom:16px">Prices cover the whole group. Head counts include photographers, models and helpers. The fitting room is included.</p>
      <div class="cols c4">${PACKAGES.map(
        (p) => `
        <div class="panel stack" style="--gap:12px">
          <div class="row spread"><div class="strong">${p[0]}</div><span class="mono muted">${p[3]}</span></div>
          <div class="row small sec" style="--gap:14px"><span class="row" style="--gap:6px">${icon('users', 16)}${p[1]}</span><span class="row" style="--gap:6px">${icon('image', 16)}${p[2]}</span></div>
          <div class="divider"></div>
          <div class="pc2"><div><div class="label">Adult</div><div class="num" style="font-size:22px">${p[4]}</div>${p[5] ? `<div class="mono muted">${p[5]}</div>` : ''}</div>
            <div><div class="label">Student</div><div class="num" style="font-size:22px">${p[6]}</div>${p[7] ? `<div class="mono muted">${p[7]}</div>` : ''}</div></div>
        </div>`,
      ).join('')}
      </div>
      <p class="small sec" style="margin-top:12px">Extra people RM50 each. Mixed adult and student groups pay one blended price. Some limited-time themes have their own prices.</p>
    </section>`
const howSection = () => `
    <section class="wrap section">
      <h2 class="display h2" style="margin-bottom:16px">How booking works</h2>
      <div class="cols c4">${[
        ['calendar', 'Pick a theme and time', 'Free and taken times are on the calendar.'],
        [
          'send',
          'Send an enquiry',
          'Tell us who is coming and any special requests. You get a private status link.',
        ],
        ['receipt', 'Pay after approval', 'We review it. Pay in full by DuitNow QR within 2 days.'],
        [
          'pin',
          'Get the address',
          'Once paid, your booking is reserved and the address appears on your status page.',
        ],
      ]
        .map(
          (s, i) =>
            `<div class="stack" style="--gap:8px"><div class="row" style="--gap:10px"><span class="mono ink">0${i + 1}</span><span class="sec">${icon(s[0])}</span></div><div class="strong">${s[1]}</div><p class="small sec">${s[2]}</p></div>`,
        )
        .join('')}
      </div>
    </section>`

// ---------- Home ----------
// ---------- Theme detail ----------
function themeDetail(t) {
  const ended = t.state === 'ended'
  const days = [
    ['Thu 3', [[14, 18, 'res']]],
    [
      'Fri 4',
      [
        [10, 13, 'enq'],
        [19, 22, 'res'],
      ],
    ],
    [
      'Sat 5',
      [
        [11, 16, 'res'],
        [17, 20, 'enq'],
      ],
    ],
    ['Sun 6', [[13, 19, 'res']]],
    ['Mon 7', []],
    ['Tue 8', []],
    ['Wed 9', [[18, 22, 'enq']]],
  ]
  return `${pnav('themes')}
  <div class="wrap d-only" style="padding-top:8px"><span class="mono muted">Themes / ${t.title}</span></div>
  <section class="detail">
    <div class="gallery">
      <div class="ph main ${ended ? 'ended' : ''}">${img(t.photos[0], t.pos, t.title)}
        <div class="p-only" style="position:absolute;left:0;right:0;bottom:14px"><div class="dots">${t.photos.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div></div></div>
      <div class="gthumbs d-only">${t.photos
        .slice(1, 4)
        .map((p) => `<div class="ph ${ended ? 'ended' : ''}">${img(p)}</div>`)
        .join('')}</div>
    </div>
    <div class="info stack" style="--gap:20px">
      ${ended ? `<div class="note-box warn">${icon('alert')}<div><div class="strong">This theme ended on 30 Nov 2026</div><div class="sec small">You can still look around, but it can't be booked. See the themes that are open now.</div></div></div>` : ''}
      <div class="stack" style="--gap:10px">
        <div class="label">Set ${t.no} · ${status(STATE[t.state][0], ended ? 'Ended' : t.note)}</div>
        <h1 class="display h1">${t.title}</h1>
        <p class="sec">${t.blurb}</p>
        <div class="row wrapr" style="--gap:8px">${t.tags.map((g) => `<span class="tag">${g}</span>`).join('')}</div>
      </div>
      <div class="cols c2" style="gap:20px">
        <div class="stack" style="--gap:8px"><div class="label">Props in the set</div><ul class="small" style="list-style:none">${t.props.map((p) => `<li class="row" style="--gap:8px;padding:3px 0"><span class="ink">${icon('check', 16)}</span>${p}</li>`).join('')}</ul></div>
        <div class="stack" style="--gap:8px"><div class="label">Good to know</div>
          <div class="small stack" style="--gap:6px"><div class="row" style="--gap:8px"><span class="sec">${icon('clock', 16)}</span>Daily 10:00 to 22:00</div><div class="row" style="--gap:8px"><span class="sec">${icon('calendar', 16)}</span>${ended ? '1 Oct to 30 Nov 2026' : 'Open all year'}</div><div class="row" style="--gap:8px"><span class="sec">${icon('users', 16)}</span>Fitting room included</div><div class="row" style="--gap:8px"><span class="sec">${icon('lock', 16)}</span>Bring your own lights</div></div></div>
      </div>
      <div class="panel tight">
        <table class="table small"><thead><tr><th>Package</th><th class="r">Adult</th><th class="r">Student</th></tr></thead><tbody>
          ${PACKAGES.map((p) => `<tr><td>${p[0]} <span class="mono muted">· ${p[3]}</span></td><td class="r num">${p[4]}</td><td class="r num">${p[6]}</td></tr>`).join('')}</tbody></table>
      </div>
      ${
        ended
          ? ''
          : `<div class="stack" style="--gap:6px"><div class="row spread"><div class="label">Next 7 days</div><a class="link small" data-go="calendar" href="#">Full calendar</a></div>
        ${days.map(([d, b]) => `<div class="daybar"><span class="mono">${d}</span><div class="bar">${b.map(([s, e, k]) => `<i class="${k}" style="left:${((s - 10) / 12) * 100}%;width:${((e - s) / 12) * 100}%"></i>`).join('')}</div></div>`).join('')}
        <div class="legend" style="margin-top:6px"><span><i class="free"></i>Free</span><span><i class="enq"></i>Enquired</span><span><i class="res"></i>Reserved</span></div></div>`
      }
      <div class="row d-only" style="--gap:16px;display:flex">${ended ? `<span class="btn dis">${icon('lock', 16)} Booking closed</span><a class="link" data-go="home" href="#">See open themes</a>` : `<a class="btn" data-go="enquire" href="#">Enquire</a><a class="btn ghost" data-go="calendar" href="#">Check availability</a>`}</div>
    </div>
  </section>
  <div class="sticky-cta p-only">${ended ? `<span class="btn dis block">${icon('lock', 16)} Booking closed</span>` : `<div class="grow"><div class="mono muted">From</div><div class="num strong">RM170 first hour</div></div><a class="btn" data-go="enquire" href="#">Enquire</a>`}</div>
  ${pfoot()}`
}
SCREENS.push({
  id: 'theme',
  group: 'Public',
  title: 'Theme detail',
  note: 'Gallery, props, prices and the next 7 days at a glance',
  html: () => themeDetail(theme('cyberpunk')),
})
SCREENS.push({
  id: 'theme-ended',
  group: 'Public',
  title: 'Theme detail · ended',
  note: 'Expired themes stay viewable with a warning; booking is disabled',
  html: () => themeDetail(theme('halloween')),
})

// ---------- Availability calendar ----------
const BOOK = {
  3: [[14, 18, 'res']],
  4: [
    [10, 13, 'enq'],
    [19, 22, 'res'],
  ],
  5: [
    [11, 16, 'res'],
    [17, 20, 'enq'],
  ],
  6: [[13, 19, 'res']],
  9: [[18, 22, 'enq']],
  10: [
    [15, 16, 'res'],
    [18, 20, 'enq'],
  ],
  12: [[10, 22, 'res']],
  13: [
    [12, 17, 'res'],
    [17, 21, 'enq'],
  ],
  17: [[15, 19, 'enq']],
  19: [
    [10, 16, 'res'],
    [16, 20, 'res'],
  ],
  20: [[13, 18, 'res']],
  24: [[14, 20, 'enq']],
  26: [[11, 15, 'res']],
  27: [[16, 21, 'res']],
}
const hh = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const wdOf = (d) => WD[(d + 0) % 7] // 1 Dec 2026 is a Tuesday

SCREENS.push({
  id: 'calendar',
  group: 'Public',
  title: 'Availability calendar',
  note: 'Filter by theme; reserved and enquired time without names; tap free time to enquire',
  html: () => {
    const cells = []
    for (let i = 0; i < 35; i++) {
      const d = i - 0 // grid starts Mon 30 Nov
      const day = i === 0 ? 30 : i > 31 ? i - 31 : i
      const out = i === 0 || i > 31
      const b = out ? [] : BOOK[day] || []
      cells.push(`<div class="${out ? 'out' : ''} ${!out && day < 2 ? 'past' : ''} ${!out && day === 2 ? 'today' : ''} ${!out && day === 25 ? 'blackout' : ''}" ${!out && day === 10 ? 'style="box-shadow:inset 0 0 0 1px var(--accent)"' : ''}>
        <span class="d">${day}</span>${!out && day === 25 ? '<span class="slot" style="color:var(--muted)">Closed</span>' : ''}${b.map(([s, e, k]) => `<span class="slot ${k}">${hh(s)}–${hh(e)}</span>`).join('')}</div>`)
      void d
    }
    const dayPanel = `
      <div class="panel stack" style="--gap:14px">
        <div class="row spread"><div><div class="label">Selected day</div><div class="strong" style="font-size:18px">Thu 10 Dec 2026</div></div><span class="tag">Cyberpunk</span></div>
        <div class="legend"><span><i class="free"></i>Free</span><span><i class="enq"></i>Enquired</span><span><i class="res"></i>Reserved</span></div>
        <div class="times">${[10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 17.5, 18, 18.5, 19, 19.5, 20, 20.5, 21, 21.5].map((h) => `<span class="${h >= 15 && h < 16 ? 'res' : h >= 18 && h < 20 ? 'enq' : h >= 12 && h < 14 ? 'on' : ''}">${hh(h)}</span>`).join('')}</div>
        <p class="small sec">Free 10:00–15:00 and 16:00–22:00. 18:00–20:00 has an enquiry waiting for review; you can still ask for it.</p>
        <div class="note-box">${icon('info')}<div class="small">You picked <b>12:00–14:00</b> (2 hours).</div></div>
        <a class="btn block" data-go="enquire" href="#">Enquire for 12:00–14:00</a>
      </div>`
    return `${pnav('calendar')}
    <section class="wrap stack" style="--gap:16px;padding-top:16px">
      <div class="row spread wrapr" style="--gap:12px">
        <h1 class="display h2">Availability</h1>
        <div class="chips"><span class="chip">All themes</span><span class="chip on">Cyberpunk</span><span class="chip">Fantasy Christmas</span><span class="chip">Retro Bar</span><span class="chip">Japanese Classroom</span></div>
      </div>
      <div class="row spread"><div class="row" style="--gap:4px"><span class="iconbtn">${icon('chevronL')}</span><span class="strong">December 2026</span><span class="iconbtn">${icon('chevronR')}</span></div>
        <div class="legend d-only" style="display:flex"><span><i class="free"></i>Free</span><span><i class="enq"></i>Enquired</span><span><i class="res"></i>Reserved</span></div></div>
      <div class="cols aside">
        <div class="d-only" style="display:block"><div class="month">${WD.map((w) => `<div class="wd">${w}</div>`).join('')}${cells.join('')}</div>
          <p class="small muted" style="margin-top:10px">Times are Malaysia time. Names and details of other bookings are never shown.</p></div>
        <div class="p-only stack" style="--gap:2px">
          <div class="daybar" style="color:var(--muted)"><span></span><div class="row spread mono" style="font-size:10px"><span>10:00</span><span>16:00</span><span>22:00</span></div></div>
          ${Array.from({ length: 14 }, (_, i) => i + 2)
            .map(
              (d) =>
                `<div class="daybar ${d === 2 ? 'today' : ''}" ${d === 10 ? 'style="background:var(--accent-soft);margin:0 -8px;padding:5px 8px;border-radius:6px"' : ''}><span class="mono">${wdOf(d)} ${d}</span><div class="bar">${(BOOK[d] || []).map(([s, e, k]) => `<i class="${k}" style="left:${((s - 10) / 12) * 100}%;width:${((e - s) / 12) * 100}%"></i>`).join('')}</div></div>`,
            )
            .join('')}
          <a class="link small" href="#" style="padding:8px 0">Show 16–31 Dec</a>
        </div>
        ${dayPanel}
      </div>
      <div class="p-only stack" style="--gap:8px"><div class="label">Booked this month</div>
        <div class="list small">${Object.entries(BOOK)
          .slice(0, 6)
          .map(
            ([d, b]) =>
              `<div class="row spread"><span class="mono">${wdOf(+d)} ${d} Dec</span><span class="row" style="--gap:8px">${b.map(([s, e, k]) => `<span class="slot ${k}" style="margin:0">${hh(s)}–${hh(e)}</span>`).join('')}</span></div>`,
          )
          .join('')}</div></div>
    </section>
    ${pfoot()}`
  },
})

// ---------- Enquiry form ----------
const sectionHead = (n, title, hint = '') =>
  `<div class="row spread" style="margin-bottom:12px"><div class="row" style="--gap:10px"><span class="mono ink">${n}</span><span class="strong">${title}</span></div>${hint ? `<span class="small muted">${hint}</span>` : ''}</div>`
const person = (role, nick, student) =>
  `<div class="row" style="--gap:10px"><span class="mono muted" style="width:92px">${role}</span><div class="input grow" style="min-height:40px">${nick}</div><label class="check small"><span class="box ${student ? 'on' : ''}">${student ? icon('check', 14) : ''}</span>Student</label></div>`

function enquirySummary() {
  return `<div class="panel stack" style="--gap:12px">
    <div class="label">Your enquiry</div>
    <div class="row" style="--gap:12px"><div class="ph" style="width:64px;height:64px;flex:none">${img('cyberpunk/3.webp')}</div><div class="small"><div class="strong">Small Group · 2 themes</div><div class="sec">Cyberpunk, Retro Bar</div><div class="sec num">Thu 10 Dec · 12:00–15:00</div></div></div>
    <div class="divider"></div>
    <div class="sum"><span class="sec">Small Group, 6 people</span><span class="num">RM328 / RM208</span></div>
    <div class="sum"><span class="sec">4 adults, 2 students</span><span class="num mono">(4×328 + 2×208) ÷ 6</span></div>
    <div class="sum"><span class="sec">Extra people</span><span class="num">0</span></div>
    <div class="sum total"><span>Estimated total</span><span class="num">RM288</span></div>
    <p class="small muted">Nothing to pay yet. We review your enquiry first, then you have 2 days to pay in full.</p>
  </div>`
}

SCREENS.push({
  id: 'enquire',
  group: 'Public',
  title: 'Enquiry form',
  note: 'Package, themes, time, participants, NSFW, requests, contact; collision and partly-reserved warnings; live price. Direct enquiry links open this form pre-filled.',
  html: () => `${pnav('themes')}
  <section class="wrap" style="padding-top:16px">
    <h1 class="display h2" style="margin-bottom:6px">Enquire</h1>
    <p class="sec small" style="margin-bottom:20px">Takes about 3 minutes. You'll get a private link to follow your enquiry.</p>
    <div class="cols aside">
      <div class="stack" style="--gap:28px">
        <div>${sectionHead('01', 'Package')}
          <div class="cols c2" style="gap:8px">${PACKAGES.map((p, i) => `<label class="opt ${i === 1 ? 'on' : ''}"><span class="radio ${i === 1 ? 'on' : ''}"></span><div class="small"><div class="strong">${p[0]}</div><div class="sec">${p[1]} · ${p[2]} · ${p[3]}</div></div><span class="num small" style="margin-left:auto">${p[4]}</span></label>`).join('')}</div></div>

        <div>${sectionHead('02', 'Date and time')}
          <div class="cols c3" style="gap:12px">
            <label class="field"><span>Date</span><div class="input">Thu 10 Dec 2026<span class="end">${icon('calendar', 16)}</span></div></label>
            <label class="field"><span>Start</span><div class="input">12:00<span class="end">${icon('chevronD', 16)}</span></div></label>
            <label class="field"><span>End</span><div class="input">15:00<span class="end">${icon('chevronD', 16)}</span></div><small>3 hours, included in Small Group</small></label>
          </div>
          <div class="note-box warn" style="margin-top:12px">${icon('alert')}<div class="small"><div class="strong">2 other enquiries overlap this time</div><div class="sec">You can still send yours. We review them in order, and only one can be confirmed.</div></div></div></div>

        <div>${sectionHead('03', 'Themes', 'Pick 2')}
          <div class="stack" style="--gap:8px">
            <label class="opt on"><span class="box on">${icon('check', 14)}</span><div class="ph" style="width:48px;height:48px;flex:none">${img('cyberpunk/3.webp')}</div><div class="small grow"><div class="strong">Cyberpunk</div><div class="sec">Free for your whole time</div></div></label>
            <label class="opt on"><span class="box on">${icon('check', 14)}</span><div class="ph" style="width:48px;height:48px;flex:none">${img('retro-bar/2.webp')}</div><div class="small grow"><div class="strong">Retro Bar</div><div class="sec">Free for your whole time</div></div></label>
            <div class="opt" style="flex-direction:column;align-items:stretch"><div class="row" style="--gap:12px"><span class="box"></span><div class="ph" style="width:48px;height:48px;flex:none">${img('fantasy-christmas-theme/3.webp', '50% 62%')}</div><div class="small grow"><div class="strong">Fantasy Christmas</div><div class="sec">${status('st-warn', 'Partly reserved')}</div></div></div>
              <div class="note-box" style="margin-top:4px"><div class="small stack" style="--gap:8px"><div>Fantasy Christmas is reserved <b>13:00–14:00</b> on this day. It's free 12:00–13:00 and 14:00–15:00.</div><div class="row wrapr" style="--gap:8px"><span class="btn sm quiet">Yes, I'm aware</span><span class="btn sm ghost">I'll pick another theme</span></div></div></div></div>
            <label class="opt dis"><span class="sec">${icon('lock', 18)}</span><div class="ph" style="width:48px;height:48px;flex:none">${img('japanese-classroom/retouch_2026.webp', '50% 88%')}</div><div class="small grow"><div class="strong">Japanese Classroom</div><div class="sec">Reserved for your whole time</div></div></label>
          </div></div>

        <div>${sectionHead('04', 'Who is coming', '6 of 6')}
          <div class="row wrapr" style="--gap:12px;margin-bottom:12px">${[
            ['Models', 2],
            ['Photographers', 2],
            ['Helpers', 2],
          ]
            .map(
              ([r, n]) =>
                `<div class="row" style="--gap:8px"><span class="small sec">${r}</span><span class="stepper"><span>−</span><b class="num">${n}</b><span>+</span></span></div>`,
            )
            .join('')}</div>
          <div class="stack" style="--gap:8px">${person('Model', 'Rei', false)}${person('Model', 'Kuro', true)}${person('Photographer', 'Jin', false)}${person('Photographer', 'Mika', true)}${person('Helper', 'Ash', false)}${person('Helper', '<span class="muted">Nickname</span>', false)}</div>
          <div class="row spread small" style="margin-top:12px"><span class="sec">Extra people above 6 <span class="muted">· RM50 each</span></span><span class="stepper"><span>−</span><b class="num">0</b><span>+</span></span></div></div>

        <div>${sectionHead('05', 'Your own equipment')}
          <label class="field"><div class="input area">2 LED tube lights, 1 strobe with softbox</div><small>The studio doesn't lend lights or cameras.</small></label></div>

        <div>${sectionHead('06', 'NSFW content')}
          <div class="stack" style="--gap:8px">
            <label class="opt"><span class="radio"></span><div class="small strong">No</div></label>
            <label class="opt on" style="flex-direction:column;align-items:stretch"><div class="row" style="--gap:12px"><span class="radio on"></span><div class="small strong">Yes</div></div>
              <div class="chips" style="padding-left:32px;flex-wrap:wrap"><span class="chip on">Slight · suggestive</span><span class="chip">Moderate · lewd</span><span class="chip">Heavy · explicit</span></div></label>
            <p class="small muted row" style="--gap:6px">${icon('eyeOff', 14)} Only the studio team can see this.</p></div></div>

        <div>${sectionHead('07', 'Special requests')}
          <label class="field"><div class="input area">Could the smoke machine run for the last hour?</div></label>
          <div class="row" style="--gap:8px;margin-top:8px"><div class="ph" style="width:72px;height:72px">${img('cyberpunk/1.webp')}</div><div class="upload" style="width:72px;height:72px;padding:0;display:grid;place-items:center">${icon('plus')}</div><span class="small muted">Up to 3 reference images</span></div></div>

        <div>${sectionHead('08', 'Contact')}
          <div class="cols c3" style="gap:12px">
            <label class="field err"><span>Instagram handle</span><div class="input"><span class="muted">@</span>rei cosplay</div><small>No spaces in Instagram handles</small></label>
            <label class="field"><span>Name</span><div class="input">Rei Tan</div></label>
            <label class="field"><span>Phone</span><div class="input num">012-345 6789</div></label>
          </div></div>

        <div class="stack" style="--gap:10px">
          <label class="check"><span class="box on">${icon('check', 14)}</span><span>I agree to the <a class="link" href="#">booking terms</a> <span class="mono muted">v3</span></span></label>
          <label class="check"><span class="box on">${icon('check', 14)}</span><span>I've read the <a class="link" href="#">privacy notice</a></span></label>
          <div class="input" style="width:300px;max-width:100%;justify-content:space-between"><span class="row small" style="--gap:8px"><span class="box on">${icon('check', 14)}</span>Verified human</span><span class="mono muted">Turnstile</span></div>
        </div>
        <a class="btn d-only" data-go="submitted" href="#" style="align-self:flex-start;width:max-content;display:inline-flex">Send enquiry</a>
      </div>
      <div class="d-only" style="display:block;position:sticky;top:80px">${enquirySummary()}</div>
    </div>
  </section>
  <div class="sticky-cta p-only" style="margin-top:24px"><div class="grow"><div class="mono muted">Estimated</div><div class="num strong">RM288</div></div><a class="btn" data-go="submitted" href="#">Send enquiry</a></div>`,
})

// ---------- Enquiry sent ----------
SCREENS.push({
  id: 'submitted',
  group: 'Public',
  title: 'Enquiry sent',
  note: 'The private status link is the only way back, so it is front and centre',
  html: () => `${pnav('themes')}
  <section class="wrap" style="padding-top:40px;max-width:640px;margin:0 auto">
    <div class="stack" style="--gap:16px">
      <span class="ink">${icon('check', 32)}</span>
      <h1 class="display h2">Enquiry sent</h1>
      <p class="sec">We'll review it, usually within a day. Everything happens on your private status page.</p>
      <div class="panel stack" style="--gap:12px">
        <div class="label">Your status link</div>
        <div class="input mono" style="font-size:13px;word-break:break-all;padding:10px 12px">book.example.my/s/7Hq2xK9mPf4LwR8nT3vZ</div>
        <div class="row wrapr" style="--gap:8px"><span class="btn quiet sm">${icon('copy', 16)} Copy link</span></div>
        <div class="note-box warn">${icon('alert')}<div class="small">Save this link. It's the only way back to your enquiry, and nobody else can see it.</div></div>
      </div>
      <div class="stack" style="--gap:10px">
        <div class="label">What happens next</div>
        ${[
          ['We review your enquiry', 'Approved or not, the reason shows on your status page'],
          ['Pay within 2 days of approval', 'DuitNow QR or cash, then upload your receipt'],
          ['Booking reserved', 'The address and arrival notes appear on your status page'],
        ]
          .map(
            (s, i) =>
              `<div class="row top small" style="--gap:12px"><span class="mono ink">0${i + 1}</span><div><div class="strong">${s[0]}</div><div class="sec">${s[1]}</div></div></div>`,
          )
          .join('')}
      </div>
      <a class="btn" data-go="status-pending" href="#" style="align-self:flex-start;width:max-content">Open my status page</a>
    </div>
  </section>${pfoot()}`,
})

// ---------- Status pages ----------
const STEPS = ['Sent', 'Approved', 'Paid', 'Reserved']
const timeline = (at) =>
  `<div class="row" style="--gap:6px">${STEPS.map((s, i) => `<div class="grow stack" style="--gap:6px"><div style="height:3px;border-radius:2px;background:${i <= at ? 'var(--accent)' : 'var(--s3)'}"></div><span class="mono ${i <= at ? '' : 'muted'}" style="font-size:11px">${s}</span></div>`).join('')}</div>`
const bookingBox = () => `<div class="panel stack" style="--gap:12px">
  <div class="row" style="--gap:12px"><div class="ph" style="width:56px;height:56px;flex:none">${img('cyberpunk/3.webp')}</div><div class="small"><div class="strong">Small Group · Cyberpunk, Retro Bar</div><div class="sec num">Thu 10 Dec 2026 · 12:00–15:00</div></div></div>
  <dl class="kv small"><dt>People</dt><dd>2 models, 2 photographers, 2 helpers</dd><dt>Bringing</dt><dd>2 LED tubes, 1 strobe</dd><dt>Request</dt><dd>Smoke machine for the last hour</dd></dl></div>`
const statusPage = (state, at, body) => `${pnav('')}
  <section class="wrap" style="padding-top:16px">
    <div class="cols aside">
      <div class="stack" style="--gap:20px">
        <div class="stack" style="--gap:8px"><div class="label">Enquiry · @rei.cosplay</div><h1 class="display h2">${state}</h1></div>
        ${timeline(at)}
        ${body}
      </div>
      <div class="stack" style="--gap:16px">${bookingBox()}<a class="btn ghost block" href="#">${icon('instagram', 16)} Message us</a></div>
    </div>
  </section>${pfoot()}`

SCREENS.push({
  id: 'status-pending',
  group: 'Public',
  title: 'Status · pending review',
  note: 'Private page per enquiry; shows an overlap notice when someone else enquires the same time',
  html: () =>
    statusPage(
      'Waiting for review',
      0,
      `
    <div class="note-box warn">${icon('alert')}<div class="small"><div class="strong">Someone else asked for an overlapping time</div><div class="sec">Another enquiry covers part of 12:00–15:00 on Cyberpunk. We review them in order. You'll see the result here.</div></div></div>
    <div class="panel stack" style="--gap:6px"><div class="label">Estimated price</div>
      <div class="sum"><span class="sec">Small Group, blended for 4 adults and 2 students</span><span class="num">RM288</span></div>
      <p class="small muted">The final price is set when we approve.</p></div>`,
    ),
})
SCREENS.push({
  id: 'status-pay',
  group: 'Public',
  title: 'Status · approved, pay now',
  note: 'Price breakdown with the studio’s line items, payment deadline, DuitNow QR and receipt upload',
  html: () =>
    statusPage(
      'Approved · pay to reserve',
      1,
      `
    <div class="note-box info">${icon('clock')}<div class="small"><div class="strong">Pay by Fri 4 Dec, 18:00</div><div class="sec">1 day 23 hours left. After that the time is released.</div></div></div>
    <div class="panel stack" style="--gap:4px"><div class="label" style="margin-bottom:6px">Price</div>
      <div class="sum"><span class="sec">Small Group, 4 adults and 2 students</span><span class="num">RM288.00</span></div>
      <div class="sum"><span class="sec">Smoke machine refill</span><span class="num">RM20.00</span></div>
      <div class="sum"><span class="sec">Returning customer</span><span class="num">−RM10.00</span></div>
      <div class="sum total"><span>Total</span><span class="num">RM298.00</span></div></div>
    <div class="panel"><div class="row top wrapr" style="--gap:20px">${qr()}
      <div class="stack grow" style="--gap:10px;min-width:200px"><div class="label">Pay by DuitNow QR</div><p class="small sec">Scan with any banking app and pay <b style="color:var(--text)">RM298.00</b>. Then upload the receipt screenshot.</p>
        <div class="upload">${icon('upload')}<div style="margin-top:6px">Upload receipt</div><div class="small muted">PNG or JPG, up to 5 MB</div></div>
        <p class="small muted">Paying cash? Message us on Instagram.</p></div></div></div>`,
    ),
})
SCREENS.push({
  id: 'status-reserved',
  group: 'Public',
  title: 'Status · reserved, address shown',
  note: 'The address and arrival notes appear only while reserved, until 24 hours after the shoot',
  html: () =>
    statusPage(
      'Reserved',
      3,
      `
    <div class="note-box ok">${icon('check')}<div class="small"><div class="strong">Payment received. See you on Thu 10 Dec at 12:00.</div></div></div>
    <div class="panel stack" style="--gap:12px;border-color:var(--accent)">
      <div class="row" style="--gap:10px"><span class="ink">${icon('pin', 20)}</span><span class="label">Studio address</span></div>
      <p style="font-size:17px">Unit 3-2, Jalan Contoh 7/2<br>47301 Petaling Jaya, Selangor</p>
      <div class="row wrapr" style="--gap:8px"><span class="btn sm quiet">${icon('external', 16)} Open in Google Maps</span><span class="btn sm quiet">${icon('copy', 16)} Copy</span></div>
      <div class="divider"></div>
      <div class="label">Arrival</div>
      <p class="small sec">Take the lift to level 3 and turn left. Press the bell once. Please arrive no earlier than 10 minutes before your time.</p>
      <p class="small muted">Shown until 24 hours after your shoot ends.</p></div>
    <div class="panel stack" style="--gap:4px"><div class="label" style="margin-bottom:6px">Payments</div>
      <div class="sum"><span class="row" style="--gap:8px">${status('st-ok', 'Paid')}<span class="sec">Booking · DuitNow</span></span><span class="num">RM298.00</span></div></div>`,
    ),
})
SCREENS.push({
  id: 'status-rejected',
  group: 'Public',
  title: 'Status · not approved',
  note: 'Rejections show the studio’s reason; other end states (slot taken, expired, cancelled) use the same layout',
  html: () =>
    statusPage(
      'Not approved',
      0,
      `
    <div class="note-box bad">${icon('x')}<div class="small"><div class="strong">We couldn't approve this enquiry</div><div class="sec">“The Retro Bar is closed for repairs on 10 Dec. Happy to book Cyberpunk with another theme, just send a new enquiry.”</div></div></div>
    <div class="row wrapr" style="--gap:12px"><a class="btn" data-go="calendar" href="#">Find another time</a><a class="link" data-go="home" href="#">Browse themes</a></div>`,
    ),
})

// ---------- Reservation link ----------
SCREENS.push({
  id: 'reservation-link',
  group: 'Public',
  title: 'Reservation link from the studio',
  note: 'Fixed theme, time and price; the customer fills in the rest and the slot locks on submit',
  html: () => `${pnav('')}
  <section class="wrap" style="padding-top:16px">
    <div class="cols aside">
      <div class="stack" style="--gap:24px">
        <div class="stack" style="--gap:8px"><div class="label">Reservation link from the studio · expires in 46 h</div><h1 class="display h2">Reserve your slot</h1>
          <p class="sec small">The studio set the theme, time and price for you. Fill in the rest and submit to lock the slot. If someone else submits a link for the same time first, theirs wins.</p></div>
        <div class="cols c2" style="gap:12px">
          ${[
            ['Theme', 'Retro Bar'],
            ['Package', 'Basic · 2 hours'],
            ['Date', 'Sat 12 Dec 2026'],
            ['Time', '19:00–21:00'],
          ]
            .map(
              ([l, v]) =>
                `<label class="field"><span>${l}</span><div class="input locked">${icon('lock', 14)}${v}</div></label>`,
            )
            .join('')}
        </div>
        <div>${sectionHead('01', 'Who is coming', '4 of 4')}<div class="stack" style="--gap:8px">${person('Model', 'Kuro', false)}${person('Photographer', 'Jin', false)}${person('Helper', '<span class="muted">Nickname</span>', false)}${person('Helper', '<span class="muted">Nickname</span>', false)}</div></div>
        <div>${sectionHead('02', 'NSFW content')}<div class="chips"><span class="chip on">No</span><span class="chip">Slight</span><span class="chip">Moderate</span><span class="chip">Heavy</span></div></div>
        <div>${sectionHead('03', 'Contact')}<div class="cols c3" style="gap:12px"><label class="field"><span>Instagram handle</span><div class="input"><span class="muted">@</span>kuro.shots</div></label><label class="field"><span>Name</span><div class="input ph">Your name</div></label><label class="field"><span>Phone</span><div class="input ph">01x-xxx xxxx</div></label></div></div>
        <label class="check"><span class="box"></span><span>I agree to the <a class="link" href="#">booking terms</a> and <a class="link" href="#">privacy notice</a></span></label>
      </div>
      <div class="panel stack" style="--gap:10px"><div class="label">Price set by the studio</div>
        <div class="sum"><span class="sec">Basic, 2 hours</span><span class="num">RM290.00</span></div>
        <div class="sum total"><span>To pay</span><span class="num">RM290.00</span></div>
        <p class="small muted">Your booking is reserved as soon as you submit. Pay by DuitNow QR on the next page.</p>
        <span class="btn block">Reserve this slot</span></div>
    </div>
  </section>${pfoot()}`,
})

// ---------- Pop-out ----------
SCREENS.push({
  id: 'popout',
  fixed: true,
  group: 'Public',
  title: 'Pop-out announcement',
  note: 'Admin-set announcements, shown one at a time, once per visitor until they change',
  html: (f) => {
    const t = theme('christmas')
    return `<div class="behind">${SCREENS.find((s) => s.id === 'home').html(f)}</div>
    <div class="overlay"><div class="sheet stack" style="--gap:14px">
      <div class="grabber"></div>
      <div class="ph" style="aspect-ratio:16/10">${img(t.photos[3], '50% 55%', t.title)}</div>
      <div class="row spread"><span class="label">1 of 2</span><span class="iconbtn" style="margin:-8px -8px -8px 0">${icon('x')}</span></div>
      <h2 class="display h3">Fantasy Christmas is open until 31 Dec</h2>
      <p class="small sec">A fireplace, a giant teddy bear and a golden star tree. Limited-time theme with its own prices.</p>
      <div class="row" style="--gap:12px"><a class="btn grow" data-go="theme" href="#">See the theme</a><span class="btn ghost">Close</span></div>
    </div></div>`
  },
})

// ---------- Status · payment submitted ----------
SCREENS.splice(SCREENS.findIndex((s) => s.id === 'status-pay') + 1, 0, {
  id: 'status-submitted',
  group: 'Public',
  title: 'Status · payment submitted',
  note: 'After the customer uploads a receipt, until the studio confirms or rejects the payment',
  html: () =>
    statusPage(
      'Payment sent · being checked',
      1,
      `
    <div class="note-box info">${icon('clock')}<div class="small"><div class="strong">We're checking your payment</div><div class="sec">Receipt uploaded Thu 3 Dec, 16:52. We'll confirm it on this page, usually within a few hours.</div></div></div>
    <div class="panel"><div class="row top wrapr" style="--gap:20px">
      <div class="ph" style="width:120px;aspect-ratio:9/16;flex:none;background:#e9eef2;display:grid;place-items:center;color:#334;font:500 11px var(--mono);text-align:center;padding:8px;border-radius:10px">DuitNow<br>RM298.00<br>Successful<br><br>3 Dec 16:52</div>
      <div class="stack grow" style="--gap:10px;min-width:180px"><div class="label">Your receipt</div>
        <div class="sum"><span class="sec">Booking · DuitNow</span><span class="num">RM298.00</span></div>
        <div>${status('st-info', 'Waiting for confirmation')}</div>
        <a class="link small" href="#">Upload a different receipt</a></div></div></div>
    <p class="small muted">The studio address and arrival notes appear here once your payment is confirmed.</p>`,
    ),
})
