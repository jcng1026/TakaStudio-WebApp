import { expect, test } from '@playwright/test'
import { accountFor, enterEmailedCode, startSignIn } from './helpers/admin.ts'

// AC-13: password, then a 6-digit code read from the local test inbox (Mailpit).

test('an admin signs in with a password and an emailed code', async ({ page }, testInfo) => {
  const account = accountFor(testInfo)
  const started = Date.now() - 1000

  await startSignIn(page, account.email, account.password)

  // A wrong code is refused and counted.
  await page.getByLabel('Code').fill('000000')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('tries left')

  await enterEmailedCode(page, account.email, started)
  await expect(page.getByRole('tab', { name: /To review/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('admin pages send visitors to the sign-in page', async ({ page }) => {
  await page.goto('/admin/themes')

  await expect(page).toHaveURL(/\/admin\/login$/)
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible()
})

test('a wrong password is refused without sending a code', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByLabel('Email').fill('owner@takastudio.test')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByRole('alert')).toContainText('do not match')
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible()
})
