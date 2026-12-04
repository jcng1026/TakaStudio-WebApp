import { expect, type Page, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'
import { isoDate } from './helpers/enquiry.ts'

// AC-11, AC-12, TC-E2E-03, NT-20 (spec 1.5.4 "Direct enquiry and reservation links"): an admin creates a link
// for a customer; an enquiry link opens the form filled in and editable, a reservation link fixes the time
// and price and reserves on submit with the booking left to pay. A used link does not work again.
// Japanese Classroom is used only here, at a random time, so parallel runs do not share a slot.

const uniqueHandle = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`

function randomSlot() {
  const hour = 10 + Math.floor(Math.random() * 10)
  return {
    date: isoDate(30 + Math.floor(Math.random() * 300)),
    start: `${hour}:00`,
    end: `${hour + 2}:00`,
  }
}

interface NewLink {
  kind: 'Enquiry link' | 'Reservation link'
  date: string
  start: string
  end: string
  handle: string
  price?: string
}

/** Creates a Basic link for Japanese Classroom; returns its path (/e/... or /r/...). */
async function createLink(page: Page, link: NewLink): Promise<string> {
  await page.goto('/admin/links')
  await page.getByRole('radiogroup', { name: 'Kind of link' }).getByText(link.kind).click()
  await page.getByLabel('Date', { exact: true }).fill(link.date)
  await page.getByRole('combobox', { name: /^Start/ }).selectOption(link.start)
  await page.getByRole('combobox', { name: /^End/ }).selectOption(link.end)
  await page.getByRole('checkbox', { name: 'Japanese Classroom' }).check()
  if (link.price) await page.getByLabel('Price (RM)').fill(link.price)
  await page.getByLabel("Customer's Instagram (optional)").fill(link.handle)
  await page.getByRole('button', { name: 'Create link' }).click()

  const shown = page.locator('.mono').filter({ hasText: /\/[er]\/\S+/ })
  await expect(shown).toBeVisible()
  return new URL((await shown.textContent())!.trim()).pathname
}

async function fillCustomer(page: Page) {
  await page.getByLabel('Model 1 nickname').fill('Rin')
  await page.getByLabel('Photographer 2 nickname').fill('Kai')
  await page.getByLabel('Name', { exact: true }).fill('Link Customer')
  await page.getByRole('textbox', { name: 'Phone', exact: true }).fill('012-345 6789')
  await page.getByRole('checkbox', { name: /booking terms/ }).check()
  await page.getByRole('checkbox', { name: /privacy notice/ }).check()
  await expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue('', {
    timeout: 15_000,
  })
}

test.beforeEach(async ({ context }) => {
  await context.route('https://ig.me/**', (route) => route.fulfill({ body: 'Instagram' }))
})

test('a reservation link reserves the time with the booking left to pay', async ({
  page,
}, testInfo) => {
  const slot = randomSlot()
  const handle = uniqueHandle('e2e.rlink.')
  await signInAsAdmin(page, testInfo)
  const path = await createLink(page, { kind: 'Reservation link', ...slot, handle, price: '250' })
  expect(path).toMatch(/^\/r\//)

  // The customer sees the fixed time and price, with no fields to change them.
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1, name: 'Reserve your time' })).toBeVisible()
  await expect(page.getByText(`${slot.start}–${slot.end}`).first()).toBeVisible()
  await expect(page.getByText('RM250')).toBeVisible()
  await expect(page.getByLabel('Date', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Start time')).toHaveCount(0)
  await expect(page.getByLabel('Instagram handle')).toHaveValue(handle)
  await fillCustomer(page)
  await page.getByRole('button', { name: 'Reserve this time' }).click()

  await expect(page).toHaveURL(/\/s\//)
  await expect(page.getByRole('heading', { level: 1, name: 'Reserved' })).toBeVisible()
  await page.getByRole('button', { name: 'Open my status page' }).click()
  await expect(page.getByText('Your time is reserved')).toBeVisible()
  // The booking charge (the agreed RM250) is still to pay, with a receipt upload for it.
  await expect(page.getByText('To pay', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Receipt for Booking')).toBeAttached()
  await expect(page.getByText('Studio address')).toHaveCount(0)

  // NT-20: the link works once.
  await page.goto(path)
  await expect(
    page.getByRole('heading', { name: 'This link has been used or has expired' }),
  ).toBeVisible()
})

test('an enquiry link opens the form filled in and still editable', async ({ page }, testInfo) => {
  const slot = randomSlot()
  const handle = uniqueHandle('e2e.elink.')
  await signInAsAdmin(page, testInfo)
  const path = await createLink(page, { kind: 'Enquiry link', ...slot, handle })
  expect(path).toMatch(/^\/e\//)

  await page.goto(path)
  const date = page.getByLabel('Date', { exact: true })
  await expect(date).toHaveValue(slot.date)
  await expect(date).toBeEditable()
  await expect(page.getByLabel('Start time')).toHaveValue(slot.start)
  await expect(page.getByLabel('End time')).toHaveValue(slot.end)
  await expect(page.getByLabel('Instagram handle')).toHaveValue(handle)
  await fillCustomer(page)
  await page.getByRole('button', { name: 'Send enquiry' }).first().click()
  await expect(page.getByRole('heading', { name: 'Enquiry sent' })).toBeVisible()

  await page.goto('/admin/links')
  const row = page.getByRole('row').filter({ hasText: `@${handle}` })
  await expect(row.getByRole('link', { name: 'Used' })).toBeVisible()
})
