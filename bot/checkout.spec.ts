import { expect, test } from '@playwright/test'

test('checkout completes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /add to (cart|bag|basket)/i }).click()
  await page.getByRole('button', { name: /view (cart|bag|basket)|(go to|open) cart/i }).click()
  await page.getByRole('button', { name: /check ?out|proceed to checkout/i }).click()
  await page.getByRole('button', { name: /confirm( order)?|place order|buy now/i }).click()
  await expect(page.locator('#status')).toHaveText(/Order #\d+ confirmed/)
})
