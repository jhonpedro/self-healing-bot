export const BUTTON_KEYS = ['addToCart', 'viewCart', 'checkout', 'confirm'] as const
export type ButtonKey = (typeof BUTTON_KEYS)[number]

export const MUTATIONS = ['rename-id', 'rename-class', 'rename-text', 'change-tag', 'wrap', 'shuffle', 'remove'] as const
export type Mutation = (typeof MUTATIONS)[number]

export type Tag = 'button' | 'a' | 'div'
const TAGS: Tag[] = ['button', 'a', 'div']

export interface ButtonState {
  id: string
  className: string
  text: string
  tag: Tag
  wrappers: number
  hidden: boolean
}

export interface ShopState {
  version: number
  order: ButtonKey[]
  buttons: Record<ButtonKey, ButtonState>
  lastChange: string | null
}

export const MAX_WRAPPERS = 3
export const ID_WORDS = ['cta', 'primary', 'action-1', 'go', 'next-step', 'btn-x']
export const CLASS_WORDS = ['btn-primary', 'cta-button', 'action', 'button-lg', 'x9']
export const TEXT_SYNONYMS: Record<ButtonKey, string[]> = {
  addToCart: ['Add to cart', 'Add to bag', 'Buy', 'Add item', 'I want it', 'Grab it', 'Put in basket', 'Take one'],
  viewCart: ['View cart', 'Open cart', 'Your bag', 'Cart', 'My basket', 'See my items', 'Review bag', 'Shopping list'],
  checkout: ['Checkout', 'Proceed to payment', 'Continue', 'Pay now', 'Next', 'Go to payment', 'Settle up', 'Pay'],
  confirm: ['Confirm order', 'Place order', 'Complete purchase', 'Finish', 'Done', "Yes, buy it", 'Submit order', 'Seal the deal'],
}

const button = (id: string, text: string): ButtonState => ({
  id, className: 'btn', text, tag: 'button', wrappers: 0, hidden: false,
})

export const DEFAULT_STATE: ShopState = {
  version: 0,
  order: [...BUTTON_KEYS],
  buttons: {
    addToCart: button('add-to-cart', 'Add to cart'),
    viewCart: button('view-cart', 'View cart'),
    checkout: button('checkout', 'Checkout'),
    confirm: button('confirm-order', 'Confirm order'),
  },
  lastChange: null,
}

/** Thrown when a mutation would leave the shop unchanged. */
export class NoOpMutationError extends Error {}

export const isButtonKey = (x: unknown): x is ButtonKey => (BUTTON_KEYS as readonly unknown[]).includes(x)
export const isMutation = (x: unknown): x is Mutation => (MUTATIONS as readonly unknown[]).includes(x)

function pickDifferent<T>(options: readonly T[], current: T, rand: () => number): T {
  const candidates = options.filter((o) => o !== current)
  return candidates[Math.min(Math.floor(rand() * candidates.length), candidates.length - 1)]
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items]
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  )
}

function shuffled(state: ShopState, rand: () => number): ButtonKey[] {
  const visible = (order: ButtonKey[]) => order.filter((k) => !state.buttons[k].hidden).join()
  if (state.order.filter((k) => !state.buttons[k].hidden).length < 2) {
    throw new NoOpMutationError('Need at least two visible buttons to shuffle')
  }
  const candidates = permutations(state.order).filter((p) => visible(p) !== visible(state.order))
  return candidates[Math.min(Math.floor(rand() * candidates.length), candidates.length - 1)]
}

/** Returns a new state with one sabotage applied. Never mutates `state`. */
export function applyMutation(
  state: ShopState,
  key: ButtonKey,
  mutation: Mutation,
  rand: () => number = Math.random,
): ShopState {
  const next = structuredClone(state)
  const b = next.buttons[key]
  if (b.hidden && mutation !== 'shuffle') throw new NoOpMutationError(`${key} is already gone`)

  let change: string
  switch (mutation) {
    case 'rename-id':
      change = b.id = pickDifferent(ID_WORDS, b.id, rand)
      break
    case 'rename-class':
      change = b.className = pickDifferent(CLASS_WORDS, b.className, rand)
      break
    case 'rename-text':
      change = b.text = pickDifferent(TEXT_SYNONYMS[key], b.text, rand)
      break
    case 'change-tag':
      change = b.tag = pickDifferent(TAGS, b.tag, rand)
      break
    case 'wrap':
      if (b.wrappers >= MAX_WRAPPERS) throw new NoOpMutationError(`${key} is already wrapped ${MAX_WRAPPERS} times`)
      b.wrappers += 1
      change = `${b.wrappers} wrapper(s)`
      break
    case 'remove':
      b.hidden = true
      change = 'hidden'
      break
    case 'shuffle':
      next.order = shuffled(state, rand)
      next.version += 1
      next.lastChange = `order: shuffle → ${next.order.join(', ')}`
      return next
  }
  next.version += 1
  next.lastChange = `${key}: ${mutation} → ${change}`
  return next
}
