// The availability image (spec 1.5.5 "Availability image", TC-E2E-07): one theme's month as a 1080 x 1350 PNG
// for Instagram posts and DMs. Free, partly and fully booked days with the taken times; enquired time is
// dashed because it may free up. It never shows names. The preview on screen is this same canvas.
import { addDays } from '../../../lib/dates'
import type { Theme } from '../../catalog/api'
import {
  dayState,
  daysInMonth,
  isoDate,
  monthLabel,
  rangesOnDay,
  rangeText,
  type Month,
  type Taken,
  type TakenKind,
} from '../../calendar/month'
import { themesOnDate } from '../../enquiry/draft'
import { fromMinutes } from '../../enquiry/timeSlots'

export const IMAGE_WIDTH = 1080
export const IMAGE_HEIGHT = 1350

export type CellKind = 'out' | 'closed' | 'free' | 'part' | 'full'

export interface Cell {
  day: number
  kind: CellKind
  chips: { text: string; kind: TakenKind }[]
}

/**
 * The month's cells, Monday first. Days of other months and days already past are 'out'; days the theme
 * is not running are 'closed'. Chips are taken times inside opening hours, earliest first.
 */
export function monthCells(
  m: Month,
  theme: Theme,
  taken: Taken[],
  today: string,
  opens: number,
  closes: number,
): Cell[] {
  const first = isoDate(m.year, m.month, 1)
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const total = Math.ceil((lead + daysInMonth(m)) / 7) * 7
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(first, i - lead)
    const day = Number(date.slice(8))
    if (!date.startsWith(first.slice(0, 8)) || date < today) return { day, kind: 'out', chips: [] }
    if (themesOnDate([theme], date).length === 0) return { day, kind: 'closed', chips: [] }
    const ranges = rangesOnDay(taken, theme.id, date)
      .map((r) => ({ ...r, from: Math.max(r.from, opens), to: Math.min(r.to, closes) }))
      .filter((r) => r.to > r.from)
    const state = dayState(ranges, opens, closes)
    return {
      day,
      kind: state,
      chips:
        state === 'full'
          ? []
          : ranges.map((r) => ({ text: rangeText(r.from, r.to), kind: r.kind })),
    }
  })
}

// ---------------------------------------------------------------- drawing

const COLOURS = {
  bg: '#363636',
  text: '#fff2df',
  sec: 'rgba(255, 242, 223, 0.8)',
  muted: 'rgba(255, 242, 223, 0.6)',
  line: 'rgba(255, 242, 223, 0.18)',
  cell: 'rgba(255, 242, 223, 0.06)',
  part: 'rgba(255, 138, 0, 0.22)',
  accent: '#ff8a00',
}
const DISPLAY = '"Cormorant Garamond", serif'
const BODY = 'Manrope, sans-serif'
const MONO = '"IBM Plex Mono", monospace'
const PAD_X = 52
const PAD_Y = 48
const GAP = 8
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_CHIPS = 4

/** Waits for the fonts the image uses, so the first draw is not in a fallback font. */
export async function loadImageFonts(): Promise<void> {
  await Promise.all(
    [`600 52px ${DISPLAY}`, `700 24px ${BODY}`, `600 22px ${BODY}`, `600 15px ${MONO}`].map((f) =>
      document.fonts.load(f),
    ),
  )
}

export interface ImageData {
  month: Month
  themeTitle: string
  cells: Cell[]
  opens: number
  closes: number
  logo: HTMLImageElement | null
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export function drawAvailabilityImage(canvas: HTMLCanvasElement, data: ImageData) {
  canvas.width = IMAGE_WIDTH
  canvas.height = IMAGE_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = COLOURS.bg
  ctx.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT)
  ctx.textBaseline = 'alphabetic'

  const top = drawHeader(ctx, data)
  const legendBottom = drawLegend(ctx, top + 24)
  const footTop = IMAGE_HEIGHT - PAD_Y - 22
  drawMonth(ctx, data.cells, legendBottom + 24, footTop - 24)

  ctx.font = `600 22px ${BODY}`
  ctx.fillStyle = COLOURS.sec
  ctx.textAlign = 'left'
  ctx.fillText(
    `Times show when the set is taken, ${fromMinutes(data.opens)}–${fromMinutes(data.closes)} daily`,
    PAD_X,
    IMAGE_HEIGHT - PAD_Y,
  )
  ctx.fillStyle = COLOURS.accent
  ctx.textAlign = 'right'
  ctx.font = `700 22px ${BODY}`
  ctx.fillText('DM us to book', IMAGE_WIDTH - PAD_X, IMAGE_HEIGHT - PAD_Y)
}

/** Logo, wordmark, theme and month. Returns the bottom edge. */
function drawHeader(ctx: CanvasRenderingContext2D, data: ImageData): number {
  const size = 76
  let x = PAD_X
  if (data.logo) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x + size / 2, PAD_Y + size / 2, size / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.drawImage(data.logo, x, PAD_Y, size, size)
    x += size + 20
  }
  ctx.fillStyle = COLOURS.text
  ctx.textAlign = 'left'
  ctx.font = `600 38px ${DISPLAY}`
  ctx.fillText('TAKA STUDIO', x, PAD_Y + size / 2 + 12)

  ctx.textAlign = 'right'
  ctx.font = `600 52px ${DISPLAY}`
  ctx.fillText(data.themeTitle, IMAGE_WIDTH - PAD_X, PAD_Y + 44, 560)
  ctx.fillStyle = COLOURS.accent
  ctx.font = `700 24px ${BODY}`
  ctx.fillText(monthLabel(data.month), IMAGE_WIDTH - PAD_X, PAD_Y + 76)
  return PAD_Y + size
}

