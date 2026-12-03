import { expect, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'

// Promotions admin (spec 2.2): create, show on the home page with a safe button link, switch off.
test('admins create a promotion that shows on the home page until switched off', async ({
  page,
}, testInfo) => {
  await signInAsAdmin(page, testInfo)
  const title = `Test offer ${testInfo.project.name} ${Date.now() % 100000}`

  await page.getByRole('link', { name: 'Promotions' }).first().click()
  await page.getByRole('link', { name: 'New promotion' }).click()
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Text', { exact: true }).fill('Made by the end-to-end test.')
  await page.getByLabel('Button text').fill('See packages')

  // Unsafe links are refused before saving.
  await page.getByLabel('Button opens').fill('//evil.example')
  await page.getByRole('button', { name: 'Create promotion' }).click()
  await expect(page.getByRole('alert')).toContainText('https:// link')

  await page.getByLabel('Button opens').fill('/#packages')
  await page.getByRole('button', { name: 'Create promotion' }).click()
  await expect(page.getByRole('button', { name: 'Upload poster' })).toBeAttached()

  const home = await page.context().newPage()
  await home.goto('/')
  await home.getByRole('button', { name: `${title}: see details` }).click()
  await expect(
    home.getByRole('dialog', { name: title }).getByRole('link', { name: 'See packages' }),
  ).toHaveAttribute('href', '/#packages')

  await page.getByLabel('Show on the home page').uncheck()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status')).toContainText('Saved')
  await home.reload()
  await expect(home.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(home.getByRole('button', { name: `${title}: see details` })).toHaveCount(0)
})
