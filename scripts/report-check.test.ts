import { describe, expect, it } from 'vitest'
import { summarize } from './report-check.mjs'

const SPEC = [
  "import { expect, test } from '@playwright/test'",
  '',
  "test('checkout completes', async ({ page }) => {",
  "  await page.goto('/')",
  "  await page.getByRole('button', { name: /a/i }).click()",
  "  await page.getByRole('button', { name: /b/i }).click()",
  "  await page.getByRole('button', { name: /c/i }).click()",
  "  await page.getByRole('button', { name: /d/i }).click()",
  "  await expect(page.locator('#status')).toHaveText(/Order #\\d+ confirmed/)",
  '})',
].join('\n')

const report = (result: unknown) => ({ suites: [{ specs: [{ tests: [{ results: [result] }] }] }] })
const shot = (name: string) => ({ name: 'screenshot', contentType: 'image/png', path: `/x/${name}` })
const failed = (message: string, line: number) => ({
  status: 'failed',
  error: { message, location: { file: '/x/bot/checkout.spec.ts', line, column: 10 } },
  attachments: [shot('test-failed-1.png')],
})

describe('summarize', () => {
  it('reports a pass with its screenshot', () => {
    expect(summarize(report({ status: 'passed', attachments: [shot('test-finished-1.png')] }), SPEC)).toEqual({
      ok: true,
      error: null,
      detail: null,
      screenshot: '/x/test-finished-1.png',
    })
  })

  it('names the step whose button was not found and keeps the locator as detail', () => {
    const message = "TimeoutError: locator.click: Timeout 5000ms exceeded.\nCall log:\n\u001b[2m  - waiting for getByRole('button', { name: /b/i })\u001b[22m\n"
    const s = summarize(report(failed(message, 6)), SPEC)
    expect(s.ok).toBe(false)
    expect(s.error).toBe('Step 2 of 4: button not found.')
    expect(s.detail).toBe("Waited for getByRole('button', { name: /b/i })")
    expect(s.screenshot).toBe('/x/test-failed-1.png')
  })

  it('explains a failed final check', () => {
    const message = 'Error: expect(locator).toHaveText(expected) failed\n\nExpected pattern: /Order #\\d+ confirmed/\nReceived string:  "Not yet"'
    const s = summarize(report(failed(message, 9)), SPEC)
    expect(s.error).toBe('Final check: the purchase was not completed.')
    expect(s.detail).toContain('Received string:  "Not yet"')
  })

  it('falls back to the first line of the error', () => {
    const s = summarize(report(failed('Error: page.goto: net::ERR_NAME_NOT_RESOLVED\nmore', 4)), SPEC)
    expect(s.error).toBe('The bot failed: Error: page.goto: net::ERR_NAME_NOT_RESOLVED')
  })

  it('handles a report without results', () => {
    expect(summarize({ suites: [] }, SPEC)).toEqual({ ok: false, error: 'The bot did not run.', detail: null, screenshot: null })
  })
})
