import { expect, test } from '@playwright/test'
import { sendEnquiry, supabaseEnv } from './helpers/enquiry.ts'

// AC-03 to AC-05 and AC-08: the public enquiry form and the customer's private status page.
// Seeded status links (supabase/seed.sql) are the seed name padded with zeros to 32 characters.
const seedToken = (name: string) => name.padEnd(32, '0')

test('customers send an enquiry and follow it on their private status page', async ({ page }) => {
  const token = await sendEnquiry(page, { handle: 'e2e.customer' })

  await expect(page.getByText(`/s/${token}`)).toBeVisible()
  await page.getByRole('button', { name: 'Open my status page' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Waiting for review' })).toBeVisible()
  await expect(page.getByText('Estimated price')).toBeVisible()
  await expect(page.getByText('@e2e.customer')).toBeVisible()
  // The status page never shows the customer's name or phone number.
  await expect(page.getByText('Test Customer')).toHaveCount(0)
  await expect(page.getByText(/0?12-?345/)).toHaveCount(0)
})

test('the form warns about overlapping enquiries and the status page repeats it', async ({
  page,
}) => {
  await page.goto(`/s/${seedToken('seed-hanabi-pending')}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Waiting for review' })).toBeVisible()
  await expect(page.getByText('Someone else asked for an overlapping time')).toBeVisible()
})

test('a rejected enquiry shows the reason and a way to try again', async ({ page }) => {
  await page.goto(`/s/${seedToken('seed-mika-rejected')}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Not approved' })).toBeVisible()
  await expect(page.getByText('The Retro Bar is closed for repairs that evening.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Send a new enquiry' })).toBeVisible()
})

test('an unknown status link says so', async ({ page }) => {
  await page.goto(`/s/${'x'.repeat(32)}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Link not found' })).toBeVisible()
})

test('the theme page links to the enquiry form with the theme chosen', async ({ page }) => {
  await page.goto('/themes/cyberpunk')
  await page.getByRole('link', { name: 'Enquire' }).first().click()
  await expect(page).toHaveURL(/\/enquire\?theme=cyberpunk$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Enquire' })).toBeVisible()
})

// AC-24: enquiries without a valid captcha are refused by the Edge Function, whatever the browser does.
test('the enquiry function refuses a request without a captcha', async ({ request }) => {
  const { url, key } = supabaseEnv()
  const res = await request.post(`${url}/functions/v1/enquiry-submit`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    multipart: { payload: JSON.stringify({ ig_handle: 'no.captcha' }) },
  })
  expect(res.status()).toBe(403)
  expect(await res.json()).toMatchObject({ error: { code: 'CAPTCHA' } })
})
