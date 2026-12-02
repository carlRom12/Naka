import { expect, test } from '@playwright/test'

test('groups scheduled trackers and keeps the budget weekly when a day is selected', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-12-01T01:00:00Z'))
  for (const [name, date, amount, category] of [
    ['Water bill', '2026-12-01', '780', 'Bills'],
    ['Household supplies', '2026-12-03', '980', 'Household'],
    ['Home internet', '2026-12-06', '1699', 'Bills'],
    ['Rice refill', '2026-12-11', '640', 'Household'],
  ]) {
    await page.goto('/add')
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByLabel('Next due date').fill(date)
    await page.getByLabel('Estimated amount (₱)').fill(amount)
    await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption(category)
    await page.getByRole('button', { name: 'I-save ang Tracker' }).click()
    await page.getByRole('link', { name: 'View tracker', exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await page.goto('/timeline')
  const week = page.getByRole('region', { name: 'Week navigator' })
  const budget = page.getByRole('region', { name: 'Linggong Budget Outlook' })
  await expect(budget).toContainText('₱3,459')
  await expect(budget).toContainText('₱2,479 Bills (2)')
  await expect(budget).toContainText('₱980 Iba pang toka (1)')
  await expect(page.getByRole('link', { name: /Rice refill/ })).toBeVisible()
  const thursday = week.getByRole('button', { name: /Thursday, December 3/ })
  await thursday.click()
  await expect(thursday).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: /Water bill/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Household supplies/ })).toBeVisible()
  await expect(budget).toContainText('₱3,459')
  await week.getByRole('button', { name: 'Next week' }).click()
  await expect(budget).toContainText('₱640')
  await week.getByRole('button', { name: 'Previous week' }).click()
  await expect(page.getByRole('link', { name: /Water bill/ })).toBeVisible()
})
