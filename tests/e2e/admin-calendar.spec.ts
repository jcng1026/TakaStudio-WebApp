import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { signInAsAdmin } from './helpers/admin.ts'
import { isoDate } from './helpers/enquiry.ts'

// Spec 1.5.4 "Admin calendar" and "Availability image" (AC-20, TC-E2E-07): admins block time, which the
// public calendar shows as taken until the block is removed; and download a month image for Instagram.
// Retro Bar blocks are made only here, on a random day.

test('blocked time shows as taken on the public calendar until it is removed', async ({
  page,
}, testInfo) => {
  const date = isoDate(30 + Math.floor(Math.random() * 300))
  await signInAsAdmin(page, testInfo)
  await page.goto(`/admin/calendar?day=${date}`)

  await page.getByRole('button', { name: 'Block time' }).click()
  const sheet = page.getByRole('dialog', { name: 'Block time' })
  await sheet.getByRole('checkbox', { name: 'Retro Bar' }).check()
  await sheet.getByLabel('Date').fill(date)
  await sheet.getByLabel('From').selectOption('13:00')
  await sheet.getByLabel('To').selectOption('15:00')
  await sheet.getByLabel('Note (only admins see it)').fill('Light repair')
  await sheet.getByRole('button', { name: 'Block this time' }).click()
  await expect(sheet).toBeHidden()
  const block = page
    .getByRole('button', { name: /Blocked.*13:00–15:00/ })
    .filter({ visible: true })
    .first()
  await expect(block).toBeVisible()

  await page.goto(`/calendar?theme=retro-bar&date=${date}`)
  const times = page.getByRole('group', { name: 'Times' })
  await expect(times.getByRole('button', { name: '13:00', exact: true })).toBeDisabled()
  await expect(times.getByRole('button', { name: '14:30', exact: true })).toBeDisabled()
  await expect(times.getByRole('button', { name: '15:00', exact: true })).toBeEnabled()

  await page.goto(`/admin/calendar?day=${date}`)
  await block.click()
  const detail = page.getByRole('dialog', { name: 'Time block' })
  await expect(detail.getByText('Light repair')).toBeVisible()
  await detail.getByRole('button', { name: 'Remove the block' }).click()
  await expect(detail).toBeHidden()
  await expect(page.getByRole('button', { name: /Blocked.*13:00–15:00/ })).toHaveCount(0)

  await page.goto(`/calendar?theme=retro-bar&date=${date}`)
  await expect(times.getByRole('button', { name: '13:00', exact: true })).toBeEnabled()
})

test('TC-E2E-07: the availability image downloads as a 1080 x 1350 PNG', async ({
  page,
}, testInfo) => {
  await signInAsAdmin(page, testInfo)
  await page.goto('/admin/image?theme=cyberpunk')
  await expect(page.getByRole('img', { name: /^Cyberpunk availability, / })).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PNG' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^cyberpunk-[a-z]+-\d{4}\.png$/)
  const path = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(path)

  // PNG signature, then the IHDR chunk with width and height as big-endian 32-bit numbers.
  const png = await readFile(path)
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.readUInt32BE(20)).toBe(1350)
  await expect(page.getByRole('status')).toContainText('(1080 × 1350)')
})
