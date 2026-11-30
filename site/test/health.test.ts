import { describe, expect, it } from 'vitest'
import { botHealth, sinceOpened, type Check } from '../src/health'

const T0 = Date.parse('2026-11-30T10:00:00Z')
const at = (offsetSeconds: number) => new Date(T0 + offsetSeconds * 1000).toISOString()
const run = (title: string, status: string, offsetSeconds: number) => ({ kind: 'run', title, status, url: `https://x/run/${offsetSeconds}`, at: at(offsetSeconds) })
const pr = (offsetSeconds: number) => ({ kind: 'pr', title: 'fix', status: 'open', url: 'https://x/pr', at: at(offsetSeconds) })
const check = (kind: 'check' | 'repair', ok: boolean, offsetSeconds: number): Check => ({
  id: `${kind}-${offsetSeconds}`,
  kind,
  reason: 'checkout: wrap → 1 wrapper(s)',
  at: at(offsetSeconds),
  ok,
  error: ok ? null : 'Step 2 of 4: button not found.',
  detail: null,
  runUrl: `https://x/run/${offsetSeconds}`,
  shot: `/api/checks/${kind}-${offsetSeconds}.png`,
})

describe('botHealth', () => {
  it('is unknown before any run or check', () => {
    expect(botHealth([], [], null, null).level).toBe('unknown')
  })

  it('follows the latest check', () => {
    expect(botHealth([], [check('check', true, 10), check('check', false, 0)], null, null).level).toBe('ok')
    const broken = botHealth([], [check('check', false, 10), check('check', true, 0)], null, null)
    expect(broken.level).toBe('bad')
    expect(broken.detail).toContain('Step 2 of 4: button not found.')
    expect(broken.url).toBe('https://x/run/10')
  })

  it('credits the agent when the latest passing check came from a repair', () => {
    expect(botHealth([], [check('repair', true, 10)], null, null).detail).toMatch(/agent fixed/i)
  })

  it('says the agent gave up when the check after a repair failed', () => {
    expect(botHealth([], [check('repair', false, 10)], null, null).detail).toMatch(/could not fix/i)
  })

  it('shows a running health check or repair as busy', () => {
    const checks = [check('check', true, 0)]
    expect(botHealth([run('check: wrap', 'in_progress', 10)], checks, null, null).label).toMatch(/health check/i)
    expect(botHealth([run('repair: wrap', 'queued', 10)], checks, null, null).label).toMatch(/repairing/i)
  })

  it('ignores PRs and issues when looking for runs', () => {
    expect(botHealth([pr(20)], [check('check', true, 10)], null, null).level).toBe('ok')
  })

  it('falls back to the latest run when no check was reported', () => {
    expect(botHealth([run('repair: x', 'success', 10)], [], null, null).level).toBe('ok')
    expect(botHealth([run('repair: x', 'failure', 10)], [], null, null).level).toBe('bad')
  })

  it('waits for a run after a sabotage until one shows up', () => {
    const changedAt = T0 + 60_000
    const checks = [check('check', true, 0)]
    expect(botHealth([run('check: x', 'success', 0)], checks, changedAt, true).label).toMatch(/starting/i)
    expect(botHealth([run('check: x', 'in_progress', 62)], checks, changedAt, true).level).toBe('busy')
  })

  it('says the scheduled check will catch it when dispatch is off', () => {
    const h = botHealth([], [check('check', true, 0)], T0 + 60_000, false)
    expect(h.level).toBe('unknown')
    expect(h.label).toMatch(/30 minutes/)
  })
})

describe('sinceOpened', () => {
  it('keeps only what happened after the page was opened', () => {
    const items = [run('check: a', 'success', 30), pr(5), run('check: b', 'failure', -10)]
    expect(sinceOpened(items, T0)).toEqual([run('check: a', 'success', 30), pr(5)])
  })
})
