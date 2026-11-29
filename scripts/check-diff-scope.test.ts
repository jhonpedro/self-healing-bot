import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without type declarations
import { outOfScope } from './check-diff-scope.mjs'

describe('outOfScope', () => {
  it('accepts changes under bot/', () => {
    expect(outOfScope(['bot/a.ts', 'bot/nested/b.ts'])).toEqual([])
  })

  it('flags changes anywhere else', () => {
    expect(outOfScope(['bot/a.ts', 'site/src/worker.ts', '.github/workflows/repair.yml'])).toEqual([
      'site/src/worker.ts',
      '.github/workflows/repair.yml',
    ])
  })

  it('does not treat a lookalike folder as bot/', () => {
    expect(outOfScope(['botnet/x.ts'])).toEqual(['botnet/x.ts'])
  })

  it('flags paths that escape bot/ with ..', () => {
    expect(outOfScope(['bot/../site/x.ts'])).toEqual(['bot/../site/x.ts'])
  })
})
