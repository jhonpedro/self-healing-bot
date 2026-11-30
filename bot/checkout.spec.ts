import { expect, test } from '@playwright/test'

test('checkout completes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /add(ed)?( to)? (cart|bag|basket)|buy|grab( it)?/i }).click()
  await page.getByRole('button', { name: /(view|show|open|go to)( my| the)? (cart|bag|basket)/i }).click()
  await page.getByRole('button', { name: /check ?out|pay/i }).click()
  await page.getByRole('button', { name: /confirm|place( the)? order/i }).click()
  await expect(page.locator('#status')).toHaveText(/Order #\d+ confirmed/)
})
