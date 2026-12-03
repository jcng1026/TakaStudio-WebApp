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
