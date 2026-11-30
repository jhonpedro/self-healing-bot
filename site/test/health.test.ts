import { describe, expect, it } from 'vitest'
import { botHealth, sinceOpened } from '../src/health'

const T0 = Date.parse('2026-11-30T10:00:00Z')
const at = (offsetSeconds: number) => new Date(T0 + offsetSeconds * 1000).toISOString()
const run = (status: string, offsetSeconds: number) => ({ kind: 'run', title: 'repair', status, url: `https://x/${offsetSeconds}`, at: at(offsetSeconds) })
const pr = (offsetSeconds: number) => ({ kind: 'pr', title: 'fix', status: 'open', url: 'https://x/pr', at: at(offsetSeconds) })

describe('botHealth', () => {
  it('is unknown before any run', () => {
    expect(botHealth([], null, null).level).toBe('unknown')
  })

  it('follows the latest run', () => {
    expect(botHealth([run('success', 10), run('failure', 0)], null, null).level).toBe('ok')
    expect(botHealth([run('failure', 10), run('success', 0)], null, null).level).toBe('bad')
    expect(botHealth([run('in_progress', 10)], null, null).level).toBe('busy')
    expect(botHealth([run('queued', 10)], null, null).level).toBe('busy')
  })

  it('ignores PRs and issues when picking the latest run', () => {
    expect(botHealth([pr(20), run('success', 10)], null, null).level).toBe('ok')
  })

  it('links to the latest run', () => {
    expect(botHealth([run('success', 10)], null, null).url).toBe('https://x/10')
  })

  it('waits for a run after a sabotage until one shows up', () => {
    const sabotagedAt = T0 + 60_000
    expect(botHealth([run('success', 0)], sabotagedAt, true).level).toBe('busy')
    expect(botHealth([run('in_progress', 62), run('success', 0)], sabotagedAt, true).level).toBe('busy')
    expect(botHealth([run('success', 90), run('success', 0)], sabotagedAt, true).level).toBe('ok')
  })

  it('says the scheduled check will catch it when dispatch is off', () => {
    const h = botHealth([run('success', 0)], T0 + 60_000, false)
    expect(h.level).toBe('unknown')
    expect(h.label).toMatch(/30 minutes/)
  })
})

describe('sinceOpened', () => {
  it('keeps only what happened after the page was opened', () => {
    const items = [run('success', 30), pr(5), run('failure', -10)]
    expect(sinceOpened(items, T0)).toEqual([run('success', 30), pr(5)])
  })
})
