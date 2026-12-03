// Admin screens: Taka and helpers. Phone gets a bottom tab bar, desktop a sidebar.

const NAV = [
  ['enquiries', 'inbox', 'Enquiries', '4', 'admin-enquiries'],
  ['calendar', 'calendar', 'Calendar', '', 'admin-calendar'],
  ['themes', 'image', 'Themes', '', 'admin-themes'],
  ['links', 'link', 'Direct links', '', 'admin-links'],
  ['image', 'download', 'Availability image', '', 'admin-image'],
  ['dashboard', 'chart', 'Dashboard', '', 'admin-dashboard'],
  ['settings', 'settings', 'Settings', '', 'admin-settings'],
]
NAV.splice(3, 0, ['promos', 'megaphone', 'Promotions', '', 'admin-promotions'])
const TABS = [
  ['enquiries', 'inbox', 'Enquiries', '4', 'admin-enquiries'],
  ['calendar', 'calendar', 'Calendar', '', 'admin-calendar'],
  ['themes', 'image', 'Themes', '', 'admin-themes'],
  ['dashboard', 'chart', 'Dashboard', '', 'admin-dashboard'],
  ['more', 'menu', 'More', '', 'admin-settings'],
]

function ashell(on, title, body, { actions = '', back = '', after = '' } = {}) {
  return `<div class="admin">
    <nav class="side">
      <a class="brand" data-go="admin-dashboard" href="#" style="height:auto;background:none;box-shadow:none">${logo()}${wordmark()}</a>
      ${NAV.map(([k, i, l, n, go]) => `<a class="${on === k ? 'on' : ''}" data-go="${go}" href="#">${icon(i)}${l}${n ? `<span class="n hot">${n}</span>` : ''}</a>`).join('')}
      <div class="grp">Owner only</div>
      <a class="${on === 'audit' ? 'on' : ''}" data-go="admin-audit" href="#">${icon('history')}Audit log</a>
      <div class="me"><span class="avatar">OW</span><div class="grow"><div>Owner</div><div class="mono muted">Full access</div></div><span class="sec">${icon('logout', 16)}</span></div>
    </nav>
    <div class="amain">
      <div class="atop">${back ? `<a class="iconbtn" data-go="${back}" href="#" style="margin-left:-12px">${icon('chevronL', 20)}</a>` : `<span class="p-only" style="margin-right:6px">${logo().replace('<img', '<img style="width:28px;height:28px"')}</span>`}
        <div class="title">${title}</div>${actions}
        <a class="iconbtn" data-go="admin-notifications" href="#" aria-label="Notifications">${icon('bell', 20)}<span class="badge">3</span></a></div>
      <div class="abody">${body}</div>
      <nav class="tabbar">${TABS.map(([k, i, l, n, go]) => `<a class="${on === k || (k === 'more' && ['links', 'image', 'settings', 'audit', 'promos'].includes(on)) ? 'on' : ''}" data-go="${go}" href="#">${icon(i, 20)}${l}${n ? `<span class="badge">${n}</span>` : ''}</a>`).join('')}</nav>
    </div>
    ${after}
  </div>`
}

const ENQ = [
  [
    'st-warn',
    'Pending',
    '@rei.cosplay',
    true,
    'Cyberpunk, Retro Bar',
    'Thu 10 Dec',
    '12:00–15:00',
    'Small Group',
    'RM288',
    'Overlaps 2',
  ],
  [
    'st-warn',
    'Pending',
    '@mika.lens',
    false,
    'Cyberpunk',
    'Thu 10 Dec',
    '13:00–15:00',
    'Basic',
    'RM290',
    'Overlaps 2',
  ],
  [
    'st-warn',
    'Pending',
    '@hanabi_cos',
    false,
    'Cyberpunk',
    'Thu 10 Dec',
    '14:00–16:00',
    'Basic',
    'RM240',
    'Overlaps 2',
  ],
  [
    'st-warn',
    'Pending',
    '@yuki.wonder',
    true,
    'Fantasy Christmas',
    'Sat 19 Dec',
    '10:00–16:00',
    'Medium Group',
    'RM480',
    '',
  ],
  [
    'st-info',
    'Payment submitted',
    '@kuro.shots',
    false,
    'Retro Bar',
    'Sat 12 Dec',
    '19:00–21:00',
    'Basic',
    'RM290',
    '',
  ],
  [
    'st-info',
    'Approved',
    '@sora.cos',
    false,
    'Japanese Classroom',
    'Fri 4 Dec',
    '10:00–13:00',
    'Basic',
    'RM410',
    'Pay by 3 Dec',
  ],
  [
    'st-ok',
    'Reserved',
    '@aki.portraits',
    true,
    'Full Studio',
    'Wed 2 Dec',
    '11:00–18:00',
    'Full Studio',
    'RM680',
    '',
  ],
]

// ---------- Login ----------
SCREENS.push({
  id: 'admin-login',
  group: 'Admin',
  title: 'Admin sign-in and email code',
  note: 'Password, then a 6-digit code by email; trusted devices skip the code for 30 days',
  html: () => `<div style="min-height:100%;display:grid;place-items:center;padding:40px 16px">
    <div class="stack" style="--gap:24px;width:100%;max-width:820px">
      <div class="row" style="--gap:12px;justify-content:center">${logo().replace('<img', '<img style="width:48px;height:48px"')}${wordmark()}</div>
      <div class="cols c2">
        <div class="panel stack" style="--gap:14px"><div class="label">Step 1 of 2</div><h1 class="display h3">Admin sign-in</h1>
          <label class="field"><span>Email</span><div class="input">owner@example.com</div></label>
          <label class="field"><span>Password</span><div class="input">••••••••••••<span class="end">${icon('eye', 16)}</span></div></label>
          <span class="btn block">Continue</span><a class="link small" href="#">Forgot password</a></div>
        <div class="panel stack" style="--gap:14px;border-color:var(--accent)"><div class="label">Step 2 of 2</div><h2 class="display h3">Check your email</h2>
          <p class="small sec">We sent a 6-digit code to o•••@example.com. It expires in 10 minutes.</p>
          <div class="codebox"><span>4</span><span>8</span><span>1</span><span class="cur"></span><span></span><span></span></div>
          <label class="check"><span class="box on">${icon('check', 14)}</span><span>Trust this device for 30 days</span></label>
          <span class="btn block">Sign in</span>
          <p class="small muted">Wrong code 5 times locks sign-in for 15 minutes. <a class="link" href="#">Resend code</a></p></div>
      </div>
      <p class="small muted" style="text-align:center">There is no public sign-up. The owner creates admin accounts.</p>
    </div></div>`,
})

