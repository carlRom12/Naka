import { expect, test } from '@playwright/test'

test('shows the branded splash on launch and opens Today after the fade', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  const splash = page.getByRole('main', { name: 'NAKA' })
  await expect(splash).toBeVisible()
  await expect(splash.locator('img')).toHaveJSProperty('complete', true)
  await expect(splash.locator('img')).toHaveJSProperty('naturalWidth', 192)
  await expect(splash.getByRole('status')).toHaveText('Opening your household…')
  await page.clock.runFor(1700)
  await expect(page.getByRole('heading', { name: 'Ngayon' })).toBeVisible()
  await expect(splash).toHaveCount(0)
  await page.getByRole('link', { name: 'Timeline', exact: true }).first().click()
  await page.getByRole('link', { name: 'Ngayon', exact: true }).click()
  await expect(splash).toHaveCount(0)
})

test('keeps direct links and opens Today without a timed animation in reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/timeline')
  await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible()
  await expect(page.getByRole('main', { name: 'NAKA' })).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ngayon' })).toBeVisible()
})
