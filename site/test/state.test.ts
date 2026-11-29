import { describe, expect, it } from 'vitest'
import {
  BUTTON_KEYS,
  DEFAULT_STATE,
  NoOpMutationError,
  TEXT_SYNONYMS,
  applyMutation,
  isButtonKey,
  isMutation,
  type ShopState,
} from '../src/state'

const clone = (s: ShopState): ShopState => structuredClone(s)
const RANDS = [() => 0, () => 0.5, () => 0.999]

describe('DEFAULT_STATE', () => {
  it('has the default ids, texts and order', () => {
    expect(DEFAULT_STATE.version).toBe(0)
    expect(DEFAULT_STATE.lastChange).toBeNull()
    expect(DEFAULT_STATE.order).toEqual([...BUTTON_KEYS])
    expect(DEFAULT_STATE.buttons.addToCart).toEqual({
      id: 'add-to-cart', className: 'btn', text: 'Add to cart', tag: 'button', wrappers: 0, hidden: false,
    })
    expect(DEFAULT_STATE.buttons.viewCart.id).toBe('view-cart')
    expect(DEFAULT_STATE.buttons.viewCart.text).toBe('View cart')
    expect(DEFAULT_STATE.buttons.checkout.id).toBe('checkout')
    expect(DEFAULT_STATE.buttons.checkout.text).toBe('Checkout')
    expect(DEFAULT_STATE.buttons.confirm.id).toBe('confirm-order')
    expect(DEFAULT_STATE.buttons.confirm.text).toBe('Confirm order')
  })
})

describe('applyMutation', () => {
  it('renames text to a synonym, bumps version and leaves the input alone', () => {
    const before = clone(DEFAULT_STATE)
    const next = applyMutation(DEFAULT_STATE, 'checkout', 'rename-text', () => 0)
    expect(TEXT_SYNONYMS.checkout).toContain(next.buttons.checkout.text)
    expect(next.buttons.checkout.text).not.toBe('Checkout')
    expect(next.version).toBe(1)
    expect(next.lastChange).toBe(`checkout: rename-text → ${next.buttons.checkout.text}`)
    expect(DEFAULT_STATE).toEqual(before)
  })

  it.each(RANDS.map((r, i) => [i, r] as const))('rename-id, rename-class, change-tag always change the value (rand #%i)', (_i, rand) => {
    const s = DEFAULT_STATE
    expect(applyMutation(s, 'confirm', 'rename-id', rand).buttons.confirm.id).not.toBe(s.buttons.confirm.id)
    expect(applyMutation(s, 'confirm', 'rename-class', rand).buttons.confirm.className).not.toBe(s.buttons.confirm.className)
    expect(applyMutation(s, 'confirm', 'change-tag', rand).buttons.confirm.tag).not.toBe(s.buttons.confirm.tag)
    expect(applyMutation(s, 'confirm', 'rename-text', rand).buttons.confirm.text).not.toBe(s.buttons.confirm.text)
  })

  it.each(RANDS.map((r, i) => [i, r] as const))('shuffle returns a different permutation (rand #%i)', (_i, rand) => {
    const next = applyMutation(DEFAULT_STATE, 'addToCart', 'shuffle', rand)
    expect(next.order).not.toEqual(DEFAULT_STATE.order)
    expect([...next.order].sort()).toEqual([...BUTTON_KEYS].sort())
  })

  it('wraps up to 3 times, then refuses', () => {
    let s = DEFAULT_STATE
    for (let i = 0; i < 3; i++) s = applyMutation(s, 'viewCart', 'wrap')
    expect(s.buttons.viewCart.wrappers).toBe(3)
    expect(s.version).toBe(3)
    expect(() => applyMutation(s, 'viewCart', 'wrap')).toThrow(NoOpMutationError)
  })

  it('removes a button once; any mutation on a hidden button is refused', () => {
    const s = applyMutation(DEFAULT_STATE, 'checkout', 'remove')
    expect(s.buttons.checkout.hidden).toBe(true)
    expect(() => applyMutation(s, 'checkout', 'remove')).toThrow(NoOpMutationError)
    expect(() => applyMutation(s, 'checkout', 'rename-text')).toThrow(NoOpMutationError)
  })

  it('refuses shuffle when fewer than 2 buttons are visible', () => {
    let s = DEFAULT_STATE
    for (const k of ['addToCart', 'viewCart', 'checkout'] as const) s = applyMutation(s, k, 'remove')
    expect(() => applyMutation(s, 'confirm', 'shuffle')).toThrow(NoOpMutationError)
  })
})

describe('TEXT_SYNONYMS', () => {
  it('has at least 8 distinct wordings per button so the demo outlasts a few fixes', () => {
    for (const key of BUTTON_KEYS) {
      expect(new Set(TEXT_SYNONYMS[key]).size, key).toBeGreaterThanOrEqual(8)
      expect(TEXT_SYNONYMS[key][0], key).toBe(DEFAULT_STATE.buttons[key].text)
    }
  })
})

describe('guards', () => {
  it('accept only known buttons and mutations', () => {
    expect(isButtonKey('checkout')).toBe(true)
    expect(isButtonKey('<script>')).toBe(false)
    expect(isButtonKey(undefined)).toBe(false)
    expect(isMutation('wrap')).toBe(true)
    expect(isMutation('delete')).toBe(false)
  })
})
