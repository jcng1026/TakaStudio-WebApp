// The enquiry form's time choices (spec 1.5.4): a 30-minute grid inside opening hours, at least 1 hour and
// at least the package's length. The database checks the same rules again on submit (private.time_error).

const STEP_MINUTES = 30

/** '10:00' or '10:00:00' -> minutes after midnight. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** Minutes after midnight -> 'HH:MM'. */
export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** The shortest booking for a package: its fixed length, or 1 hour for hourly packages. */
export function minimumHours(packageHours: number | null): number {
  return packageHours ?? 1
}

/** Start times that leave room for the minimum booking before closing. */
export function startOptions(opens: string, closes: string, minHours: number): string[] {
  const options: string[] = []
  for (let t = toMinutes(opens); t + minHours * 60 <= toMinutes(closes); t += STEP_MINUTES)
    options.push(fromMinutes(t))
  return options
}

/** End times from the minimum length after the start up to closing. */
export function endOptions(start: string, closes: string, minHours: number): string[] {
  const options: string[] = []
  for (let t = toMinutes(start) + minHours * 60; t <= toMinutes(closes); t += STEP_MINUTES)
    options.push(fromMinutes(t))
  return options
}

export function durationHours(start: string, end: string): number {
  return (toMinutes(end) - toMinutes(start)) / 60
}

const hoursText = (h: number) => `${h} hour${h === 1 ? '' : 's'}`

/** '3 hours, included in Small Group' or '4 hours: 3 in Small Group + 1 extra'. */
export function durationLabel(hours: number, packageName: string, packageHours: number | null) {
  const included = minimumHours(packageHours)
  const extra = hours - included
  if (extra <= 0) return `${hoursText(hours)}, included in ${packageName}`
  return `${hoursText(hours)}: ${included} in ${packageName} + ${extra} extra`
}
