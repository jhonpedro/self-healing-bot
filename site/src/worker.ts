import { fetchActivity, triggerCheck, type ActivityItem, type Env } from './github'
import { listChecks, receiveCheck, screenshot } from './checks'
import { renderPage } from './render'
import { DEFAULT_STATE, NoOpMutationError, applyMutation, isButtonKey, isMutation, type ShopState } from './state'

export type { Env }

const STATE_KEY = 'shop-state'
const ACTIVITY_TTL_SECONDS = 10

async function load(env: Env): Promise<ShopState> {
  const raw = await env.SHOP.get(STATE_KEY)
  return raw ? (JSON.parse(raw) as ShopState) : DEFAULT_STATE
}

const save = (env: Env, state: ShopState) => env.SHOP.put(STATE_KEY, JSON.stringify(state))

const error = (status: number, message: string) => Response.json({ error: message }, { status })

async function readSabotage(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return null
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const keys = Object.keys(body).sort().join()
  const { button, mutation } = body as Record<string, unknown>
  if (keys !== 'button,mutation' || !isButtonKey(button) || !isMutation(mutation)) return null
  return { button, mutation }
}

async function saveAndDispatch(env: Env, state: ShopState): Promise<Response> {
  await save(env, state)
  const at = Date.now()
  const dispatched = await triggerCheck(env, state.lastChange ?? 'sabotage')
  return Response.json({ state, dispatched, at })
}

const activityCache = new Map<string, { at: number; items: ActivityItem[] }>()

async function activity(env: Env): Promise<Response> {
  const hit = activityCache.get(env.GITHUB_REPO)
  let items = hit && Date.now() - hit.at < ACTIVITY_TTL_SECONDS * 1000 ? hit.items : undefined
  if (!items) {
    items = await fetchActivity(env)
    activityCache.set(env.GITHUB_REPO, { at: Date.now(), items })
  }
  return Response.json(items, { headers: { 'Cache-Control': `public, max-age=${ACTIVITY_TTL_SECONDS}` } })
}

export default {
  async fetch(req: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(req.url)
    const route = `${req.method} ${pathname}`
    const shot = req.method === 'GET' ? pathname.match(/^\/api\/checks\/([a-z0-9-]{1,40})\.png$/) : null
    if (shot) return screenshot(env, shot[1])

    switch (route) {
      case 'GET /':
        return new Response(renderPage(await load(env), { repo: env.GITHUB_REPO, nonce: () => crypto.randomUUID().slice(0, 8) }), {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        })
      case 'GET /api/state':
        return Response.json(await load(env), { headers: { 'Cache-Control': 'no-store' } })
      case 'GET /api/activity':
        return activity(env)
      case 'GET /api/checks':
        return listChecks(env)
      case 'POST /api/checks':
        return receiveCheck(req, env)
      case 'POST /api/sabotage': {
        const input = await readSabotage(req)
        if (!input) return error(400, 'Expected exactly { button, mutation } from the menu')
        try {
          return await saveAndDispatch(env, applyMutation(await load(env), input.button, input.mutation))
        } catch (e) {
          if (e instanceof NoOpMutationError) return error(409, e.message)
          throw e
        }
      }
      case 'POST /api/reset': {
        const current = await load(env)
        return saveAndDispatch(env, { ...structuredClone(DEFAULT_STATE), version: current.version + 1, lastChange: 'reset' })
      }
      default:
        return error(404, 'Not found')
    }
  },
} satisfies ExportedHandler<Env>
