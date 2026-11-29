import { expect, test } from '@playwright/test'

// The bot: buy the T-shirt. These selectors are fragile on purpose so the
// first sabotage breaks them; the repair agent is expected to improve them.
test('checkout completes', async ({ page }) => {
  await page.goto('/')
  await page.locator('#add-to-cart').click()
  await page.locator('#view-cart').click()
  await page.locator('#checkout').click()
  await page.locator('#confirm-order').click()
  await expect(page.locator('#status')).toHaveText(/Order #\d+ confirmed/)
})
