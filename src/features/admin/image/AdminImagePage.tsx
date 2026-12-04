import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Icon } from '../../../components/Icon'
import { LoadState } from '../../../components/PageShell'
import { studioDate } from '../../../lib/dates'
import { LOGO_PATH, mediaUrl } from '../../../lib/media'
import { gap } from '../../../lib/style'
import { useThemes } from '../../catalog/queries'
import { useMonthAvailability, useStudioSettings } from '../../calendar/availabilityApi'
import {
  addMonths,
  calendarThemes,
  monthKey,
  monthLabel,
  parseMonth,
  type Month,
} from '../../calendar/month'
import { toMinutes } from '../../enquiry/timeSlots'
import { AdminTopBar } from '../AdminLayout'
import { drawAvailabilityImage, loadImageFonts } from './availabilityCanvas'
import { IMAGE_HEIGHT, IMAGE_WIDTH, monthCells } from './availabilityImage'

// The availability image page (spec 1.5.5 "Availability image", TC-E2E-07): pick a theme and month, check
// the preview and download it as a PNG for Instagram.

const MONTHS_AHEAD = 12

/** The white logo, loaded so the canvas can draw it (the storage bucket allows cross-origin reads). */
function useLogo(): HTMLImageElement | null {
  const [logo, setLogo] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    const src = mediaUrl(LOGO_PATH)
    if (!src) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => setLogo(img)
    img.src = src
    return () => {
      img.onload = null
    }
  }, [])
  return logo
}

export function AdminImagePage() {
  const themes = useThemes()
  const settings = useStudioSettings()
  const [params, setParams] = useSearchParams()
  const today = studioDate()
  const thisMonth = parseMonth(today)!
  const listed = themes.data ? calendarThemes(themes.data) : []
  const theme = listed.find((t) => t.slug === params.get('theme')) ?? listed[0]
  const asked = parseMonth(params.get('month'))
  const month: Month =
    asked &&
    monthKey(asked) >= monthKey(thisMonth) &&
    monthKey(asked) <= monthKey(addMonths(thisMonth, MONTHS_AHEAD))
      ? asked
      : thisMonth
  const availability = useMonthAvailability(theme ? [theme.id] : [], month)
  const logo = useLogo()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const set = (change: Record<string, string>) => {
    setSaved(null)
    setParams({ ...Object.fromEntries(params), ...change }, { replace: true })
  }

  const isReady = Boolean(theme && settings.data && availability.data)
  const key = monthKey(month)
  useEffect(() => {
    if (!theme || !settings.data || !availability.data || !canvas.current) return
    const target = canvas.current
    const opens = toMinutes(settings.data.opens_at)
    const closes = toMinutes(settings.data.closes_at)
    const shown = parseMonth(key)!
    const data = {
      month: shown,
      themeTitle: theme.title,
      cells: monthCells(shown, theme, availability.data, today, opens, closes),
      opens,
      closes,
      logo,
    }
    let isCurrent = true
    void loadImageFonts()
      .catch(() => undefined)
      .then(() => {
        if (isCurrent) drawAvailabilityImage(target, data)
      })
    return () => {
      isCurrent = false
    }
  }, [theme, settings.data, availability.data, key, today, logo])

  function download() {
    if (!theme || !canvas.current) return
    const name = `${theme.slug}-${monthLabel(month).toLowerCase().replace(' ', '-')}.png`
    canvas.current.toBlob((blob) => {
      if (!blob) return setSaved('The image could not be made. Try again.')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
      setSaved(`Saved ${name} (${IMAGE_WIDTH} × ${IMAGE_HEIGHT})`)
    }, 'image/png')
  }

  if (!themes.data || !settings.data)
    return (
      <>
        <AdminTopBar title="Availability image" />
        <LoadState isError={themes.isError || settings.isError} />
      </>
    )

  const isFirst = monthKey(month) === monthKey(thisMonth)
  const isLast = monthKey(month) === monthKey(addMonths(thisMonth, MONTHS_AHEAD))
  return (
    <>
      <AdminTopBar title="Availability image" />
      <div className="abody">
        <div className="cols aside">
          <div className="stack" style={{ ...gap('14px'), order: 2 }}>
            <label className="field">
              <span>Theme</span>
              <select
                className="input"
                value={theme?.slug ?? ''}
                onChange={(e) => set({ theme: e.target.value })}
              >
                {listed.map((t) => (
                  <option key={t.id} value={t.slug}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Month</span>
              <div className="row monthpick" style={gap('8px')}>
                <button
                  type="button"
                  className="iconbtn"
                  aria-label="Previous month"
                  disabled={isFirst}
                  onClick={() => set({ month: monthKey(addMonths(month, -1)) })}
                >
                  <Icon name="chevronL" size={18} />
                </button>
                <span className="strong mlabel">{monthLabel(month)}</span>
                <button
                  type="button"
                  className="iconbtn"
                  aria-label="Next month"
                  disabled={isLast}
                  onClick={() => set({ month: monthKey(addMonths(month, 1)) })}
                >
                  <Icon name="chevronR" size={18} />
                </button>
              </div>
            </div>
            <button type="button" className="btn" disabled={!isReady} onClick={download}>
              <Icon name="download" size={16} /> Download PNG
            </button>
            {saved && (
              <p className="small ok-note" role="status">
                {saved}
              </p>
            )}
            {availability.isError && (
              <p className="small bad-text" role="alert">
                Bookings could not load. Try again in a moment.
              </p>
            )}
            <p className="small muted">
              {IMAGE_WIDTH} × {IMAGE_HEIGHT} PNG for Instagram posts and DMs. Taken times come from
              reserved and enquired bookings. Names are never shown.
            </p>
          </div>
          <div className="ai-wrap">
            {theme ? (
              <canvas
                ref={canvas}
                className="availimg"
                width={IMAGE_WIDTH}
                height={IMAGE_HEIGHT}
                role="img"
                aria-label={`${theme.title} availability, ${monthLabel(month)}`}
              />
            ) : (
              <p className="sec">No themes are listed.</p>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
