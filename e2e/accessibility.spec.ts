import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { manilaToday } from '../src/lib/date/calendar'

async function audit(page: Page) {
  await page.locator('.household-status, .hero-copy h2, .household-tip, .history-list > li, .share-status, .share-message-panel').evaluateAll(elements =>
    Promise.allSettled(elements.flatMap(element => element.getAnimations().map(animation => animation.finished))))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([])
}

test('checks primary screens and expanded controls for accessibility violations', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ngayon' })).toBeVisible()
  await audit(page)

  await page.goto('/add')
  await page.getByRole('radio', { name: /From last done/ }).check()
  await page.getByText('Account details (optional)', { exact: true }).click()
  await audit(page)
  await page.getByLabel('Name', { exact: true }).fill('Audit tracker')
  await page.getByLabel('Last done', { exact: true }).fill(manilaToday())
  await page.getByLabel('Expected interval (days)').fill('7')
  await page.getByLabel('Reference code').fill('TEST-0912')
  await page.getByRole('button', { name: 'I-save ang Tracker' }).click()
  await page.getByRole('link', { name: 'View tracker', exact: true }).click()
  await page.getByRole('button', { name: 'Naka na!' }).click()
  await page.getByText('Add or edit completion details').click()
  await page.getByText('Share status', { exact: true }).click()
  await audit(page)

  const nav = page.getByRole('navigation')
  await nav.getByRole('link', { name: 'History', exact: true }).click()
  await page.getByText('Share status', { exact: true }).click()
  await audit(page)
  for (const name of ['Timeline', 'Settings']) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name: name === 'Settings' ? 'Mga Setting' : name, exact: true })).toBeVisible()
    await audit(page)
  }
})

test('gives keyboard users a first-focus skip link and keeps focus clear of fixed navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Ngayon' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await page.keyboard.press('Tab')
  const firstLink = page.viewportSize()!.width >= 720 ? 'Add tracker' : 'Auto-tabi'
  await expect(page.getByRole('main').getByRole('link', { name: firstLink }).filter({ visible: true }).first()).toBeFocused()

  await page.getByRole('navigation').getByRole('link', { name: 'Magdagdag', exact: true }).click()
  await expect(page.getByRole('main')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Kuryente (Meralco)' })).toBeFocused()
  await page.getByRole('button', { name: 'I-save ang Tracker' }).focus()
  const boxes = await page.evaluate(() => {
    const active = document.activeElement!.getBoundingClientRect()
    const nav = document.querySelector('nav')
    return { bottom: active.bottom, boundary: nav && getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight }
  })
  expect(boxes.bottom).toBeLessThanOrEqual(boxes.boundary)
})

test('reflows populated screens at narrow mobile, tablet, and desktop widths', async ({ page }) => {
  await page.goto('/add')
  const name = 'X'.repeat(80)
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Next due date').fill(manilaToday())
  await page.getByLabel('Estimated amount (₱)').fill('999999999')
  await page.getByText('Account details (optional)', { exact: true }).click()
  await page.getByLabel('Reference code').fill('0'.repeat(80))
  await page.getByRole('button', { name: 'I-save ang Tracker' }).click()
  await page.getByRole('link', { name: 'View tracker', exact: true }).click()
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Naka na!' }).click()
  await expect(page.getByRole('region', { name: 'Latest completion' })).toBeVisible()
  const details = new URL(page.url()).pathname
  const widths = [320, 480, 720, 768, 1060, 1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 740 })
    for (const route of ['/', '/add', '/timeline', '/history', '/settings', details]) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      if (route === details) await page.getByRole('button', { name: 'Show reference' }).click()
      if (route === '/history') await page.getByText('Share status', { exact: true }).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px ${route}`).toBeLessThanOrEqual(width)
    }
  }
})
