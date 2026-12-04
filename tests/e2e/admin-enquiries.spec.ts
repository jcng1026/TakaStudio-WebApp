import { expect, type Page, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'
import { sendEnquiry } from './helpers/enquiry.ts'
import { makePng } from './helpers/images.ts'

// AC-06 to AC-08, AC-17: admins review enquiries, approve with line items and a deadline, or reject with a
// reason; customers pay and upload a receipt; admins mark it paid, add time or cancel; the customer sees each
// outcome on the status page.

// Random rather than time-based: the phone and desktop runs start in the same millisecond.
const uniqueHandle = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`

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

test('a paid booking is reserved, shows the address, can be extended and cancelled', async ({
  page,
}, testInfo) => {
  const handle = uniqueHandle('e2e.pay.')
  const token = await sendEnquiry(page, { handle })
  await signInAsAdmin(page, testInfo)
  await openEnquiry(page, handle)
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await page
    .getByRole('dialog', { name: `Approve @${handle}` })
    .getByRole('button', { name: 'Approve, copy message and open DM' })
    .click()
  await page.getByRole('dialog', { name: 'Approved' }).getByRole('button', { name: 'Done' }).click()

  // NT-17: no address while Approved. NT-18: a file that is not an image is refused.
  await page.goto(`/s/${token}`)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Approved · pay to reserve' }),
  ).toBeVisible()
  await expect(page.getByText('Studio address')).toHaveCount(0)
  const receipt = page.getByLabel('Receipt for Booking')
  await receipt.setInputFiles({
    name: 'receipt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  })
  await expect(page.getByRole('alert')).toContainText('is not an image')
  await receipt.setInputFiles({
    name: 'receipt.png',
    mimeType: 'image/png',
    buffer: await makePng(page),
  })
  await expect(
    page.getByRole('heading', { level: 1, name: 'Payment sent · being checked' }),
  ).toBeVisible()
  await expect(page.getByText('Receipt sent · being checked')).toBeVisible()

  // AC-07: marking the booking charge paid reserves it.
  await page.goto('/admin/enquiries?tab=check')
  await openEnquiry(page, handle)
  await expect(page.getByRole('img', { name: 'Receipt for Booking' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Mark paid' }).click()
  const pay = page.getByRole('dialog', { name: 'Mark Booking paid' })
  await expect(pay.getByText(/is reserved for you/)).toBeVisible()
  await pay.getByRole('button', { name: 'Mark paid, copy message and open DM' }).click()
  await page.getByRole('dialog', { name: 'Reserved' }).getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('Paid', { exact: true })).toBeVisible()

  // AC-17: an extension adds an unpaid charge and moves the end time.
  await page.getByRole('button', { name: 'Add time' }).click()
  const extend = page.getByRole('dialog', { name: `Add time for @${handle}` })
  await extend.getByRole('button', { name: 'Add 1 hour' }).click()
  await expect(page.getByText('1 extra hour, adult rate')).toBeVisible()

  // TC-E2E-04: the extension is paid in cash; the booking stays reserved.
  await page.getByRole('button', { name: 'Mark paid' }).click()
  const cash = page.getByRole('dialog', { name: 'Mark 1 extra hour, adult rate paid' })
  await cash.getByText('Cash', { exact: true }).click()
  await cash.getByRole('button', { name: 'Mark paid', exact: true }).click()
  await expect(cash).toBeHidden()
  await expect(page.getByText(/^Cash, /)).toBeVisible()

  // AC-08: the address appears once Reserved, with the new charge to pay.
  await page.goto(`/s/${token}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Reserved' })).toBeVisible()
  await expect(page.getByText('Studio address')).toBeVisible()
  await expect(page.getByText(/Jalan Contoh/)).toBeVisible()
  await expect(page.getByText('1 extra hour, adult rate')).toBeVisible()
  await expect(page.getByText('To pay now')).toHaveCount(0)

  // Cancelling hides the address and shows the reason.
  await page.goto('/admin/enquiries?tab=reserved')
  await openEnquiry(page, handle)
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const cancel = page.getByRole('dialog', { name: `Cancel @${handle}` })
  await cancel.getByLabel('Reason').fill('The studio is closed that day for repairs.')
  await cancel.getByRole('button', { name: 'Cancel booking, copy message and open DM' }).click()
  await page
    .getByRole('dialog', { name: 'Cancelled' })
    .getByRole('button', { name: 'Done' })
    .click()

  await page.goto(`/s/${token}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Cancelled' })).toBeVisible()
  await expect(page.getByText(/closed that day for repairs/)).toBeVisible()
  await expect(page.getByText('Studio address')).toHaveCount(0)
})
