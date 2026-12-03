import { expect, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'

// AC-16 (manage themes from the phone) and AC-14 (only the Owner deletes forever).
// A real PNG drawn by the browser; the editor converts it to WebP before upload.
async function makePng(page: import('@playwright/test').Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 48
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#c0392b'
    ctx.fillRect(0, 0, 64, 48)
    return canvas.toDataURL('image/png')
  })
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

test('admins create, price, photograph, hide, bin and restore a theme', async ({
  page,
}, testInfo) => {
  const account = await signInAsAdmin(page, testInfo)
  await page.getByRole('link', { name: 'Themes' }).first().click()
  const title = `Test set ${testInfo.project.name} ${Date.now() % 100000}`

  await page.getByRole('link', { name: 'New theme' }).click()
  await page.getByLabel('Title').fill(title)
  // Parallel runs would otherwise both take the next free set number.
  await page.getByLabel('Set number').fill(testInfo.project.name === 'phone' ? '97' : '98')
  await page.getByLabel('Description').fill('A set made by the end-to-end test.')
  await page.getByLabel('Props (one per line)').fill('Lamp\nChair')
  await page.getByLabel('Basic adult price').fill('199')
  await page.getByLabel('Basic student price').fill('149')
  await page.getByRole('button', { name: 'Create theme' }).click()
  await expect(
    page.getByRole('heading', { name: 'Danger zone' }).or(page.getByText('Danger zone')),
  ).toBeVisible()

  // Photo upload: converted to WebP in the browser, shown as the cover.
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: await makePng(page) })
  const photos = page.getByRole('list', { name: 'Theme photos' })
  await expect(photos.getByText('Cover')).toBeVisible()

  // A second photo, moved to the front, then removed: reorder and remove run in one transaction each.
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: await makePng(page) })
  await expect(page.getByRole('button', { name: 'Remove photo 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Move photo 2 earlier' }).click()
  await expect(page.getByRole('button', { name: 'Move photo 1 earlier' })).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove photo 2' }).click()
  await expect(page.getByRole('button', { name: 'Remove photo 2' })).toHaveCount(0)
  await expect(photos.getByText('Cover')).toBeVisible()

  // The public page shows the theme with its own price.
  const slug = new URL(
    (await page.getByRole('link', { name: 'View on the site' }).getAttribute('href')) ?? '',
    'http://x',
  ).pathname
  const site = await page.context().newPage()
  await site.goto(slug)
  await expect(site.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(site.getByRole('row', { name: /^Basic/ })).toContainText('RM199')

  // Disable: hidden from the public.
  await page.getByRole('button', { name: 'Disable' }).click()
  await expect(page.getByRole('button', { name: 'Enable' })).toBeVisible()
  await site.reload()
  await expect(site.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('button', { name: 'Enable' }).click()

  // Bin and restore.
  await page.getByRole('button', { name: 'Move to bin' }).click()
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByRole('button', { name: 'Move to bin' })).toBeVisible()

  // Delete forever: Owner only.
  const deleteButton = page.getByRole('button', { name: 'Delete forever' })
  if (account.role === 'owner') {
    page.once('dialog', (dialog) => dialog.accept())
    await deleteButton.click()
    await expect(page).toHaveURL(/\/admin\/themes$/)
    await expect(page.getByRole('list', { name: 'All themes' })).not.toContainText(title)
  } else {
    await expect(deleteButton).toBeDisabled()
    await expect(page.getByText('Only the Owner can do this.')).toBeVisible()
  }
})
