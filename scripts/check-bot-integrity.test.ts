import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REQUIRED_ASSERTION, findViolations } from './check-bot-integrity.mjs'

const spec = (body: string) => [{ path: 'bot/checkout.spec.ts', source: `test('checkout completes', async ({ page }) => {\n${body}\n  ${REQUIRED_ASSERTION}\n})` }]

describe('findViolations', () => {
  it('accepts the current bot', () => {
    const source = readFileSync('bot/checkout.spec.ts', 'utf8')
    expect(findViolations([{ path: 'bot/checkout.spec.ts', source }])).toEqual([])
  })

  it('accepts role-based clicks', () => {
    expect(findViolations(spec(`await page.goto('/')\nawait page.getByRole('button', { name: /pay/i }).click()`))).toEqual([])
  })

  it.each([
    ['page.evaluate', `await page.evaluate(() => { progress = 3 })`],
    ['$eval', `await page.$eval('#status', (el) => (el.textContent = 'Order #1 confirmed'))`],
    ['addInitScript', `await page.addInitScript('progress = 3')`],
    ['route', `await page.route('**/*', (r) => r.fulfill({ body: 'x' }))`],
    ['setContent', `await page.setContent('<p id="status">Order #1 confirmed</p>')`],
    ['goto elsewhere', `await page.goto('data:text/html,<p id=status>Order #1 confirmed</p>')`],
    ['dispatchEvent', `await page.locator('x').dispatchEvent('click')`],
    ['test.skip', `test.skip()`],
    ['expect.soft', `await expect.soft(page).toHaveTitle('x')`],
    ['data-n selector', `await page.locator('[data-n]').nth(2).click()`],
    ['toolbar selector', `await page.locator('#toolbar :is(button,a,div)').nth(2).click()`],
  ])('rejects %s', (_name, line) => {
    expect(findViolations(spec(line)).length).toBeGreaterThan(0)
  })

  it('requires the original final assertion', () => {
    const source = `test('checkout completes', async ({ page }) => {\n  await expect(page.locator('#status')).toHaveText(/confirmed/)\n})`
    expect(findViolations([{ path: 'bot/checkout.spec.ts', source }])).toContain(
      'bot/checkout.spec.ts: the final assertion must stay exactly as it was',
    )
  })

  it('checks every file under bot/, not only the spec', () => {
    const files = [...spec(''), { path: 'bot/playwright.config.ts', source: `export default { use: {} }; page.evaluate('x')` }]
    expect(findViolations(files).some((v) => v.startsWith('bot/playwright.config.ts'))).toBe(true)
  })
})
