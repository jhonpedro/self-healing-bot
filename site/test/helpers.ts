import type { Env } from '../src/github'

export function fakeKV(): KVNamespace & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>()
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null
    },
    async put(key: string, value: unknown) {
      store.set(key, value)
    },
    async delete(key: string) {
      store.delete(key)
    },
  } as unknown as KVNamespace & { store: Map<string, unknown> }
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
