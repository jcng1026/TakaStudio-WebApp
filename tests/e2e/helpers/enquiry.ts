import { expect, type Page } from '@playwright/test'

// Sends an enquiry through the public form (spec 1.5.4). Each call picks a random future slot so repeated
// and parallel runs do not collide with each other's enquiries. Turnstile uses Cloudflare's test site key
// locally and in CI, which always passes.

export interface EnquiryOptions {
  handle: string
  /** Days from today; random 30 to 329 when omitted. */
  dayOffset?: number
  start?: string
  end?: string
}

/** A studio date some days from today. */
export function isoDate(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(d)
}

function randomSlot(): { start: string; end: string } {
  const hour = 10 + Math.floor(Math.random() * 11) // 10:00 to 20:00 starts, one hour long
  return { start: `${hour}:00`, end: `${hour + 1}:00` }
}

/** Fills and sends a Basic enquiry for Cyberpunk; returns the status page token. */
export async function sendEnquiry(page: Page, options: EnquiryOptions): Promise<string> {
  const slot =
    options.start && options.end ? { start: options.start, end: options.end } : randomSlot()
  const day = options.dayOffset ?? 30 + Math.floor(Math.random() * 300)

  await page.goto('/enquire?theme=cyberpunk')
  await page.getByLabel('Date', { exact: true }).fill(isoDate(day))
  await page.getByLabel('Start time').selectOption(slot.start)
  await page.getByLabel('End time').selectOption(slot.end)
  await page.getByLabel('Model 1 nickname').fill('Rin')
  await page.getByLabel('Photographer 2 nickname').fill('Kai')
  await page.getByLabel('Instagram handle').fill(options.handle)
  await page.getByLabel('Name', { exact: true }).fill('Test Customer')
  await page.getByRole('textbox', { name: 'Phone', exact: true }).fill('012-345 6789')
  await page.getByRole('checkbox', { name: /booking terms/ }).check()
  await page.getByRole('checkbox', { name: /privacy notice/ }).check()
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue('', {
    timeout: 15_000,
  })
  await page.getByRole('button', { name: 'Send enquiry' }).first().click()

  await expect(page.getByRole('heading', { name: 'Enquiry sent' })).toBeVisible()
  const token = new URL(page.url()).pathname.split('/').pop()
  if (!token) throw new Error('No status token in the URL')
  return token
}

/** Local Supabase settings from .env.local (written by CI before the end-to-end run). */
export function supabaseEnv(): { url: string; key: string } {
  process.loadEnvFile('.env.local')
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('.env.local is missing the Supabase settings')
  return { url, key }
}
