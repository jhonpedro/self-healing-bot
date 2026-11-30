import { describe, expect, it, vi } from 'vitest'
import { SCREENS, STEP_MESSAGES, renderPage } from '../src/render'
import { DEFAULT_STATE, applyMutation, type ShopState } from '../src/state'

const REPO = 'jhonpedro/self-healing-bot'
let counter = 0
const nonce = () => `n${++counter}`
const render = (s: ShopState) => renderPage(s, { repo: REPO, nonce })

const toolbar = (html: string) => html.slice(html.indexOf('id="toolbar"'), html.indexOf('id="status"'))

describe('renderPage', () => {
  it('renders the default buttons in order', () => {
    const html = toolbar(render(DEFAULT_STATE))
    expect(html).toContain('id="checkout"')
    expect(html).toContain('>Checkout<')
    const positions = ['add-to-cart', 'view-cart', 'checkout', 'confirm-order'].map((id) => html.indexOf(`id="${id}"`))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it('follows a shuffled order', () => {
    const s: ShopState = { ...DEFAULT_STATE, order: ['confirm', 'checkout', 'viewCart', 'addToCart'] }
    const html = toolbar(render(s))
    expect(html.indexOf('id="confirm-order"')).toBeLessThan(html.indexOf('id="add-to-cart"'))
  })

  it('renders a div button without a role', () => {
    const s = structuredClone(DEFAULT_STATE)
    s.buttons.checkout.tag = 'div'
    const html = toolbar(render(s))
    expect(html).toMatch(/<div id="checkout"[^>]*>Checkout<\/div>/)
    expect(html).not.toMatch(/<div id="checkout"[^>]*role=/)
  })

  it('renders an anchor button with href', () => {
    const s = structuredClone(DEFAULT_STATE)
    s.buttons.checkout.tag = 'a'
    expect(toolbar(render(s))).toMatch(/<a id="checkout"[^>]*href="#"/)
  })

  it('nests a wrapped button inside extra divs', () => {
    const s = applyMutation(applyMutation(DEFAULT_STATE, 'checkout', 'wrap'), 'checkout', 'wrap')
    expect(toolbar(render(s))).toMatch(/<div class="wrap"><div class="wrap"><button id="checkout"/)
  })

  it('does not render hidden buttons', () => {
    const s = applyMutation(DEFAULT_STATE, 'checkout', 'remove')
    expect(toolbar(render(s))).not.toContain('id="checkout"')
  })

  it('gives each visible button a fresh nonce', () => {
    const spy = vi.fn(nonce)
    const s = applyMutation(DEFAULT_STATE, 'checkout', 'remove')
    const html = renderPage(s, { repo: REPO, nonce: spy })
    expect(spy).toHaveBeenCalledTimes(3)
    for (const r of spy.mock.results) expect(html).toContain(`data-n="${r.value}"`)
  })

  it('escapes interpolated text', () => {
    const s = structuredClone(DEFAULT_STATE)
    s.buttons.checkout.text = '<b>x</b>'
    s.lastChange = '<script>alert(1)</script>'
    const html = render(s)
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  it('links to the repair workflow on GitHub', () => {
    expect(render(DEFAULT_STATE)).toContain(`https://github.com/${REPO}/actions/workflows/repair.yml`)
  })

  it('offers every button and mutation in the sabotage panel', () => {
    const html = render(DEFAULT_STATE)
    for (const v of ['addToCart', 'confirm', 'rename-text', 'wrap', 'remove']) expect(html).toContain(`value="${v}"`)
  })
})

describe('shop screens', () => {
  const BUTTON_WORDS = /\b(add|cart|bag|basket|buy|item|items|checkout|pay|payment|confirm|order|purchase|finish|submit|continue|proceed|next|done)\b/i
  const text = (html: string) => html.replace(/<[^>]*>/g, ' ')

  it('has a screen for the start and for each of the four steps', () => {
    expect(SCREENS).toHaveLength(5)
  })

  it('never uses a button wording in screen text, titles or paths', () => {
    for (const s of SCREENS) {
      expect(text(s.html)).not.toMatch(BUTTON_WORDS)
      expect(s.title).not.toMatch(BUTTON_WORDS)
      expect(s.path).not.toMatch(BUTTON_WORDS)
    }
    for (const m of STEP_MESSAGES) expect(m).not.toMatch(BUTTON_WORDS)
  })

  it('explains the demo at the top without button wordings', () => {
    const html = render(DEFAULT_STATE)
    const header = text(html.slice(html.indexOf('<header>'), html.indexOf('</header>')))
    expect(header).toMatch(/Break the shop/)
    expect(header).not.toMatch(BUTTON_WORDS)
  })

  it('has a bot health card next to the shop', () => {
    expect(render(DEFAULT_STATE)).toContain('id="health"')
  })

  it('stamps the server time so the activity feed starts when the page opens', () => {
    const html = renderPage(DEFAULT_STATE, { repo: REPO, nonce, now: 1234 })
    expect(html).toContain('const OPENED_AT = 1234;')
  })

  it('renders the first screen and ships the others to the page', () => {
    const html = render(DEFAULT_STATE)
    expect(html).toContain(SCREENS[0].html)
    expect(html).toContain(JSON.stringify(SCREENS.map((s) => s.html)))
  })
})
