// Studio dates are plain calendar dates ('YYYY-MM-DD') in Malaysia time. Which day is "today" is decided
// in the database (public.studio_today); the app only formats dates, without converting time zones, so a
// date never shifts by a day on a device set to another zone.

export const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function toUtc(date: string): Date {
  const m = DATE_RE.exec(date)
  if (!m) throw new Error(`Not a studio date: ${date}`)
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

/** '2026-12-31' -> '31 Dec 2026' (withYear) or '31 Dec'. */
export function formatDate(date: string, { withYear = true } = {}): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(toUtc(date))
}

// Enquiry times are instants (timestamptz). Malaysia keeps UTC+8 all year (no daylight saving), so a studio
// date and time maps to exactly one instant, and instants are shown in Malaysia time on every device.

const STUDIO_TIME_ZONE = 'Asia/Kuala_Lumpur'
const STUDIO_OFFSET = '+08:00'

/** '2026-12-10' + '12:00' -> '2026-12-10T12:00:00+08:00'. */
export function studioInstant(date: string, time: string): string {
  return `${date}T${time}:00${STUDIO_OFFSET}`
}

function studioParts(instant: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)
  return Object.fromEntries(parts.map((p) => [p.type, p.value]))
}

/** The studio's date at this instant: 'YYYY-MM-DD'. */
export function studioDate(instant: Date = new Date()): string {
  const p = studioParts(instant)
  return `${p.year}-${p.month}-${p.day}`
}

/** 'YYYY-MM-DD' plus n days (calendar dates, so no time zone is involved). */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** '12:00' in studio time. */
export function formatTime(iso: string): string {
  const p = studioParts(new Date(iso))
  return `${p.hour}:${p.minute}`
}

/** 'Thu 10 Dec 2026' in studio time. */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: STUDIO_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
    .format(new Date(iso))
    .replace(',', '')
}

/** 'Thu 10 Dec 2026, 12:00–15:00'. */
export function formatWhen(startIso: string, endIso: string): string {
  return `${formatDay(startIso)}, ${formatTime(startIso)}–${formatTime(endIso)}`
}

/** An instant as a datetime-local input value in studio time: 'YYYY-MM-DDTHH:MM'. */
export function toStudioInput(instant: Date): string {
  const p = studioParts(instant)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** A datetime-local value read as studio time -> ISO instant. */
export function fromStudioInput(value: string): string {
  return `${value}:00${STUDIO_OFFSET}`
}
