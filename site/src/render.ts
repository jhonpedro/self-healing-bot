import { BUTTON_KEYS, MUTATIONS, type ButtonKey, type ButtonState, type ShopState } from './state'

export interface RenderOptions {
  repo: string
  /** Random token per rendered button. Changes on every request so the bot can't rely on it. */
  nonce: () => string
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

function renderButton(b: ButtonState, n: string): string {
  const attrs = `id="${escape(b.id)}" class="${escape(b.className)}" data-n="${escape(n)}"`
  const text = escape(b.text)
  const el =
    b.tag === 'a' ? `<a ${attrs} href="#">${text}</a>`
    : b.tag === 'div' ? `<div ${attrs}>${text}</div>`
    : `<button ${attrs} type="button">${text}</button>`
  return '<div class="wrap">'.repeat(b.wrappers) + el + '</div>'.repeat(b.wrappers)
}

const options = (values: readonly string[]) => values.map((v) => `<option value="${v}">${v}</option>`).join('')

export function renderPage(state: ShopState, opts: RenderOptions): string {
  const steps: Record<string, number> = {}
  const buttons = state.order
    .filter((key) => !state.buttons[key].hidden)
    .map((key: ButtonKey) => {
      const n = opts.nonce()
      steps[n] = BUTTON_KEYS.indexOf(key)
      return renderButton(state.buttons[key], n)
    })
    .join('\n      ')
  const workflowUrl = `https://github.com/${opts.repo}/actions/workflows/repair.yml`
  const lastChange = state.lastChange ? escape(state.lastChange) : 'nothing yet'

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-healing bot</title>
<style>
  :root { color-scheme: light dark; --bg: #f6f5f2; --card: #fff; --ink: #1d1d1b; --muted: #6b6b66; --line: #e2e0da; --accent: #2f6f4f; --danger: #b23b2e; }
  @media (prefers-color-scheme: dark) { :root { --bg: #161615; --card: #1f1f1d; --ink: #ecebe6; --muted: #9a9993; --line: #33332f; --accent: #6fbf8f; --danger: #e0705f; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, sans-serif; background: var(--bg); color: var(--ink); }
  main { max-width: 1040px; margin: 0 auto; padding: 24px 16px; display: grid; gap: 16px; grid-template-columns: 1fr; }
  @media (min-width: 820px) { main { grid-template-columns: 3fr 2fr; } }
  header { grid-column: 1 / -1; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  h2 { margin: 0 0 12px; font-size: 15px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
  p { margin: 0; }
  section { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; }
  .product { display: flex; justify-content: space-between; margin-bottom: 16px; font-weight: 600; }
  #toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  #toolbar button, #toolbar a, #toolbar div[data-n] { display: inline-block; padding: 8px 14px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); font: inherit; text-decoration: none; cursor: pointer; }
  #status { margin-top: 16px; min-height: 1.5em; font-weight: 600; color: var(--accent); }
  form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  select, form button { font: inherit; padding: 6px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
  .break { background: var(--danger); color: #fff; border-color: var(--danger); }
  .muted { color: var(--muted); font-size: 13px; margin-top: 10px; }
  #activity { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  #activity li { font-size: 14px; }
  #activity .kind { display: inline-block; min-width: 44px; color: var(--muted); font-size: 12px; text-transform: uppercase; }
  a { color: var(--accent); }
</style>
</head>
<body>
<main>
  <header>
    <h1>Self-healing bot</h1>
    <p class="muted">A Playwright bot buys the T-shirt below. Break the shop and watch an AI agent fix the bot and open a pull request.</p>
  </header>

  <section>
    <h2>Shop</h2>
    <div class="product"><span>T-shirt</span><span>$9</span></div>
    <div id="toolbar">
      ${buttons}
    </div>
    <p id="status"></p>
  </section>

  <section>
    <h2>Sabotage</h2>
    <form id="sabotage">
      <select name="button" aria-label="Button">${options(BUTTON_KEYS)}</select>
      <select name="mutation" aria-label="Change">${options(MUTATIONS)}</select>
      <button class="break" type="submit">Break it</button>
      <button type="button" id="reset">Reset shop</button>
    </form>
    <p class="muted" id="sabotage-msg">Last change (v${state.version}): ${lastChange}</p>
  </section>

  <section style="grid-column: 1 / -1">
    <h2>Recent activity</h2>
    <ul id="activity"><li class="muted">Loading…</li></ul>
    <p class="muted">Live logs: <a href="${escape(workflowUrl)}" target="_blank" rel="noopener">repair workflow on GitHub Actions</a></p>
  </section>
</main>
<script>
  const STEPS = ${JSON.stringify(steps)};
  const MESSAGES = ['Cart: 1 item', 'Cart open', 'Checkout started'];
  const status = document.getElementById('status');
  let progress = 0;
  document.getElementById('toolbar').addEventListener('click', (e) => {
    const el = e.target.closest('[data-n]');
    if (!el) return;
    e.preventDefault();
    if (STEPS[el.dataset.n] !== progress) { status.textContent = 'Not yet'; return; }
    status.textContent = progress < 3 ? MESSAGES[progress] : 'Order #' + Math.floor(1000 + Math.random() * 9000) + ' confirmed';
    progress = progress < 3 ? progress + 1 : 0;
  });

  const msg = document.getElementById('sabotage-msg');
  async function post(path, body) {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    if (res.ok) return location.reload();
    msg.textContent = res.status === 409 ? 'That change would do nothing. Try another one.' : 'Request failed (' + res.status + ').';
  }
  document.getElementById('sabotage').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    post('/api/sabotage', { button: f.get('button'), mutation: f.get('mutation') });
  });
  document.getElementById('reset').addEventListener('click', () => post('/api/reset'));

  const list = document.getElementById('activity');
  async function refresh() {
    try {
      const items = await (await fetch('/api/activity')).json();
      list.replaceChildren(...(items.length ? items : [null]).map((it) => {
        const li = document.createElement('li');
        if (!it) { li.className = 'muted'; li.textContent = 'Nothing yet.'; return li; }
        const kind = document.createElement('span'); kind.className = 'kind'; kind.textContent = it.kind;
        const a = document.createElement('a'); a.href = it.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = it.title;
        li.append(kind, a, ' · ' + it.status + ' · ' + new Date(it.at).toLocaleTimeString());
        return li;
      }));
    } catch {}
  }
  refresh();
  setInterval(refresh, 10000);
</script>
</body>
</html>
`
}
