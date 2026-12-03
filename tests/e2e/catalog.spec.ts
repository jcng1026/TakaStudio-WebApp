import { expect, test } from '@playwright/test'

// Runs against the local stack's seed data (supabase/seed.sql). AC-01, AC-25.

test('home lists visible themes and hides disabled ones; filters work', async ({ page }) => {
  await page.goto('/')
  const themes = page.locator('#themes')

  await expect(themes.getByRole('link', { name: /Cyberpunk/ })).toBeVisible()
  await expect(themes.getByRole('link', { name: /Halloween Temple/ })).toContainText('view only')

  await themes.getByRole('button', { name: 'Ended' }).click()
  await expect(themes.getByRole('link')).toHaveCount(1)
  await expect(themes.getByRole('link', { name: /Halloween Temple/ })).toBeVisible()
})

test('home shows the four packages with prices from the database', async ({ page }) => {
  await page.goto('/#packages')
  const packages = page.locator('#packages')

  await expect(packages.getByText('Full Studio')).toBeVisible()
  await expect(packages.getByText('RM712')).toBeVisible()
})

test('a promotion opens its details and closes again', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Take over the whole studio: see details' }).click()

  const sheet = page.getByRole('dialog', { name: 'Take over the whole studio' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'See packages' })).toHaveAttribute(
    'href',
    '/#packages',
  )
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
})

test('a limited-time theme shows its own prices', async ({ page }) => {
  await page.goto('/themes/fantasy-christmas')

  await expect(page.getByRole('heading', { level: 1, name: 'Fantasy Christmas' })).toBeVisible()
  const basicRow = page.getByRole('row', { name: /^Basic/ })
  await expect(basicRow).toContainText('RM190')
  await expect(basicRow).toContainText('RM135')
})

test('an ended theme is viewable with a warning and cannot be booked', async ({ page }) => {
  await page.goto('/themes/halloween-temple')

  await expect(page.getByRole('note')).toContainText('This theme ended')
  // Desktop shows it beside the details; phones show it in the sticky bar.
  await expect(page.getByText('Booking closed').filter({ visible: true })).toHaveCount(1)
})

test('unknown theme links show the not-found page', async ({ page }) => {
  await page.goto('/themes/no-such-theme')

  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
})
