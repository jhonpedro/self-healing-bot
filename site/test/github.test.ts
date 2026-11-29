import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchActivity } from '../src/github'
import { makeEnv } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const runs = {
  workflow_runs: [
    { display_title: 'checkout: rename-id → go', status: 'completed', conclusion: 'success', html_url: 'https://github.com/r/1', created_at: '2026-11-29T10:00:00Z' },
  ],
}
const issues = [
  { title: 'fix(bot): selector', state: 'open', html_url: 'https://github.com/p/2', created_at: '2026-11-29T11:00:00Z', pull_request: {} },
  { title: "Bot can't be fixed", state: 'open', html_url: 'https://github.com/i/3', created_at: '2026-11-29T09:00:00Z' },
]

describe('fetchActivity', () => {
  it('merges runs, PRs and issues, newest first', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('/runs') ? runs : issues)))
    const items = await fetchActivity(makeEnv())
    expect(items.map((i) => i.kind)).toEqual(['pr', 'run', 'issue'])
    expect(items[1]).toEqual({ kind: 'run', title: 'checkout: rename-id → go', status: 'success', url: 'https://github.com/r/1', at: '2026-11-29T10:00:00Z' })
  })

  it('returns an empty list when GitHub fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('rate limited', { status: 403 })))
    expect(await fetchActivity(makeEnv())).toEqual([])
  })
})
