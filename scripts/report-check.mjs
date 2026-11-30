import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ANSI = /\u001b\[[0-9;]*m/g

export function summarize(report, specSource) {
  const result = report?.suites?.[0]?.specs?.[0]?.tests?.[0]?.results?.[0]
  if (!result) return { ok: false, error: 'The bot did not run.', detail: null, screenshot: null }
  const screenshot = result.attachments?.find((a) => a.name === 'screenshot')?.path ?? null
  if (result.status === 'passed') return { ok: true, error: null, detail: null, screenshot }

  const message = (result.error?.message ?? '').replace(ANSI, '').trim()
  const firstLine = message.split('\n')[0]
  const lines = specSource.split('\n')
  const failedLine = lines[(result.error?.location?.line ?? 0) - 1] ?? ''
  const clickLines = lines.map((l, i) => (l.includes('.click(') ? i + 1 : 0)).filter(Boolean)
  const step = clickLines.indexOf(result.error?.location?.line) + 1
  const waitingFor = message.match(/waiting for (.+)/)?.[1]?.trim()

  if (step > 0 && waitingFor) {
    return { ok: false, error: `Step ${step} of ${clickLines.length}: button not found.`, detail: `Waited for ${waitingFor}`, screenshot }
  }
  if (failedLine.includes('toHaveText')) {
    return { ok: false, error: 'Final check: the purchase was not completed.', detail: message.slice(0, 500), screenshot }
  }
  return { ok: false, error: `The bot failed: ${firstLine}`.slice(0, 300), detail: message.slice(0, 500), screenshot }
}

async function main() {
  const [kind, id] = process.argv.slice(2)
  const { SHOP_URL, REPORT_TOKEN, REASON, RUN_URL } = process.env
  const root = path.join(import.meta.dirname, '..')
  const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '')
  const reportText = read(path.join(root, 'tmp', 'report.json'))
  const summary = summarize(reportText ? JSON.parse(reportText) : {}, read(path.join(root, 'bot', 'checkout.spec.ts')))
  console.log(`${summary.ok ? 'PASS' : 'FAIL'}: ${summary.error ?? 'all four steps went through'}`)
  if (summary.detail) console.log(summary.detail)
  if (!SHOP_URL || !REPORT_TOKEN) {
    console.log('SHOP_URL or REPORT_TOKEN is not set: not reporting to the shop.')
    return
  }
  const body = {
    id,
    kind,
    reason: (REASON ?? 'manual').slice(0, 200),
    ok: summary.ok,
    error: summary.error,
    detail: summary.detail,
    runUrl: RUN_URL,
    screenshot: summary.screenshot && fs.existsSync(summary.screenshot) ? fs.readFileSync(summary.screenshot).toString('base64') : null,
  }
  try {
    const res = await fetch(new URL('/api/checks', SHOP_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${REPORT_TOKEN}` },
      body: JSON.stringify(body),
    })
    console.log(`Reported to the shop: HTTP ${res.status}`)
  } catch (e) {
    console.log(`Could not report to the shop: ${e.message}`)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
