import { expect, type Page, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'
import { sendEnquiry } from './helpers/enquiry.ts'

// AC-06 to AC-08: admins review enquiries, approve with line items and a deadline, or reject with a reason,
// and the customer sees the outcome on the status page.

const uniqueHandle = (prefix: string) => `${prefix}${Date.now() % 1_000_000}`

async function openEnquiry(page: Page, handle: string) {
  await page
    .getByRole('link', { name: new RegExp(`@${handle}`) })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: `@${handle}` })).toBeVisible()
}

test.beforeEach(async ({ context }) => {
  // "Open DM" goes to Instagram; keep the tests offline.
  await context.route('https://ig.me/**', (route) => route.fulfill({ body: 'Instagram' }))
})

test('admins approve an enquiry with a line item and the customer sees the price', async ({
  page,
}, testInfo) => {
  const handle = uniqueHandle('e2e.ok.')
  const token = await sendEnquiry(page, { handle })
  await signInAsAdmin(page, testInfo)

  // Seeded overlapping enquiries carry their flags in the list.
  await expect(
    page
      .getByText(/Overlaps \d+ other/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible()
  await openEnquiry(page, handle)
  await expect(page.getByText('Viewing customer details is logged.')).toBeVisible()
  await expect(page.getByText('Test Customer')).toBeVisible()

  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: `Approve @${handle}` })
  await sheet.getByRole('button', { name: 'Add line' }).click()
  await sheet.getByLabel('Line 1 reason').fill('Smoke machine refill')
  await sheet.getByLabel('Line 1 amount in ringgit').fill('20')
  await expect(sheet.getByText(/is approved\. Total RM\d+/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Approve, copy message and open DM' }).click()

  const done = page.getByRole('dialog', { name: 'Approved' })
  await expect(done.getByRole('link', { name: 'Open DM' })).toBeVisible()
  await done.getByRole('button', { name: 'Done' }).click()
  await expect(
    page.getByText('Approved', { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible()

  await page.goto(`/s/${token}`)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Approved · pay to reserve' }),
  ).toBeVisible()
  await expect(page.getByText('Smoke machine refill')).toBeVisible()
  await expect(page.getByText(/^Pay by /)).toBeVisible()
})

test('admins reject an enquiry and the customer sees the reason', async ({ page }, testInfo) => {
  const handle = uniqueHandle('e2e.no.')
  const token = await sendEnquiry(page, { handle })
  await signInAsAdmin(page, testInfo)
  await openEnquiry(page, handle)

  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: `Reject @${handle}` })
  await sheet.getByRole('button', { name: 'Reject, copy message and open DM' }).click()
  await expect(sheet.getByRole('alert')).toContainText('Write a reason')
  await sheet.getByLabel('Reason').fill('That time was just booked. Thursday 18:00 is still free.')
  await sheet.getByRole('button', { name: 'Reject, copy message and open DM' }).click()
  await page.getByRole('dialog', { name: 'Rejected' }).getByRole('button', { name: 'Done' }).click()

  await page.goto(`/s/${token}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Not approved' })).toBeVisible()
  await expect(page.getByText('Thursday 18:00 is still free.')).toBeVisible()
})