/** The key. Returns the bottom edge. */
function drawLegend(ctx: CanvasRenderingContext2D, y: number): number {
  const items: { label: string; draw: (x: number, y: number) => void }[] = [
    {
      label: 'Free all day',
      draw: (x, sy) => {
        ctx.fillStyle = COLOURS.cell
        roundRect(ctx, x, sy, 32, 20, 6)
        ctx.fill()
        ctx.strokeStyle = COLOURS.line
        ctx.stroke()
      },
    },
    {
      label: 'Partly booked',
      draw: (x, sy) => {
        ctx.fillStyle = 'rgba(255, 138, 0, 0.3)'
        roundRect(ctx, x, sy, 32, 20, 6)
        ctx.fill()
      },
    },
    {
      label: 'Fully booked',
      draw: (x, sy) => {
        ctx.fillStyle = COLOURS.text
        roundRect(ctx, x, sy, 32, 20, 6)
        ctx.fill()
      },
    },
    {
      label: 'Enquired, may free up',
      draw: (x, sy) => {
        ctx.setLineDash([5, 4])
        ctx.strokeStyle = COLOURS.sec
        roundRect(ctx, x + 1, sy + 1, 30, 18, 6)
        ctx.stroke()
        ctx.setLineDash([])
      },
    },
  ]
  ctx.font = `600 22px ${BODY}`
  ctx.textAlign = 'left'
  let x = PAD_X
  for (const item of items) {
    item.draw(x, y + 2)
    ctx.fillStyle = COLOURS.sec
    ctx.fillText(item.label, x + 44, y + 20)
    x += 44 + ctx.measureText(item.label).width + 32
  }
  return y + 24
}

function drawMonth(ctx: CanvasRenderingContext2D, cells: Cell[], top: number, bottom: number) {
  const width = (IMAGE_WIDTH - PAD_X * 2 - GAP * 6) / 7
  ctx.font = `700 20px ${BODY}`
  ctx.fillStyle = COLOURS.sec
  ctx.textAlign = 'center'
  WEEKDAYS.forEach((w, i) => ctx.fillText(w, PAD_X + i * (width + GAP) + width / 2, top + 18))
  const gridTop = top + 32
  const rows = cells.length / 7
  const height = (bottom - gridTop - GAP * (rows - 1)) / rows
  cells.forEach((cell, i) => {
    const x = PAD_X + (i % 7) * (width + GAP)
    const y = gridTop + Math.floor(i / 7) * (height + GAP)
    drawCell(ctx, cell, x, y, width, height)
  })
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  cell: Cell,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.globalAlpha = cell.kind === 'out' ? 0.3 : 1
  roundRect(ctx, x, y, w, h, 16)
  if (cell.kind === 'closed') {
    ctx.setLineDash([6, 5])
    ctx.strokeStyle = COLOURS.line
    ctx.stroke()
    ctx.setLineDash([])
  } else {
    ctx.fillStyle =
      cell.kind === 'full' ? COLOURS.text : cell.kind === 'part' ? COLOURS.part : COLOURS.cell
    ctx.fill()
    if (cell.kind === 'free' || cell.kind === 'out') {
      ctx.strokeStyle = COLOURS.line
      ctx.stroke()
    }
  }
  const ink =
    cell.kind === 'full' ? COLOURS.bg : cell.kind === 'closed' ? COLOURS.muted : COLOURS.text
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.font = `700 26px ${BODY}`
  ctx.fillText(String(cell.day), x + 10, y + 32)

  const note =
    cell.kind === 'full'
      ? 'Fully booked'
      : cell.kind === 'closed'
        ? 'Closed'
        : cell.kind !== 'out' && cell.chips.length === 0
          ? 'Free all day'
          : null
  if (note) {
    ctx.font = `600 18px ${BODY}`
    ctx.globalAlpha = cell.kind === 'out' ? 0.3 : 0.85
    ctx.fillText(note, x + 10, y + h - 12, w - 20)
  }
  ctx.globalAlpha = 1
  if (cell.kind === 'out') return

  ctx.font = `600 15px ${MONO}`
  const shown = cell.chips.length > MAX_CHIPS ? cell.chips.slice(0, MAX_CHIPS - 1) : cell.chips
  shown.forEach((chip, i) => {
    const cy = y + 44 + i * 26
    if (cy + 22 > y + h - 4) return
    roundRect(ctx, x + 6, cy, w - 12, 22, 6)
    if (chip.kind === 'reserved') {
      ctx.fillStyle = COLOURS.text
      ctx.fill()
      ctx.fillStyle = COLOURS.bg
    } else {
      ctx.setLineDash([4, 3])
      ctx.strokeStyle = COLOURS.sec
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = COLOURS.text
    }
    ctx.fillText(chip.text, x + 11, cy + 17, w - 22)
  })
  if (shown.length < cell.chips.length) {
    ctx.font = `600 16px ${BODY}`
    ctx.fillStyle = COLOURS.text
    ctx.fillText(
      `+${cell.chips.length - shown.length} more`,
      x + 10,
      y + 44 + shown.length * 26 + 16,
    )
  }
}
