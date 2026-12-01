import { expect, test } from '@playwright/test'

test('home page loads', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1, name: 'TakaStudio' })).toBeVisible()
})

test('health page reaches the database', async ({ page }) => {
  await page.goto('/health')

  await expect(page.getByTestId('db-status')).toHaveText('OK')
})

test('unknown links show a not-found page with a way home', async ({ page }) => {
  await page.goto('/no-such-page')

  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to TakaStudio' }).click()
  await expect(page).toHaveURL('/')
})

test('pages fit the screen without sideways scrolling', async ({ page }) => {
  for (const path of ['/', '/health']) {
    await page.goto(path)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, path).toBe(0)
  }
})
