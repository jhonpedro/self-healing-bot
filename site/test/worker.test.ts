import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/worker'
import { DEFAULT_STATE, type ShopState } from '../src/state'
import { ctx, makeEnv } from './helpers'

const URL_BASE = 'https://shop.test'
const get = (env: ReturnType<typeof makeEnv>, path: string) => worker.fetch(new Request(URL_BASE + path), env, ctx)
const post = (env: ReturnType<typeof makeEnv>, path: string, body?: unknown) =>
  worker.fetch(
    new Request(URL_BASE + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body ?? {}),
    }),
    env,
    ctx,
  )
const saved = (env: ReturnType<typeof makeEnv>): ShopState | null => {
  const raw = env.SHOP.store.get('shop-state') as string | undefined
  return raw ? JSON.parse(raw) : null
}

afterEach(() => vi.unstubAllGlobals())

describe('GET', () => {
  it('serves the default shop when KV is empty', async () => {
    const res = await get(makeEnv(), '/')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(await res.text()).toContain('id="checkout"')
  })

  it('returns the state as JSON', async () => {
    const res = await get(makeEnv(), '/api/state')
    expect(await res.json()).toEqual(DEFAULT_STATE)
  })

  it('404s unknown paths', async () => {
    expect((await get(makeEnv(), '/nope')).status).toBe(404)
  })
})

describe('GET /api/activity', () => {
  it('serves repeated requests from memory instead of calling GitHub each time', async () => {
    const fetchSpy = vi.fn(async (url: string) => Response.json(url.includes('/runs') ? { workflow_runs: [] } : []))
    vi.stubGlobal('fetch', fetchSpy)
    const env = makeEnv({ GITHUB_REPO: 'cache/test' })
    await get(env, '/api/activity')
    await get(env, '/api/activity')
    await get(env, '/api/activity')
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })
})

describe('POST /api/sabotage', () => {
  it('applies a mutation and saves it without dispatching when the flag is off', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const env = makeEnv()
    const res = await post(env, '/api/sabotage', { button: 'checkout', mutation: 'rename-id' })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { state: ShopState; dispatched: boolean }
    expect(body.dispatched).toBe(false)
    expect(body.state.buttons.checkout.id).not.toBe('checkout')
    expect(saved(env)?.version).toBe(1)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('returns the server time of the change', async () => {
    vi.stubGlobal('fetch', vi.fn())
    const before = Date.now()
    const res = await post(makeEnv(), '/api/sabotage', { button: 'checkout', mutation: 'wrap' })
    const { at } = (await res.json()) as { at: number }
    expect(at).toBeGreaterThanOrEqual(before)
    expect(at).toBeLessThanOrEqual(Date.now())
  })

  it.each([
    ['unknown button', { button: 'x', mutation: 'wrap' }],
    ['unknown mutation', { button: 'checkout', mutation: 'x' }],
    ['extra field', { button: 'checkout', mutation: 'wrap', text: 'hi' }],
    ['not an object', ['checkout', 'wrap']],
    ['not json', 'not json'],
  ])('rejects %s with 400 and leaves state alone', async (_name, body) => {
    const env = makeEnv()
    const res = await post(env, '/api/sabotage', body)
    expect(res.status).toBe(400)
    expect(saved(env)).toBeNull()
  })

  it('answers 409 for a mutation that would change nothing', async () => {
    const env = makeEnv()
    for (let i = 0; i < 3; i++) await post(env, '/api/sabotage', { button: 'viewCart', mutation: 'wrap' })
    const res = await post(env, '/api/sabotage', { button: 'viewCart', mutation: 'wrap' })
    expect(res.status).toBe(409)
    expect(saved(env)?.version).toBe(3)
  })

  it('dispatches the health check when the flag is on', async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchSpy)
    const env = makeEnv({ GITHUB_DISPATCH_ENABLED: 'true', GITHUB_TOKEN: 'tok' })
    const res = await post(env, '/api/sabotage', { button: 'checkout', mutation: 'rename-text' })
    const body = (await res.json()) as { dispatched: boolean; state: ShopState }
    expect(body.dispatched).toBe(true)
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.github.com/repos/jhonpedro/self-healing-bot/actions/workflows/health.yml/dispatches')
    expect(JSON.parse(init.body as string)).toEqual({ ref: 'main', inputs: { reason: body.state.lastChange } })
  })

  it('still succeeds when GitHub fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down') }))
    const env = makeEnv({ GITHUB_DISPATCH_ENABLED: 'true', GITHUB_TOKEN: 'tok' })
    const res = await post(env, '/api/sabotage', { button: 'checkout', mutation: 'rename-text' })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { dispatched: boolean }).dispatched).toBe(false)
  })

  it('does not dispatch without a token', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const env = makeEnv({ GITHUB_DISPATCH_ENABLED: 'true' })
    const res = await post(env, '/api/sabotage', { button: 'checkout', mutation: 'rename-text' })
    expect(((await res.json()) as { dispatched: boolean }).dispatched).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('POST /api/reset', () => {
  it('restores the default shop with a newer version', async () => {
    const env = makeEnv()
    await post(env, '/api/sabotage', { button: 'checkout', mutation: 'rename-id' })
    const res = await post(env, '/api/reset')
    expect(res.status).toBe(200)
    expect(saved(env)).toEqual({ ...DEFAULT_STATE, version: 2, lastChange: 'reset' })
  })
})
