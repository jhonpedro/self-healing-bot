import { describe, expect, it } from 'vitest'
import worker from '../src/worker'
import type { Check } from '../src/health'
import { ctx, makeEnv } from './helpers'

const URL_BASE = 'https://shop.test'
const RUN = 'https://github.com/jhonpedro/self-healing-bot/actions/runs/'
const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3])
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

const report = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'check',
  reason: 'checkout: wrap → 1 wrapper(s)',
  ok: false,
  error: 'Step 2 of 4: button not found.',
  detail: "Waited for getByRole('button')",
  runUrl: RUN + '123',
  screenshot: b64(PNG),
  ...extra,
})

const send = (env: ReturnType<typeof makeEnv>, body: unknown, token = 'secret') =>
  worker.fetch(
    new Request(URL_BASE + '/api/checks', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
    env,
    ctx,
  )
const list = async (env: ReturnType<typeof makeEnv>) =>
  (await (await worker.fetch(new Request(URL_BASE + '/api/checks'), env, ctx)).json()) as Check[]

describe('/api/checks', () => {
  it('refuses reports without the right token', async () => {
    expect((await send(makeEnv({ REPORT_TOKEN: 'secret' }), report('health-1'), 'wrong')).status).toBe(401)
    expect((await send(makeEnv(), report('health-1'))).status).toBe(401)
  })

  it('stores a report and lists it with a screenshot link', async () => {
    const env = makeEnv({ REPORT_TOKEN: 'secret' })
    expect((await send(env, report('health-1'))).status).toBe(201)
    const [c] = await list(env)
    expect(c).toMatchObject({ id: 'health-1', kind: 'check', ok: false, error: 'Step 2 of 4: button not found.', shot: '/api/checks/health-1.png' })
    expect(typeof c.at).toBe('string')
  })

  it('serves the screenshot as a PNG', async () => {
    const env = makeEnv({ REPORT_TOKEN: 'secret' })
    await send(env, report('health-1'))
    const res = await worker.fetch(new Request(URL_BASE + '/api/checks/health-1.png'), env, ctx)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG)
    expect((await worker.fetch(new Request(URL_BASE + '/api/checks/nope.png'), env, ctx)).status).toBe(404)
  })

  it('lists newest first and keeps the last 10, dropping old screenshots', async () => {
    const env = makeEnv({ REPORT_TOKEN: 'secret' })
    for (let i = 1; i <= 12; i++) await send(env, report(`health-${i}`))
    const checks = await list(env)
    expect(checks.map((c) => c.id)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((i) => `health-${i}`))
    expect(env.SHOP.store.has('shot:health-1')).toBe(false)
    expect(env.SHOP.store.has('shot:health-3')).toBe(true)
  })

  it('accepts a report without a screenshot', async () => {
    const env = makeEnv({ REPORT_TOKEN: 'secret' })
    await send(env, report('health-1', { screenshot: null }))
    expect((await list(env))[0].shot).toBeNull()
  })

  it.each([
    ['a bad id', { id: '../x' }],
    ['a bad kind', { kind: 'other' }],
    ['a run outside this repo', { runUrl: 'https://evil.test/run' }],
    ['a non-boolean ok', { ok: 'yes' }],
    ['a huge error', { error: 'x'.repeat(1000) }],
  ])('rejects %s', async (_name, extra) => {
    const env = makeEnv({ REPORT_TOKEN: 'secret' })
    expect((await send(env, report('health-1', extra))).status).toBe(400)
  })
})
