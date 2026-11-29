import type { Env } from '../src/github'

/** In-memory stand-in for the KV binding: only get/put are used. */
export function fakeKV(): KVNamespace & { store: Map<string, string> } {
  const store = new Map<string, string>()
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null
    },
    async put(key: string, value: string) {
      store.set(key, value)
    },
  } as unknown as KVNamespace & { store: Map<string, string> }
}

export function makeEnv(overrides: Partial<Env> = {}): Env & { SHOP: ReturnType<typeof fakeKV> } {
  return {
    SHOP: fakeKV(),
    GITHUB_REPO: 'jhonpedro/self-healing-bot',
    GITHUB_DISPATCH_ENABLED: 'false',
    ...overrides,
  } as Env & { SHOP: ReturnType<typeof fakeKV> }
}

export const ctx = { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext
