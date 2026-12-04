import { basename } from 'node:path'
import { expect, type Page, type TestInfo } from '@playwright/test'

// Seeded local accounts (supabase/seed.sql). Phone and desktop runs use different ones so their emailed
// codes never collide. Each account may request 5 codes an hour: run `npm run db:reset` when repeating.
export const MAILPIT = 'http://127.0.0.1:55324'
// Each spec file gets its own pair of accounts, because a new code replaces an account's previous one.
const OWNER = { password: 'local-owner-password', role: 'owner' } as const
const ADMIN = { password: 'local-admin-password', role: 'admin' } as const
const ACCOUNTS: Record<string, { email: string; password: string; role: 'owner' | 'admin' }> = {
  'admin-login.spec.ts:desktop': { email: 'owner@takastudio.test', ...OWNER },
  'admin-login.spec.ts:phone': { email: 'admin@takastudio.test', ...ADMIN },
  'admin-themes.spec.ts:desktop': { email: 'owner2@takastudio.test', ...OWNER },
  'admin-themes.spec.ts:phone': { email: 'admin2@takastudio.test', ...ADMIN },
  'admin-promotions.spec.ts:desktop': { email: 'owner3@takastudio.test', ...OWNER },
  'admin-promotions.spec.ts:phone': { email: 'admin3@takastudio.test', ...ADMIN },
  'admin-enquiries.spec.ts:desktop': { email: 'owner4@takastudio.test', ...OWNER },
  'admin-enquiries.spec.ts:phone': { email: 'admin4@takastudio.test', ...ADMIN },
  'admin-links.spec.ts:desktop': { email: 'owner5@takastudio.test', ...OWNER },
  'admin-links.spec.ts:phone': { email: 'admin5@takastudio.test', ...ADMIN },
  'admin-calendar.spec.ts:desktop': { email: 'owner6@takastudio.test', ...OWNER },
  'admin-calendar.spec.ts:phone': { email: 'admin6@takastudio.test', ...ADMIN },
}

export function accountFor(testInfo: TestInfo) {
  const file = basename(testInfo.file)
  const account = ACCOUNTS[`${file}:${testInfo.project.name}`]
  if (!account) throw new Error(`No test account for ${file} on ${testInfo.project.name}`)
  return account
}

export async function latestCode(email: string, after: number): Promise<string | null> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  const { messages = [] } = (await res.json()) as {
    messages?: { Subject: string; Created: string }[]
  }
  const fresh = messages.find((m) => Date.parse(m.Created) >= after)
  return fresh?.Subject.match(/\d{6}/)?.[0] ?? null
}

export async function startSignIn(page: Page, email: string, password: string) {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/login$/)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
}

export async function enterEmailedCode(page: Page, email: string, after: number) {
  let code: string | null = null
  await expect
    .poll(async () => (code = await latestCode(email, after)), { timeout: 15_000 })
    .not.toBeNull()
  await page.getByLabel('Code').fill(code!)
  await page.getByLabel('Trust this device for 30 days').uncheck()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/admin\/enquiries$/)
}

/** Full sign-in for this project's account; lands on the enquiry list. */
export async function signInAsAdmin(page: Page, testInfo: TestInfo) {
  const account = accountFor(testInfo)
  const started = Date.now() - 1000
  await startSignIn(page, account.email, account.password)
  await enterEmailedCode(page, account.email, started)
  return account
}
