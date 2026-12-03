import { expect, test } from '@playwright/test'

test('home page loads', async ({ page }) => {
  await page.goto('/')

  await expect(
    page.getByRole('heading', { level: 1, name: 'Themed photo sets for cosplay and portraits' }),
  ).toBeVisible()
})

test('health page reaches the database', async ({ page }) => {
  await page.goto('/health')

  await expect(page.getByTestId('db-status')).toHaveText('OK')
})

test('unknown links show a not-found page with a way home', async ({ page }) => {
  await page.goto('/no-such-page')

  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the home page' }).click()
  await expect(page).toHaveURL('/')
})

// AC-25: every page works at 360 px and 1440 px without sideways scrolling.
const PAGES = [
  '/',
  '/health',
  '/themes/cyberpunk',
  '/themes/halloween-temple',
  '/enquire?theme=cyberpunk',
  `/s/${'seed-hanabi-pending'.padEnd(32, '0')}`,
  '/terms',
]
for (const width of [360, 1440]) {
  test(`pages fit a ${width} px screen without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of PAGES) {
      await page.goto(path)
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBe(0)
    }
  })
}
