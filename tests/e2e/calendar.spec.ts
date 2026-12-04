import { expect, test } from '@playwright/test'
import { isoDate } from './helpers/enquiry.ts'

// AC-02 and the date search (spec 1.5.4 "Public calendar"): a visitor searches a date from the home page,
// picks a free theme and a time on the calendar, and lands on the enquiry form with all of it filled in.
// Gothic Chapel runs from 43 to 87 days ahead in the seed and no other end-to-end test books it.

test('a date search leads to a theme, a time and a filled-in form', async ({ page }) => {
  const date = isoDate(45 + Math.floor(Math.random() * 40))

  await page.goto('/')
  await page.locator('form.quick').getByLabel('Date').fill(date)
  await page.getByRole('button', { name: 'See free themes' }).click()
  await expect(page).toHaveURL(`/find?date=${date}`)
  await expect(page.getByRole('heading', { level: 1, name: /free on/ })).toBeVisible()

  await page
    .locator('.res-row', { hasText: 'Gothic Chapel' })
    .getByRole('link', { name: 'Pick a time' })
    .click()
  await expect(page).toHaveURL(`/calendar?theme=gothic-chapel&date=${date}`)
  const times = page.getByRole('group', { name: 'Times' })
  await times.getByRole('button', { name: '10:30', exact: true }).click()
  await times.getByRole('button', { name: '13:30', exact: true }).click()
  await page.getByRole('link', { name: 'Enquire for 10:30–14:00' }).click()

  await expect(page).toHaveURL(/\/enquire\?/)
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue(date)
  await expect(page.getByLabel('Start time')).toHaveValue('10:30')
  await expect(page.getByLabel('End time')).toHaveValue('14:00')
})
