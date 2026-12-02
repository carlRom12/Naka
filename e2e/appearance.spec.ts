import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('switches appearance immediately, remembers it, and follows the device in System mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/settings')
  const appearance = page.getByRole('combobox', { name: 'Appearance', exact: true })
  const root = page.locator('html')
  await expect(appearance).toHaveValue('system')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(22, 28, 24)')
  await appearance.selectOption('light')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 246, 240)')
  await appearance.selectOption('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await expect(appearance).toHaveValue('dark')
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await appearance.selectOption('system')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(248, 246, 240)')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(22, 28, 24)')
})

test('checks contrast in dark mode on the primary screens with sample data', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Load sample data' }).click()
  await expect(page.getByText('Sample data loaded.', { exact: true })).toBeVisible()

  for (const [path, heading] of [['/', 'Ngayon'], ['/timeline', 'Timeline'], ['/add', 'Magdagdag ng Tracker'],
    ['/history', 'Kasaysayan'], ['/settings', 'Mga Setting']]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await page.locator('.household-status, .hero-copy h2, .household-tip').evaluateAll(elements =>
      Promise.allSettled(elements.flatMap(element => element.getAnimations().map(animation => animation.finished))))
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
    expect(violations.flatMap(violation => violation.nodes.map(node => node.target)), path).toEqual([])
  }
})