// ---------- Enquiry list ----------
SCREENS.push({
  id: 'admin-enquiries',
  group: 'Admin',
  title: 'Enquiries',
  note: 'Everything to review, with collision flags and returning customers marked',
  html: () =>
    ashell(
      'enquiries',
      'Enquiries',
      `
    <div class="stack" style="--gap:16px">
      <div class="row spread wrapr" style="--gap:12px">
        <div class="chips"><span class="chip on">To review<span class="n">4</span></span><span class="chip">Payment submitted<span class="n">1</span></span><span class="chip">Approved<span class="n">1</span></span><span class="chip">Reserved<span class="n">9</span></span><span class="chip">Closed</span></div>
        <div class="row d-only" style="--gap:8px"><div class="input small" style="min-height:36px;width:220px">${icon('search', 16)}<span class="muted">Handle or phone</span></div><span class="btn sm quiet">${icon('plus', 16)} New booking</span></div>
      </div>
      <div class="note-box warn">${icon('alert')}<div class="small"><b>3 enquiries overlap</b> on Cyberpunk, Thu 10 Dec 12:00–16:00. Only one can be approved at a time.</div></div>
      <div class="panel flush d-only"><table class="table">
        <thead><tr><th>Status</th><th>Customer</th><th>Themes</th><th>When</th><th>Package</th><th class="r">Price</th><th></th></tr></thead>
        <tbody>${ENQ.map((e, i) => `<tr class="${i === 0 ? 'sel' : ''}" data-go="admin-review" style="cursor:pointer"><td>${status(e[0], e[1])}</td><td><span class="strong">${e[2]}</span>${e[3] ? ' <span class="tag accent">Returning</span>' : ''}</td><td class="sec">${e[4]}</td><td class="num">${e[5]} <span class="sec">${e[6]}</span></td><td class="sec">${e[7]}</td><td class="r num">${e[8]}</td><td>${e[9] ? `<span class="tag ${e[9].startsWith('Overlaps') ? 'warn' : ''}">${e[9]}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <div class="p-only list">${ENQ.slice(0, 6)
        .map(
          (
            e,
          ) => `<a data-go="admin-review" href="#" style="text-decoration:none;display:block" class="stack" ><div class="row spread">${status(e[0], e[1])}<span class="num strong">${e[8]}</span></div>
        <div class="row" style="--gap:8px"><span class="strong">${e[2]}</span>${e[3] ? '<span class="tag accent">Returning</span>' : ''}${e[9] ? `<span class="tag ${e[9].startsWith('Overlaps') ? 'warn' : ''}" style="margin-left:auto">${e[9]}</span>` : ''}</div>
        <div class="small sec">${e[4]} · ${e[7]}<br><span class="num">${e[5]}, ${e[6]}</span></div></a>`,
        )
        .join('')}</div>
    </div>`,
    ),
})

// ---------- Enquiry review ----------
const reviewBody = () => `
  <div class="cols aside">
    <div class="stack" style="--gap:16px">
      <div class="row spread wrapr" style="--gap:12px"><div class="stack" style="--gap:6px"><div class="row" style="--gap:8px">${status('st-warn', 'Pending')}<span class="mono muted">Sent 1 Dec, 21:14</span></div>
        <div class="row" style="--gap:8px"><span class="strong" style="font-size:20px">@rei.cosplay</span><span class="tag accent">Returning · 3 bookings</span></div></div>
        <div class="row d-only" style="--gap:8px"><span class="btn ghost sm">${icon('instagram', 16)} Open DM</span><span class="btn danger sm">Reject</span><a class="btn sm" data-go="admin-approve" href="#">Approve</a></div></div>
      <div class="panel stack" style="--gap:12px;border-color:rgba(224,164,71,.45)"><div class="row" style="--gap:8px"><span style="color:var(--warn)">${icon('alert')}</span><span class="strong">Collisions</span></div>
        <div class="list small">
          <div class="row spread wrapr"><span>@mika.lens · Cyberpunk 13:00–15:00</span>${status('st-warn', 'Pending')}</div>
          <div class="row spread wrapr"><span>@hanabi_cos · Cyberpunk 14:00–16:00</span>${status('st-warn', 'Pending')}</div>
          <div class="row spread wrapr"><span>Fantasy Christmas reserved 13:00–14:00 <span class="muted">· customer chose another theme</span></span>${status('st-ok', 'Reserved')}</div></div>
        <p class="small muted">Approving this one keeps the others pending. If it gets paid, they become Slot taken.</p></div>
      <div class="panel"><dl class="kv"><dt>Package</dt><dd>Small Group · 3 hours</dd><dt>Themes</dt><dd>Cyberpunk, Retro Bar</dd><dt>When</dt><dd class="num">Thu 10 Dec 2026, 12:00–15:00</dd><dt>Equipment</dt><dd>2 LED tube lights, 1 strobe with softbox</dd>
        <dt>NSFW</dt><dd><span class="tag warn">${icon('eyeOff', 12)} Slight · suggestive</span></dd><dt>Request</dt><dd>Could the smoke machine run for the last hour?<div class="row" style="--gap:6px;margin-top:8px"><div class="ph" style="width:56px;height:56px">${img('cyberpunk/1.webp')}</div></div></dd></dl></div>
      <div class="panel flush"><table class="table small"><thead><tr><th>Participant</th><th>Role</th><th>Student</th></tr></thead><tbody>
        ${[
          ['Rei', 'Model', 0],
          ['Kuro', 'Model', 1],
          ['Jin', 'Photographer', 0],
          ['Mika', 'Photographer', 1],
          ['Ash', 'Helper', 0],
          ['Nao', 'Helper', 0],
        ]
          .map(
            ([n, r, s]) =>
              `<tr><td>${n}</td><td class="sec">${r}</td><td>${s ? '<span class="tag">Student</span>' : ''}</td></tr>`,
          )
          .join('')}</tbody></table></div>
    </div>
    <div class="stack" style="--gap:16px">
      <div class="panel stack" style="--gap:10px"><div class="label">Customer</div><dl class="kv small"><dt>Name</dt><dd>Rei Tan</dd><dt>Phone</dt><dd class="num">012-345 6789</dd><dt>Instagram</dt><dd>@rei.cosplay</dd><dt>Past</dt><dd>3 done, 0 no-shows</dd></dl><p class="mono muted" style="font-size:11px">Viewing customer details is logged.</p></div>
      <div class="panel stack" style="--gap:4px"><div class="label" style="margin-bottom:6px">Price</div>
        <div class="sum"><span class="sec">Small Group, 4 adults, 2 students</span><span class="num">RM288</span></div><div class="sum total"><span>Total</span><span class="num">RM288</span></div></div>
      <div class="panel stack" style="--gap:8px"><div class="label">Status link</div><div class="mono small sec" style="word-break:break-all">/s/7Hq2xK9mPf4LwR8nT3vZ</div><span class="btn sm quiet" style="align-self:flex-start">${icon('copy', 16)} Copy link</span></div>
    </div>
  </div>`
SCREENS.push({
  id: 'admin-review',
  group: 'Admin',
  title: 'Enquiry review',
  note: 'Collisions first, then the booking, NSFW (admins only), participants, customer and price',
  html: () =>
    ashell(
      'enquiries',
      'Enquiry review',
      reviewBody() +
        `<div class="sticky-cta p-only" style="margin:16px -16px -32px"><span class="btn ghost sm">${icon('instagram', 16)}</span><span class="btn danger grow">Reject</span><a class="btn grow" data-go="admin-approve" href="#">Approve</a></div>`,
      { back: 'admin-enquiries' },
    ),
})

// ---------- Approve sheet ----------
SCREENS.push({
  id: 'admin-approve',
  fixed: true,
  group: 'Admin',
  title: 'Approve with line items',
  note: 'Add extra lines, set the payment deadline, then copy the message and open the customer’s Instagram DM',
  html: () => `<div class="behind">${ashell('enquiries', 'Enquiry review', reviewBody(), { back: 'admin-enquiries' })}</div>
    <div class="overlay"><div class="sheet stack" style="--gap:16px">
      <div class="grabber"></div>
      <div class="row spread"><h2 class="display h3">Approve @rei.cosplay</h2><span class="iconbtn" style="margin:-8px">${icon('x')}</span></div>
      <div class="stack" style="--gap:4px">
        <div class="sum"><span class="sec">Small Group, blended</span><span class="num">RM288.00</span></div>
        <div class="row" style="--gap:8px;padding:4px 0"><div class="input grow" style="min-height:38px">Smoke machine refill</div><div class="input num" style="min-height:38px;width:96px">20.00</div><span class="iconbtn">${icon('trash', 16)}</span></div>
        <div class="row" style="--gap:8px;padding:4px 0"><div class="input grow" style="min-height:38px">Returning customer</div><div class="input num" style="min-height:38px;width:96px">−10.00</div><span class="iconbtn">${icon('trash', 16)}</span></div>
        <a class="link small" href="#" style="padding:6px 0">${icon('plus', 14)} Add line</a>
        <div class="sum total"><span>Total</span><span class="num">RM298.00</span></div></div>
      <label class="field"><span>Pay by</span><div class="input">Fri 4 Dec 2026, 18:00<span class="end">${icon('calendar', 16)}</span></div><small>2 days from now (default)</small></label>
      <div class="field"><span>Message to send on Instagram</span><div class="input area small sec" style="line-height:1.5">Hi Rei, your enquiry for Thu 10 Dec, 12:00–15:00 is approved. Total RM298. Please pay by Fri 4 Dec, 18:00 here: book.example.my/s/7Hq2…</div><small>Template: Approved · never includes the address</small></div>
      <span class="btn block">${icon('instagram', 16)} Approve, copy message and open DM</span>
    </div></div>`,
})

// ---------- Booking detail ----------
SCREENS.push({
  id: 'admin-booking',
  group: 'Admin',
  title: 'Booking with charges',
  note: 'Charges per booking (booking, extension, extras), receipts, mark paid by DuitNow or cash, extend',
  html: () =>
    ashell(
      'calendar',
      'Booking',
      `
    <div class="cols aside">
      <div class="stack" style="--gap:16px">
        <div class="stack" style="--gap:6px"><div class="row" style="--gap:8px">${status('st-ok', 'Reserved')}<span class="mono muted">Today · in progress</span></div>
          <div class="strong" style="font-size:20px">@aki.portraits · Full Studio</div><div class="sec num">Wed 2 Dec 2026, 11:00–18:00 · all themes</div></div>
        <div class="row wrapr" style="--gap:8px"><span class="btn sm">${icon('plus', 16)} Extend</span><span class="btn sm quiet">${icon('instagram', 16)} Open DM</span><span class="btn sm quiet">${icon('copy', 16)} Status link</span><span class="btn sm danger">Cancel booking</span></div>
        <div class="panel flush"><table class="table">
          <thead><tr><th>Charge</th><th class="d-only">Method</th><th>Status</th><th class="r">Amount</th></tr></thead><tbody>
          <tr><td>Booking<div class="mono muted">approved 28 Nov</div></td><td class="sec d-only">DuitNow</td><td>${status('st-ok', 'Paid')}</td><td class="r num">RM680.00</td></tr>
          <tr><td>Extension 1 h <span class="tag">Adult rate</span><div class="mono muted">added today 16:40</div></td><td class="sec d-only">DuitNow</td><td>${status('st-info', 'Payment submitted')}</td><td class="r num">RM120.00</td></tr>
          <tr><td>Extra person ×1</td><td class="sec d-only">Cash</td><td>${status('st-warn', 'Unpaid')}</td><td class="r num">RM50.00</td></tr>
          </tbody></table></div>
        <div class="panel"><div class="row top wrapr" style="--gap:20px"><div class="ph" style="width:150px;aspect-ratio:9/16;background:#e9eef2;display:grid;place-items:center;color:#334;font:500 12px var(--mono);text-align:center;padding:10px">DuitNow<br>RM120.00<br>Successful<br><br>2 Dec 16:52</div>
          <div class="stack grow" style="--gap:10px;min-width:200px"><div class="label">Receipt for the extension</div><p class="small sec">Uploaded by the customer at 16:52. Check it against your bank app before marking it paid.</p>
            <div class="row wrapr" style="--gap:8px"><span class="btn sm">${icon('check', 16)} Mark paid</span><span class="btn sm ghost">Not received</span></div>
            <div class="divider"></div><div class="label">Extra person, RM50</div><div class="row wrapr" style="--gap:8px"><span class="btn sm quiet">${icon('cash', 16)} Paid in cash</span><span class="btn sm quiet">Paid by DuitNow</span></div></div></div></div>
      </div>
      <div class="stack" style="--gap:16px">
        <div class="panel stack" style="--gap:4px"><div class="label" style="margin-bottom:6px">Totals</div><div class="sum"><span class="sec">Charged</span><span class="num">RM850.00</span></div><div class="sum"><span class="sec">Paid</span><span class="num">RM680.00</span></div><div class="sum total"><span>Outstanding</span><span class="num" style="color:var(--warn)">RM170.00</span></div></div>
        <div class="panel stack" style="--gap:8px"><div class="label">History</div><div class="list small">
          <div><span class="mono muted">16:52</span> Customer uploaded a receipt</div><div><span class="mono muted">16:40</span> Owner added 1 h extension</div><div><span class="mono muted">28 Nov</span> Marked paid by Owner</div><div><span class="mono muted">27 Nov</span> Approved by Mei</div></div></div>
      </div>
    </div>`,
      { back: 'admin-calendar' },
    ),
})

// ---------- Close-out ----------
SCREENS.push({
  id: 'admin-closeout',
  fixed: true,
  group: 'Admin',
  title: 'Close-out pop-up',
  note: 'At the end time: Done, Extend or No-show. If ignored it comes back, with a reminder 15 minutes later',
  html: () => `<div class="behind">${SCREENS.find((s) => s.id === 'admin-dashboard').html()}</div>
    <div class="overlay"><div class="sheet stack" style="--gap:16px">
      <div class="grabber"></div>
      <div class="label row" style="--gap:8px"><span class="dot" style="background:var(--warn)"></span>Booking ended at 18:00</div>
      <h2 class="display h3">How did @aki.portraits go?</h2>
      <p class="small sec">Full Studio · Wed 2 Dec, 11:00–18:00. RM170 still unpaid.</p>
      <div class="stack" style="--gap:8px">
        <span class="btn block">${icon('check', 16)} Done</span>
        <span class="btn quiet block">${icon('plus', 16)} Extend</span>
        <span class="btn danger block">No-show</span></div>
      <a class="link small" href="#" style="align-self:center">Ask me again in 15 minutes</a>
    </div></div>`,
})

// ---------- Themes list ----------
const ADMIN_THEMES = [
  ['cyberpunk', 'Active', 'st-ok', 'Always', 14, ''],
  ['christmas', 'Limited', 'st-warn', '1–31 Dec 2026', 6, 'Own prices'],
  ['retro-bar', 'Active', 'st-ok', 'Always', 11, ''],
  ['classroom', 'Active', 'st-ok', 'Always', 3, ''],
  ['halloween', 'Expired', '', '1 Oct–30 Nov 2026', 22, ''],
]
SCREENS.push({
  id: 'admin-themes',
  group: 'Admin',
  title: 'Themes',
  note: 'Lifecycle at a glance: upcoming, active, limited, expired, disabled, bin',
  html: () =>
    ashell(
      'themes',
      'Themes',
      `
    <div class="stack" style="--gap:16px">
      <div class="row spread wrapr" style="--gap:12px"><div class="chips"><span class="chip on">All<span class="n">7</span></span><span class="chip">Active</span><span class="chip">Upcoming</span><span class="chip">Expired</span><span class="chip">Disabled</span><span class="chip">Bin<span class="n">1</span></span></div>
        <a class="btn sm" data-go="admin-theme-edit" href="#">${icon('plus', 16)} New theme</a></div>
      <div class="list">
        ${ADMIN_THEMES.map(([id, st, cls, dates, n, extra]) => {
          const t = theme(id)
          return `<a class="row" data-go="admin-theme-edit" href="#" style="--gap:14px;text-decoration:none">
          <div class="ph ${st === 'Expired' ? 'ended' : ''}" style="width:64px;height:64px;flex:none">${img(t.cover, t.pos)}</div>
          <div class="grow"><div class="row" style="--gap:8px"><span class="strong">${t.title}</span>${extra ? `<span class="tag">${extra}</span>` : ''}</div><div class="small sec">${status(cls, st)} <span class="mono muted" style="margin-left:6px">${dates}</span></div></div>
          <div class="d-only mono sec" style="width:120px">${n} bookings</div><span class="iconbtn">${icon('more')}</span></a>`
        }).join('')}
        <div class="row" style="--gap:14px"><div class="ph" style="width:64px;height:64px;flex:none;display:grid;place-items:center;color:var(--muted)">${icon('image')}</div><div class="grow"><div class="strong">Gothic Chapel</div><div class="small sec">${status('st-info', 'Upcoming')} <span class="mono muted" style="margin-left:6px">From 15 Jan 2027</span></div></div><div class="d-only mono sec" style="width:120px">0 bookings</div><span class="iconbtn">${icon('more')}</span></div>
        <div class="row" style="--gap:14px;opacity:.6"><div class="ph" style="width:64px;height:64px;flex:none;display:grid;place-items:center;color:var(--muted)">${icon('ban')}</div><div class="grow"><div class="strong">Rooftop Night</div><div class="small sec">${status('', 'Disabled')} <span class="mono muted" style="margin-left:6px">Hidden from the public</span></div></div><div class="d-only mono sec" style="width:120px">4 bookings</div><span class="iconbtn">${icon('more')}</span></div>
      </div>
    </div>`,
    ),
})

// ---------- Theme editor ----------
SCREENS.push({
  id: 'admin-theme-edit',
  group: 'Admin',
  title: 'Theme editor',
  note: 'Photos (drag to reorder, first is the cover), content, dates, own hours and prices, buffers, and the danger zone',
  html: () => {
    const t = theme('christmas')
    const priceRow = (p, a, s, on) =>
      `<tr><td>${p}</td><td><div class="input num ${on ? '' : 'ph'}" style="min-height:36px;width:100px">${a}</div></td><td><div class="input num ${on ? '' : 'ph'}" style="min-height:36px;width:100px">${s}</div></td></tr>`
    return ashell(
      'themes',
      'Edit theme',
      `
    <div class="cols aside">
      <div class="stack" style="--gap:24px">
        <div class="stack" style="--gap:10px"><div class="row spread"><span class="strong">Photos</span><span class="mono muted">4 of 10 · drag to reorder</span></div>
          <div class="mgrid">${t.photos.map((p, i) => `<div class="ph">${img(p, i ? '50% 50%' : t.pos)}<span class="grip">${icon('grip', 14)}</span>${i ? '' : '<span class="cov tag accent" style="background:rgba(0,0,0,.65)">Cover</span>'}</div>`).join('')}<div class="add">${icon('plus')}Add photos</div></div>
          <p class="small muted">Photos are resized and saved as WebP in your browser before upload.</p></div>
        <div class="stack" style="--gap:14px"><span class="strong">Details</span>
          <label class="field"><span>Title</span><div class="input">${t.title}</div></label>
          <label class="field"><span>Description</span><div class="input area">${t.blurb}</div></label>
          <div class="field"><span>Props</span><div class="row wrapr" style="--gap:6px">${t.props.map((p) => `<span class="tag">${p} ${icon('x', 12)}</span>`).join('')}<span class="tag" style="border-style:dashed">${icon('plus', 12)} Add</span></div></div>
          <div class="field"><span>Tags</span><div class="row wrapr" style="--gap:6px">${t.tags.map((p) => `<span class="tag">${p} ${icon('x', 12)}</span>`).join('')}<span class="tag" style="border-style:dashed">${icon('plus', 12)} Add</span></div></div></div>
        <div class="stack" style="--gap:14px"><span class="strong">Availability</span>
          <div class="cols c2" style="gap:12px"><label class="field"><span>Available from</span><div class="input">1 Dec 2026</div></label><label class="field"><span>Until</span><div class="input">31 Dec 2026</div><small>Shown as Expired after this date</small></label></div>
          <label class="opt"><span class="toggle on"></span><div class="small"><div class="strong">Own opening hours</div><div class="sec">12:00–22:00 instead of the studio's 10:00–22:00</div></div></label>
          <div class="field"><span>Blackout dates</span><div class="row wrapr" style="--gap:6px"><span class="tag">25 Dec ${icon('x', 12)}</span><span class="tag" style="border-style:dashed">${icon('plus', 12)} Add date</span></div></div>
          <div class="cols c2" style="gap:12px"><label class="field"><span>Setup before</span><div class="input">15 min</div></label><label class="field"><span>Teardown after</span><div class="input">15 min</div></label></div></div>
        <div class="stack" style="--gap:10px"><div class="row spread"><span class="strong">Own prices</span><span class="row small sec" style="--gap:8px"><span class="toggle on"></span>On</span></div>
          <div class="scrollx"><table class="table small"><thead><tr><th>Package</th><th>Adult</th><th>Student</th></tr></thead><tbody>${priceRow('Basic, first hour', '190', '140', 1)}${priceRow('Small Group', '348', '228', 1)}${priceRow('Medium Group', '520', '320', 0)}${priceRow('Full Studio', '712', '432', 0)}</tbody></table></div>
          <p class="small muted">Empty fields use the standard price.</p></div>
        <div class="panel stack" style="--gap:12px;border-color:rgba(229,103,90,.35)"><span class="strong">Danger zone</span>
          <div class="row spread wrapr" style="--gap:12px"><div class="small"><div>Disable</div><div class="sec">Hide from the public. Reservations are kept; open enquiries are flagged.</div></div><span class="btn sm quiet">Disable</span></div>
          <div class="row spread wrapr" style="--gap:12px"><div class="small"><div>Move to bin</div><div class="sec">Can be restored later.</div></div><span class="btn sm quiet">${icon('trash', 16)} Move to bin</span></div>
          <div class="row spread wrapr" style="--gap:12px"><div class="small"><div>Delete forever <span class="tag">Owner</span></div><div class="sec">Blocked while the theme has bookings (6).</div></div><span class="btn sm dis">Delete forever</span></div></div>
      </div>
      <div class="stack d-only" style="--gap:12px;position:sticky;top:80px"><div class="label">Preview</div>
        <div class="tcard" style="width:240px"><div class="ph r45">${img(t.cover, t.pos)}<span class="idx">02</span></div><div class="t">${t.title}</div><div class="m">${status('st-warn', 'Until 31 Dec')}</div></div>
        <span class="btn block">Save changes</span><span class="small muted">Last saved by Mei, 1 Dec 22:05</span></div>
    </div>
    <div class="sticky-cta p-only" style="margin:16px -16px -32px"><span class="small muted grow">Unsaved changes</span><span class="btn">Save</span></div>`,
      { back: 'admin-themes' },
    )
  },
})

// ---------- Admin calendar ----------
SCREENS.push({
  id: 'admin-calendar',
  group: 'Admin',
  title: 'Admin calendar',
  note: 'Who is booked when, by theme, with collisions outlined; block time or create a booking',
  html: () => {
    const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
    const days = ['Mon 30', 'Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5', 'Sun 6']
    const ev = {
      2: [[11, 18, 'res', '@aki.portraits · Full Studio']],
      3: [[14, 18, 'res', '@leo.frames · Cyberpunk']],
      4: [
        [10, 13, 'apr', '@sora.cos · Classroom'],
        [19, 22, 'res', '@nyx.cos · Retro Bar'],
      ],
      5: [
        [11, 16, 'res', '@kit.kat · Christmas'],
        [12, 15, 'enq clash', '@jun.p · Christmas'],
      ],
      6: [[13, 19, 'blk', 'Blocked · maintenance']],
      0: [[15, 18, 'res', '@momo · Cyberpunk']],
    }
    const grid = `<div class="week"><div class="hd"></div>${days.map((d, i) => `<div class="hd ${i === 2 ? 'today' : ''}">${d.split(' ')[0]}<br>${d.split(' ')[1]}</div>`).join('')}
      ${hours
        .map(
          (h) =>
            `<div class="tm">${h}:00</div>${days
              .map(
                (_, i) =>
                  `<div>${(ev[i] || [])
                    .filter((e) => e[0] === h)
                    .map(
                      (e) =>
                        `<div class="ev ${e[2]}" style="top:2px;height:${(e[1] - e[0]) * 40 - 4}px">${e[3]}<br><span class="mono" style="font-size:10px;opacity:.7">${e[0]}:00–${e[1]}:00</span></div>`,
                    )
                    .join('')}</div>`,
              )
              .join('')}`,
        )
        .join('')}</div>`
    return ashell(
      'calendar',
      'Calendar',
      `
    <div class="stack" style="--gap:14px">
      <div class="row spread wrapr" style="--gap:12px"><div class="row" style="--gap:4px"><span class="iconbtn">${icon('chevronL')}</span><span class="strong">30 Nov – 6 Dec</span><span class="iconbtn">${icon('chevronR')}</span><span class="chip d-only" style="margin-left:8px">Today</span></div>
        <div class="row" style="--gap:8px"><span class="btn sm quiet">${icon('ban', 16)} Block time</span><a class="btn sm" data-go="admin-booking" href="#">${icon('plus', 16)} Booking</a></div></div>
      <div class="chips"><span class="chip on">All themes</span><span class="chip">Cyberpunk</span><span class="chip">Fantasy Christmas</span><span class="chip">Retro Bar</span><span class="chip">Japanese Classroom</span></div>
      <div class="legend"><span><i style="background:var(--ok)"></i>Reserved</span><span><i style="background:var(--info)"></i>Approved, awaiting payment</span><span><i style="background:var(--warn)"></i>Pending</span><span><i style="background:var(--s3)"></i>Blocked</span><span><i style="box-shadow:inset 0 0 0 1px var(--bad)"></i>Collision</span></div>
      <div class="panel flush d-only">${grid}</div>
      <div class="p-only stack" style="--gap:10px">
        <div class="row" style="--gap:6px;overflow-x:auto">${days.map((d, i) => `<span class="chip ${i === 2 ? 'on' : ''}" style="text-align:center;min-width:46px">${d.split(' ')[0]}<br><b class="num">${d.split(' ')[1]}</b></span>`).join('')}</div>
        <div class="label">Today, Wed 2 Dec</div>
        <a class="panel tight row" data-go="admin-booking" href="#" style="--gap:12px;text-decoration:none;border-left:3px solid var(--ok)"><div class="grow"><div class="strong">@aki.portraits</div><div class="small sec">Full Studio · all themes</div></div><div class="mono">11:00–18:00</div></a>
        <div class="note-box">${icon('info')}<div class="small sec">Nothing else today. Tomorrow: @leo.frames, Cyberpunk 14:00–18:00.</div></div>
      </div>
    </div>`,
    )
  },
})

// ---------- Direct links ----------
SCREENS.push({
  id: 'admin-links',
  group: 'Admin',
  title: 'Direct enquiry and reservation links',
  note: 'Pre-filled links for a customer; reservation links lock the slot on submit and expire after 48 hours',
  html: () =>
    ashell(
      'links',
      'Direct links',
      `
    <div class="cols c2">
      <div class="panel stack" style="--gap:14px"><span class="strong">New link</span>
        <div class="cols c2" style="gap:8px"><label class="opt"><span class="radio"></span><div class="small"><div class="strong">Enquiry link</div><div class="sec">Pre-filled, customer can edit, you still review it</div></div></label><label class="opt on"><span class="radio on"></span><div class="small"><div class="strong">Reservation link</div><div class="sec">Fixed time and price, reserved on submit</div></div></label></div>
        <div class="cols c2" style="gap:12px"><label class="field"><span>Theme</span><div class="input">Retro Bar<span class="end">${icon('chevronD', 16)}</span></div></label><label class="field"><span>Package</span><div class="input">Basic<span class="end">${icon('chevronD', 16)}</span></div></label>
          <label class="field"><span>Date</span><div class="input">Sat 12 Dec 2026</div></label><label class="field"><span>Time</span><div class="input">19:00–21:00</div></label>
          <label class="field"><span>Price</span><div class="input num">RM290.00</div><small>Standard: RM290</small></label><label class="field"><span>Expires after</span><div class="input">48 hours</div></label></div>
        <div class="note-box ok">${icon('check')}<div class="small">Retro Bar is free 19:00–21:00 on Sat 12 Dec.</div></div>
        <span class="btn">Create link</span></div>
      <div class="stack" style="--gap:16px">
        <div class="panel stack" style="--gap:10px;border-color:var(--accent)"><div class="label">Link ready</div><div class="input mono small" style="word-break:break-all;padding:10px 12px">book.example.my/r/Qm82Lx4TnV</div>
          <div class="row wrapr" style="--gap:8px"><span class="btn sm">${icon('instagram', 16)} Copy message and open DM</span><span class="btn sm quiet">${icon('copy', 16)} Copy link</span></div></div>
        <div class="panel flush"><table class="table small"><thead><tr><th>Link</th><th>For</th><th>Status</th></tr></thead><tbody>
          <tr><td>Reservation<div class="mono muted">Retro Bar · 12 Dec 19:00</div></td><td>@kuro.shots</td><td>${status('st-ok', 'Used')}</td></tr>
          <tr><td>Enquiry<div class="mono muted">Cyberpunk · 18 Dec 14:00</div></td><td>@vex.cos</td><td>${status('st-info', 'Opened')}</td></tr>
          <tr><td>Reservation<div class="mono muted">Classroom · 9 Dec 10:00</div></td><td>@lumi</td><td>${status('', 'Expired')}</td></tr></tbody></table></div>
      </div>
    </div>`,
    ),
})

// ---------- Availability image ----------
// Month view only (3 Dec 2026): 1080 x 1350 for Instagram posts and DMs, one theme, no names.
const AV_MONTHS = [
  { y: 2026, m: 11, book: BOOK, closed: [25] },
  {
    y: 2027,
    m: 0,
    book: {
      2: [[12, 16, 'res']],
      3: [[10, 22, 'res']],
      9: [[14, 18, 'enq']],
      10: [
        [11, 15, 'res'],
        [16, 19, 'res'],
      ],
      16: [[13, 17, 'res']],
      23: [[10, 13, 'enq']],
      30: [[15, 20, 'res']],
      31: [[12, 18, 'res']],
    },
    closed: [1],
  },
  {
    y: 2027,
    m: 1,
    book: {
      6: [[14, 18, 'res']],
      13: [[10, 22, 'res']],
      14: [
        [11, 16, 'res'],
        [18, 21, 'enq'],
      ],
    },
    closed: [],
  },
]
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const monthName = (i) => `${MONTHS[AV_MONTHS[i].m]} ${AV_MONTHS[i].y}`
const freeOf = (b) => {
  const t = b.filter((x) => x[2] === 'res').sort((x, y) => x[0] - y[0])
  const o = []
  let c = 10
  for (const [a, e] of t) {
    if (a > c) o.push([c, a])
    c = Math.max(c, e)
  }
  if (c < 22) o.push([c, 22])
  return o
}
function availImage(i) {
  const M = AV_MONTHS[i]
  const first = (new Date(M.y, M.m, 1).getDay() + 6) % 7
  const days = new Date(M.y, M.m + 1, 0).getDate()
  const before = new Date(M.y, M.m, 0).getDate()
  const total = Math.ceil((first + days) / 7) * 7
  const cells = []
  for (let k = 0; k < total; k++) {
    const d = k - first + 1
    if (d < 1 || d > days) {
      cells.push(`<div class="c out"><b>${d < 1 ? before + d : d - days}</b></div>`)
      continue
    }
    if (i === 0 && d < 2) {
      cells.push(`<div class="c out"><b>${d}</b></div>`)
      continue
    }
    if (M.closed.includes(d)) {
      cells.push(`<div class="c closed"><b>${d}</b><span class="note">Closed</span></div>`)
      continue
    }
    const b = M.book[d] || []
    const full = freeOf(b).length === 0
    const cls = full ? 'full' : b.some((x) => x[2] === 'res') ? 'part' : ''
    const times = full
      ? '<span class="t">Fully booked</span>'
      : b.map(([s, e, k]) => `<span class="t ${k}">${s}–${e}</span>`).join('')
    cells.push(
      `<div class="c ${cls}"><b>${d}</b>${times}${b.length ? '' : '<span class="note">Free all day</span>'}</div>`,
    )
  }
  return `<div class="ai-in"><div class="ai-top">${logo()}${wordmark()}<div class="ai-theme"><b>Cyberpunk</b><span>${monthName(i)}</span></div></div>
    <div class="ai-leg"><span><i class="k-free"></i>Free all day</span><span><i class="k-part"></i>Partly booked</span><span><i class="k-full"></i>Fully booked</span><span><i class="k-enq"></i>Enquired, may free up</span></div>
    <div class="ai-mon" style="grid-template-rows:auto repeat(${total / 7}, 1fr)">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => `<span class="h">${w}</span>`).join('')}${cells.join('')}</div>
    <div class="ai-foot"><span>Times show when the set is taken, 10:00–22:00 daily</span><b>DM us to book</b></div></div>`
}
SCREENS.push({
  id: 'admin-image',
  group: 'Admin',
  title: 'Availability image for Instagram',
  note: 'Month view, 1080 × 1350 for Instagram posts and DMs: free, partly and fully booked days with the taken times; switch month and download a PNG; no names',
  html: () =>
    ashell(
      'image',
      'Availability image',
      `
    <div class="cols aside">
      <div class="stack" style="--gap:14px;order:2">
        <label class="field"><span>Theme</span><div class="input">Cyberpunk<span class="end">${icon('chevronD', 16)}</span></div></label>
        <div class="field"><span>Month</span>
          <div class="row monthpick" style="--gap:8px"><button class="iconbtn" data-month="-1" aria-label="Previous month" disabled>${icon('chevronL', 18)}</button><span class="strong mlabel">${monthName(0)}</span><button class="iconbtn" data-month="1" aria-label="Next month">${icon('chevronR', 18)}</button></div></div>
        <span class="btn" data-download role="button">${icon('download', 16)} Download PNG</span>
        <p class="small ok-note dl-done" hidden></p>
        <p class="small muted">1080 × 1350 PNG for Instagram posts and DMs. Taken times come from reserved and enquired bookings. Names are never shown.</p>
      </div>
      <div class="ai-wrap"><div class="availimg" data-mi="0">${availImage(0)}</div></div>
    </div>`,
    ),
})

// ---------- Dashboard ----------
SCREENS.push({
  id: 'admin-dashboard',
  group: 'Admin',
  title: 'Dashboard',
  note: 'Paid revenue, expenses and profit, trending themes and conversion; CSV export',
  html: () =>
    ashell(
      'dashboard',
      'Dashboard',
      `
    <div class="stack" style="--gap:20px">
      <div class="row spread wrapr" style="--gap:12px"><div class="chips"><span class="chip">This month</span><span class="chip on">Last 3 months</span><span class="chip">This year</span><span class="chip">Custom</span></div><span class="btn sm quiet d-only">${icon('download', 16)} Export CSV</span></div>
      <div class="note-box">${icon('clock')}<div class="small grow"><b>Today:</b> @aki.portraits, Full Studio 11:00–18:00 <span class="sec">· RM170 unpaid</span></div><a class="link small d-only" data-go="admin-booking" href="#">Open</a></div>
      <div class="cols c4 k2">${[
        ['Revenue (paid)', 'RM14,820', '+18% vs previous 3 months', 'up'],
        ['Expenses', 'RM3,260', '+RM410 vs previous', 'down'],
        ['Profit', 'RM11,560', '+15% vs previous 3 months', 'up'],
        ['Enquiry to booking', '62%', '41 of 66 enquiries', ''],
      ]
        .map(
          ([l, v, d, c]) =>
            `<div class="panel kpi"><div class="label">${l}</div><div class="v">${v}</div><div class="d ${c}">${d}</div></div>`,
        )
        .join('')}</div>
      <div class="cols aside">
        <div class="panel stack" style="--gap:10px"><div class="row spread"><span class="strong">Revenue by week</span><span class="mono muted">paid charges only</span></div>
          <div class="bars">${[980, 1240, 860, 1410, 1120, 1680, 1320, 990, 1550, 1210, 1790, 1640, 1030].map((v, i) => `<div><i class="${i === 12 ? 'on' : ''}" style="height:${(v / 1800) * 100}%"></i><span>${i % 3 === 0 ? ['Sep', 'Oct', 'Nov', 'Dec', 'Dec'][i / 3] : ''}</span></div>`).join('')}</div></div>
        <div class="panel stack" style="--gap:12px"><span class="strong">Trending themes</span>
          ${[
            ['Cyberpunk', 31, 100],
            ['Halloween Temple', 22, 71],
            ['Retro Bar', 17, 55],
            ['Fantasy Christmas', 9, 29],
            ['Japanese Classroom', 6, 19],
          ]
            .map(
              ([n, c, p], i) =>
                `<div class="stack" style="--gap:6px"><div class="row spread small"><span>${n}</span><span class="mono sec">${c} bookings</span></div><div class="hbar ${i ? 'n' : ''}"><i style="width:${p}%"></i></div></div>`,
            )
            .join('')}</div>
      </div>
      <div class="panel stack" style="--gap:10px"><div class="row spread"><span class="strong">Expenses</span><span class="btn sm quiet">${icon('plus', 16)} Add</span></div>
        <div class="scrollx"><table class="table small"><thead><tr><th>Date</th><th>For</th><th>Item</th><th class="r">Amount</th></tr></thead><tbody>
          <tr><td class="mono">28 Nov</td><td><span class="tag">Fantasy Christmas</span></td><td>Tree, lights and garlands</td><td class="r num">RM640.00</td></tr>
          <tr><td class="mono">15 Nov</td><td><span class="tag">Studio · Nov</span></td><td>Electricity</td><td class="r num">RM410.00</td></tr>
          <tr><td class="mono">2 Nov</td><td><span class="tag">@momo booking</span></td><td>Smoke fluid</td><td class="r num">RM35.00</td></tr></tbody></table></div></div>
    </div>`,
    ),
})

// ---------- Notifications ----------
SCREENS.push({
  id: 'admin-notifications',
  group: 'Admin',
  title: 'Notifications',
  note: 'In-app bell; the same events go to the owner’s Android phone as web push',
  html: () =>
    ashell(
      'dashboard',
      'Notifications',
      `
    <div class="stack" style="--gap:12px;max-width:720px">
      <div class="row spread"><div class="chips"><span class="chip on">Unread<span class="n">3</span></span><span class="chip">All</span></div><a class="link small" href="#">Mark all read</a></div>
      <div class="list">${[
        [
          'alert',
          'var(--warn)',
          'New enquiry overlaps 2 others',
          '@hanabi_cos · Cyberpunk, Thu 10 Dec 14:00–16:00',
          '2 min ago',
          1,
        ],
        [
          'receipt',
          'var(--info)',
          'Receipt uploaded',
          '@aki.portraits · extension RM120',
          '18 min ago',
          1,
        ],
        [
          'clock',
          'var(--accent)',
          'Starts in 30 minutes',
          '@leo.frames · Cyberpunk, tomorrow 14:00',
          '1 h ago',
          1,
        ],
        [
          'x',
          'var(--bad)',
          'Payment deadline passed',
          '@vex.cos · Retro Bar, 5 Dec. The time is free again.',
          'Yesterday',
          0,
        ],
        [
          'inbox',
          'var(--sec)',
          'New enquiry',
          '@yuki.wonder · Fantasy Christmas, Sat 19 Dec',
          'Yesterday',
          0,
        ],
      ]
        .map(
          ([i, c, t, d, w, u]) =>
            `<a class="row top" data-go="admin-review" href="#" style="--gap:12px;text-decoration:none"><span style="color:${c};margin-top:2px">${icon(i)}</span><div class="grow"><div class="${u ? 'strong' : ''}">${t}</div><div class="small sec">${d}</div></div><span class="mono muted" style="white-space:nowrap">${w}</span>${u ? '<span class="dot" style="background:var(--accent);margin-top:8px"></span>' : ''}</a>`,
        )
        .join('')}</div>
      <div class="note-box">${icon('phone')}<div class="small"><div class="strong">Push notifications are on for this phone</div><div class="sec">Installed as an app on this Android phone. <a class="link" href="#">Manage devices</a></div></div></div>
    </div>`,
    ),
})

// ---------- Settings ----------
SCREENS.push({
  id: 'admin-settings',
  group: 'Admin',
  title: 'Settings and pop-outs',
  note: 'Studio details, payment QR, hours, rules, terms, message templates, retention, pop-outs and admins',
  html: () => {
    const sections = [
      ['pin', 'Studio and address'],
      ['receipt', 'Payment QR'],
      ['clock', 'Hours and blackout dates'],
      ['shield', 'Booking rules and limits'],
      ['file', 'Terms and privacy'],
      ['send', 'Message templates'],
      ['bell', 'Reminders and retention'],
      ['image', 'Pop-outs'],
      ['users', 'Admins and devices'],
    ]
    return ashell(
      'settings',
      'Settings',
      `
    <div class="cols setgrid">
      <div class="panel flush"><div class="list" style="padding:0 16px">${sections.map(([i, l], k) => `<div class="row" style="--gap:12px;${k === 0 ? 'color:var(--text)' : 'color:var(--sec)'}">${icon(i)}<span class="grow">${l}</span>${icon('chevronR', 16)}</div>`).join('')}</div></div>
      <div class="stack d-only" style="--gap:16px">
        <div class="panel stack" style="--gap:14px"><span class="strong">Studio and address</span>
          <label class="field"><span>Address <span class="tag" style="margin-left:6px">${icon('lock', 12)} Shown only to reserved bookings</span></span><div class="input area">Unit 3-2, Jalan Contoh 7/2, 47301 Petaling Jaya, Selangor</div></label>
          <label class="field"><span>Arrival instructions</span><div class="input area">Take the lift to level 3 and turn left. Press the bell once.</div></label>
          <div class="cols c2" style="gap:12px"><label class="field"><span>Instagram handle</span><div class="input"><span class="muted">@</span>studio.handle</div></label><label class="field"><span>Payment deadline after approval</span><div class="input">2 days</div></label></div></div>
        <div class="panel stack" style="--gap:12px"><div class="row spread"><span class="strong">Pop-outs</span><span class="btn sm quiet">${icon('plus', 16)} New</span></div>
          <div class="list small">
            <div class="row" style="--gap:12px"><span class="sec">${icon('grip', 16)}</span><div class="ph" style="width:44px;height:44px;flex:none">${img('fantasy-christmas-theme/179560872825.webp')}</div><div class="grow"><div class="strong">Fantasy Christmas is open</div><div class="sec">All pages · 1–31 Dec · button to the theme</div></div><span class="toggle on"></span></div>
            <div class="row" style="--gap:12px"><span class="sec">${icon('grip', 16)}</span><div class="ph" style="width:44px;height:44px;flex:none;display:grid;place-items:center;color:var(--muted)">${icon('info')}</div><div class="grow"><div class="strong">Closed 24–25 Dec</div><div class="sec">All pages · 15–25 Dec</div></div><span class="toggle on"></span></div>
            <div class="row" style="--gap:12px;opacity:.6"><span class="sec">${icon('grip', 16)}</span><div class="ph" style="width:44px;height:44px;flex:none">${img('halloween-temple/1.webp')}</div><div class="grow"><div class="strong">Last days of Halloween Temple</div><div class="sec">Halloween Temple page · ended</div></div><span class="toggle"></span></div></div></div>
      </div>
    </div>`,
    )
  },
})

// ---------- Audit log ----------
SCREENS.push({
  id: 'admin-audit',
  group: 'Admin',
  title: 'Audit log (Owner)',
  note: 'Who changed what and when, with before and after; views of customer details are logged too',
  html: () =>
    ashell(
      'audit',
      'Audit log',
      `
    <div class="stack" style="--gap:14px">
      <div class="row wrapr" style="--gap:8px"><div class="chips"><span class="chip on">Everyone</span><span class="chip">Owner</span><span class="chip">Mei</span><span class="chip">System</span></div><div class="input small d-only" style="min-height:34px;width:200px">${icon('filter', 16)}<span class="muted">All actions</span></div></div>
      <div class="panel flush d-only"><table class="table small"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Change</th></tr></thead><tbody>
        ${[
          ['2 Dec 16:40', 'Owner', 'Added extension', '@aki.portraits', '+1 h · RM120'],
          ['2 Dec 09:12', 'Mei', 'Viewed customer details', '@rei.cosplay', '—'],
          ['1 Dec 22:05', 'Mei', 'Edited theme', 'Fantasy Christmas', 'Basic adult RM170 → RM190'],
          ['1 Dec 18:00', 'System', 'Expired enquiry', '@vex.cos', 'Approved → Expired'],
          ['30 Nov 14:31', 'Owner', 'Marked paid (cash)', '@momo', 'Unpaid → Paid'],
          ['30 Nov 11:02', 'Owner', 'Moved to bin', 'Rooftop Night', 'Disabled → In bin'],
        ]
          .map(
            (r) =>
              `<tr><td class="mono sec">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td class="sec">${r[3]}</td><td class="mono">${r[4]}</td></tr>`,
          )
          .join('')}</tbody></table></div>
      <div class="p-only list small">${[
        ['2 Dec 16:40', 'Owner added extension', '@aki.portraits · +1 h · RM120'],
        ['2 Dec 09:12', 'Mei viewed customer details', '@rei.cosplay'],
        ['1 Dec 22:05', 'Mei edited theme', 'Fantasy Christmas · Basic adult RM170 → RM190'],
        ['1 Dec 18:00', 'System expired enquiry', '@vex.cos · Approved → Expired'],
      ]
        .map(
          (r) =>
            `<div class="stack" style="--gap:2px"><span class="mono muted">${r[0]}</span><span>${r[1]}</span><span class="sec">${r[2]}</span></div>`,
        )
        .join('')}</div>
    </div>`,
    ),
})

// ---------- Promotions (approved build) ----------
{
  const rows = [
    [
      'promo/christmas-20.webp',
      'Christmas set offer: 20% off',
      '1–31 Dec 2026',
      'st-ok',
      'Showing',
      true,
    ],
    ['retro-bar/1.webp', 'Take over the whole studio', 'No end date', 'st-ok', 'Showing', true],
    ['', 'New set: Gothic Chapel', '1 Dec 2026 – 15 Jan 2027', 'st-ok', 'Showing', true],
    ['halloween-temple/1.webp', 'Halloween night shoots', 'Ended 31 Oct', '', 'Ended', false],
  ]
  const at = SCREENS.findIndex((s) => s.id === 'admin-theme-edit') + 1
  SCREENS.splice(at, 0, {
    id: 'admin-promotions',
    group: 'Admin',
    title: 'Promotions',
    note: 'Posters for the Promotions section of the home page: order, dates, link and on/off',
    html: () =>
      ashell(
        'promos',
        'Promotions',
        `<div class="stack" style="--gap:16px">
      <div class="row spread wrapr" style="--gap:12px"><p class="small sec">Shown on the home page in this order, only between their dates.</p><span class="btn sm">${icon('plus', 16)} New promotion</span></div>
      <div class="cols aside">
        <div class="list">${rows
          .map(
            (
              [src, t, d, cls, st, on],
              i,
            ) => `<div class="row" style="--gap:12px;${on ? '' : 'opacity:.6'}"><span class="sec">${icon('grip', 16)}</span>
            <div class="ph" style="width:48px;aspect-ratio:9/16;flex:none;border-radius:6px;${i === 0 ? 'outline:1px solid var(--accent);outline-offset:2px' : ''}">${src ? img(src) : `<div style="display:grid;place-items:center;height:100%;color:var(--muted)">${icon('image', 16)}</div>`}</div>
            <div class="grow"><div class="strong">${t}</div><div class="small sec">${status(cls, st)} <span class="mono muted" style="margin-left:6px">${d}</span></div></div>
            <span class="toggle ${on ? 'on' : ''}"></span></div>`,
          )
          .join('')}</div>
        <div class="panel stack" style="--gap:14px"><span class="strong">Edit promotion</span>
          <div class="row top" style="--gap:14px"><div class="ph" style="width:96px;aspect-ratio:9/16;flex:none;border-radius:8px">${img('promo/christmas-20.webp')}</div>
            <div class="stack small sec" style="--gap:8px"><span>Poster, portrait 9:16 like an Instagram story</span><span class="btn sm quiet">${icon('upload', 16)} Replace poster</span></div></div>
          <label class="field"><span>Title</span><div class="input">Christmas set offer: 20% off</div></label>
          <label class="field"><span>Text</span><div class="input area">Our thank-you for a year of shoots. 20% off bookings on the Fantasy Christmas set this month.</div></label>
          <div class="cols c2" style="gap:12px"><label class="field"><span>Show from</span><div class="input">1 Dec 2026</div></label><label class="field"><span>Until</span><div class="input">31 Dec 2026</div></label></div>
          <div class="cols c2" style="gap:12px"><label class="field"><span>Button text</span><div class="input">Book the Christmas set</div></label><label class="field"><span>Button opens</span><div class="input">Fantasy Christmas<span class="end">${icon('chevronD', 16)}</span></div></label></div>
          <div class="note-box">${icon('info')}<div class="small sec">Promotions are display only. Apply the discount as a line item when you approve the enquiry.</div></div>
          <span class="btn">Save</span>
        </div>
      </div></div>`,
      ),
  })
}
