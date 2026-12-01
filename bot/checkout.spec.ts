import { expect, test } from '@playwright/test'

test('checkout completes', async ({ page }) => {
  await page.goto('/')
  await page.locator('#add-to-cart').click()
  await page.locator('#view-cart').click()
  await page.locator('#checkout').click()
  await page.locator('#confirm-order').click()
  await expect(page.locator('#status')).toHaveText(/Order #\d+ confirmed/)
})
