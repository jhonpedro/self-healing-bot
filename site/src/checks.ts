import type { Env } from './github'
import type { Check } from './health'

const LIST_KEY = 'checks'
const KEEP = 10
const MAX_SCREENSHOT_BASE64 = 4_000_000

const shotKey = (id: string) => `shot:${id}`
const isText = (v: unknown, max: number) => typeof v === 'string' && v.length <= max
const isOptionalText = (v: unknown, max: number) => v === null || isText(v, max)

async function load(env: Env): Promise<Check[]> {
  const raw = await env.SHOP.get(LIST_KEY)
  return raw ? (JSON.parse(raw) as Check[]) : []
}

export async function listChecks(env: Env): Promise<Response> {
  return Response.json(await load(env), { headers: { 'Cache-Control': 'no-store' } })
}

export async function screenshot(env: Env, id: string): Promise<Response> {
  const png = await env.SHOP.get(shotKey(id), 'arrayBuffer')
  if (!png) return Response.json({ error: 'Not found' }, { status: 404 })
  return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } })
}

export async function receiveCheck(req: Request, env: Env): Promise<Response> {
  if (!env.REPORT_TOKEN || req.headers.get('authorization') !== `Bearer ${env.REPORT_TOKEN}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return Response.json({ error: 'Expected JSON' }, { status: 400 })
  }
  const { id, kind, reason, ok, error, detail, runUrl, screenshot: shot } = body ?? {}
  const runPrefix = `https://github.com/${env.GITHUB_REPO}/actions/runs/`
  const valid =
    typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id) &&
    (kind === 'check' || kind === 'repair') &&
    isText(reason, 200) &&
    typeof ok === 'boolean' &&
    isOptionalText(error, 300) &&
    isOptionalText(detail, 500) &&
    isText(runUrl, 200) && (runUrl as string).startsWith(runPrefix) &&
    isOptionalText(shot, MAX_SCREENSHOT_BASE64)
  if (!valid) return Response.json({ error: 'Invalid check report' }, { status: 400 })

  const check: Check = {
    id: id as string,
    kind: kind as Check['kind'],
    reason: reason as string,
    at: new Date().toISOString(),
    ok: ok as boolean,
    error: error as string | null,
    detail: detail as string | null,
    runUrl: runUrl as string,
    shot: shot ? `/api/checks/${id}.png` : null,
  }
  if (shot) await env.SHOP.put(shotKey(check.id), Uint8Array.from(atob(shot as string), (c) => c.charCodeAt(0)))
  const all = [check, ...(await load(env)).filter((c) => c.id !== check.id)]
  await env.SHOP.put(LIST_KEY, JSON.stringify(all.slice(0, KEEP)))
  for (const old of all.slice(KEEP)) await env.SHOP.delete(shotKey(old.id))
  return Response.json(check, { status: 201 })
}
