import { botHealth, sinceOpened } from './health'
import { BUTTON_KEYS, MUTATIONS, type ButtonKey, type ButtonState, type ShopState } from './state'

export interface RenderOptions {
  repo: string
  nonce: () => string
  now?: number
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

const TEE = '<svg viewBox="0 0 120 110"><path d="M42 6 18 16 4 40l18 10 8-10v64h60V40l8 10 18-10-14-24L78 6c-3 8-10 12-18 12S45 14 42 6z" fill="#2f6f4f"/><path d="M42 6c3 8 10 12 18 12s15-4 18-12" fill="none" stroke="#1f4f37" stroke-width="3"/></svg>'

const product = (banner: string) => `${banner}<div class="item">
  <div class="photo" aria-hidden="true">${TEE}</div>
  <div>
    <div class="crumb">Tops / Tees</div>
    <h3 class="name">Classic T-shirt</h3>
    <div class="price">$9.00</div>
    <p class="desc">Soft cotton, one size, forest green. Printed with a tiny robot on the back.</p>
    <div class="slot"></div>
  </div>
</div>`

export const SCREENS: { title: string; path: string; html: string }[] = [
  { title: 'Classic T-shirt', path: '/classic-tee', html: product('') },
  { title: 'Classic T-shirt', path: '/classic-tee?qty=1', html: product('<div class="banner">✓ Classic T-shirt × 1 saved</div>') },
  {
    title: 'Selected',
    path: '/selected',
    html: `<div class="sheet"><h3 class="name">Selected</h3>
<div class="row"><span class="thumb" aria-hidden="true">${TEE}</span><span>Classic T-shirt<br><small>Forest green · one size</small></span><span>1 × $9.00</span></div>
<div class="row sum"><span>Subtotal</span><span>$9.00</span></div>
<div class="row sum"><span>Delivery</span><span>Free</span></div><div class="slot"></div></div>`,
  },
  {
    title: 'Shipping',
    path: '/shipping',
    html: `<div class="sheet"><h3 class="name">Shipping and card</h3>
<div class="field"><small>Ship to</small>Robo Shopper, 42 Circuit Lane, Botville</div>
<div class="field"><small>Card</small>Visa •••• 4242 · exp 12/29</div>
<div class="row sum"><span>Total</span><strong>$9.00</strong></div><div class="slot"></div></div>`,
  },
  {
    title: 'Thank you',
    path: '/thanks',
    html: `<div class="sheet thanks"><div class="big" aria-hidden="true">🎉</div><h3 class="name">Thank you!</h3>
<p class="desc">Your T-shirt leaves the warehouse tomorrow. A receipt is on its way to robo@tee.shop.</p><div class="slot"></div></div>`,
  },
]

export const STEP_MESSAGES = ['Step 1 of 4 ✓', 'Step 2 of 4 ✓', 'Step 3 of 4 ✓']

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
  const workflowUrl = `https://github.com/${opts.repo}/actions`
  const lastChange = state.lastChange ? escape(state.lastChange) : 'nothing yet'
  const now = opts.now ?? Date.now()

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Self-healing bot</title>
<style>
  :root { color-scheme: light dark; --bg: #eeece7; --card: #fff; --ink: #1d1d1b; --muted: #6b6b66; --line: #dddad3; --accent: #2f6f4f; --danger: #b23b2e;
    --chrome: #dcd9d2; --chrome-tab: #f7f6f3; --chrome-bar: #f7f6f3; --chrome-field: #e9e7e1; }
  @media (prefers-color-scheme: dark) { :root { --bg: #131312; --card: #1d1d1b; --ink: #ecebe6; --muted: #9a9993; --line: #302f2b; --accent: #6fbf8f; --danger: #e0705f;
    --chrome: #252523; --chrome-tab: #34342f; --chrome-bar: #34342f; --chrome-field: #22221f; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, sans-serif; background: var(--bg); color: var(--ink); }
  main { max-width: 1180px; margin: 0 auto; padding: 24px 16px 40px; display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); align-items: start; }
  @media (min-width: 900px) { main { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }
  header { grid-column: 1 / -1; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  h2 { margin: 0 0 12px; font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  p { margin: 0; }
  .side { display: grid; gap: 20px; }
  section { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px; }

  .window { border-radius: 12px; overflow: hidden; border: 1px solid var(--line); background: var(--chrome); box-shadow: 0 12px 32px rgb(0 0 0 / .12); }
  .tabs { display: flex; align-items: flex-end; gap: 10px; padding: 8px 10px 0; }
  .dots { display: flex; gap: 6px; padding: 0 4px 12px; }
  .dots i { width: 11px; height: 11px; border-radius: 50%; background: #ec6a5e; }
  .dots i:nth-child(2) { background: #f4be4f; }
  .dots i:nth-child(3) { background: #61c554; }
  .tab { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 220px; padding: 7px 14px; border-radius: 9px 9px 0 0; background: var(--chrome-tab); font-size: 12.5px; white-space: nowrap; }
  .tab .x { margin-left: 18px; color: var(--muted); }
  .bar { display: flex; align-items: center; gap: 10px; padding: 6px 10px; background: var(--chrome-bar); border-bottom: 1px solid var(--line); color: var(--muted); font-size: 14px; }
  .url { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 5px 12px; border-radius: 999px; background: var(--chrome-field); font-size: 13px; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .url .host { color: var(--muted); }

  .page { color-scheme: light; background: #fffdf8; color: #22201c; min-height: 380px; }
  .store-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 24px; border-bottom: 1px solid #eee8dc; }
  .logo { font-weight: 800; letter-spacing: -.02em; font-size: 18px; }
  .logo span { color: #d2603a; }
  .bag { position: relative; width: 26px; height: 26px; color: #22201c; }
  .bag b { position: absolute; top: -6px; right: -8px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: #d2603a; color: #fff; font-size: 11px; line-height: 18px; text-align: center; }
  .item { display: grid; gap: 24px; padding: 24px; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 600px) { .item { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: center; } }
  .photo { aspect-ratio: 1; border-radius: 14px; background: radial-gradient(circle at 30% 25%, #fbe3c9, #f2c8a0); display: grid; place-items: center; }
  .photo svg { width: 62%; filter: drop-shadow(0 10px 14px rgb(120 60 20 / .25)); }
  .crumb { font-size: 12px; color: #8a8378; text-transform: uppercase; letter-spacing: .08em; }
  .name { margin: 6px 0 4px; font-size: 26px; line-height: 1.2; }
  .price { font-size: 22px; font-weight: 700; color: #d2603a; }
  .desc { margin: 10px 0 18px; color: #5d574e; font-size: 14px; }
  #screen { min-height: 360px; }
  .banner { margin: 16px 24px 0; padding: 10px 14px; border-radius: 10px; background: #e3f2e8; color: #1f6b43; font-weight: 600; font-size: 14px; animation: pop .25s ease-out; }
  .sheet { max-width: 520px; margin: 0 auto; padding: 24px; animation: pop .25s ease-out; }
  .row { display: flex; align-items: center; gap: 14px; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid #eee8dc; font-size: 14px; }
  .row small, .field small { color: #8a8378; }
  .row.sum { border: 0; padding: 4px 0; color: #5d574e; }
  .thumb { width: 52px; height: 52px; border-radius: 10px; background: #f6dcc0; display: grid; place-items: center; flex: none; }
  .thumb svg { width: 70%; }
  .row > span:nth-child(2) { flex: 1; }
  .field { display: grid; gap: 2px; margin: 12px 0; padding: 10px 14px; border: 1px solid #e6dfd2; border-radius: 10px; font-size: 14px; }
  .thanks { text-align: center; padding-top: 48px; }
  .big { font-size: 48px; }
  @keyframes pop { from { opacity: 0; transform: translateY(6px); } }
  .slot { margin-top: 18px; }
  .thanks .slot #toolbar { justify-content: center; }
  #toolbar [data-n]:not(.now) { display: none; }
  #toolbar:not(:has(.now))::before { content: '⚠ This step has nothing to click. Someone removed it.'; color: #a2372a; font-size: 14px; font-weight: 600; }
  #toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  #toolbar [data-n] { display: inline-block; padding: 12px 28px; border-radius: 999px; border: 1px solid #22201c; background: #22201c; color: #fff; font: inherit; font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; transition: transform .08s, background .15s; }
  #toolbar [data-n]:hover { background: #d2603a; border-color: #d2603a; }
  #toolbar [data-n]:active { transform: scale(.97); }
  #status { margin: 12px 0 0; min-height: 42px; padding: 10px 14px; border-radius: 10px; background: #f3efe6; color: #5d574e; font-weight: 600; font-size: 14px; }
  #status:empty::before { content: 'Waiting for a shopper…'; font-weight: 400; }
  #status.ok { background: #e3f2e8; color: #1f6b43; }
  #status.bad { background: #fbe6e2; color: #a2372a; }

  form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  select, form button { font: inherit; padding: 6px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
  .break { background: var(--danger); color: #fff; border-color: var(--danger); }
  .muted { color: var(--muted); font-size: 13px; margin-top: 10px; }
  #activity { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  #activity li { font-size: 14px; }
  #activity .kind { display: inline-block; min-width: 44px; color: var(--muted); font-size: 12px; text-transform: uppercase; }
  a { color: var(--accent); }

  .steps { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); counter-reset: s; }
  @media (min-width: 700px) { .steps { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .steps li { counter-increment: s; display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); font-size: 13.5px; }
  .steps li::before { content: counter(s); flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: var(--ink); color: var(--bg); font-size: 12px; font-weight: 700; }

  #health { display: flex; gap: 12px; align-items: flex-start; }
  #health .dot { flex: none; width: 14px; height: 14px; margin-top: 4px; border-radius: 50%; background: var(--muted); }
  #health[data-level="ok"] .dot { background: #2f9e5f; box-shadow: 0 0 0 4px rgb(47 158 95 / .18); }
  #health[data-level="bad"] .dot { background: var(--danger); box-shadow: 0 0 0 4px rgb(178 59 46 / .18); }
  #health[data-level="busy"] .dot { background: #e0a526; animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 7px rgb(224 165 38 / .2); } }
  #health-label { font-weight: 700; font-size: 16px; }
  #health-detail { color: var(--muted); font-size: 13px; }
  #checks { list-style: none; margin: 14px 0 0; padding: 12px 0 0; border-top: 1px solid var(--line); display: grid; gap: 12px; }
  #checks li { display: flex; gap: 12px; align-items: flex-start; font-size: 13px; }
  #checks .shot { flex: none; width: 112px; aspect-ratio: 16 / 10; border-radius: 6px; overflow: hidden; border: 1px solid var(--line); background: var(--bg); }
  #checks .shot img { width: 100%; height: 100%; object-fit: cover; object-position: top left; display: block; }
  #checks .verdict { font-weight: 700; }
  #checks .ok .verdict { color: #2f9e5f; }
  #checks .bad .verdict { color: var(--danger); }
  #checks .err { display: block; margin-top: 2px; }

  button[disabled] { opacity: .75; cursor: progress; }
  .spin { display: inline-block; width: 12px; height: 12px; margin-right: 6px; vertical-align: -1px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: rot .7s linear infinite; }
  @keyframes rot { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<main>
  <header>
    <h1>Self-healing bot</h1>
    <p class="muted">A Playwright bot walks through the four steps of the little shop below, again and again. Your job is to break it.</p>
    <ol class="steps">
      <li><span><strong>Break the shop.</strong> Pick a step and a change in the sabotage menu: new id, new wording, new tag, extra wrappers, or remove it.</span></li>
      <li><span><strong>The bot fails.</strong> An AI agent on GitHub Actions reads the page, rewrites the bot and opens a pull request.</span></li>
      <li><span><strong>Watch it heal.</strong> A health check runs the bot and shows what failed, with its screenshot. Open a run to follow the logs.</span></li>
    </ol>
  </header>

  <div class="window">
    <div class="tabs" aria-hidden="true">
      <div class="dots"><i></i><i></i><i></i></div>
      <div class="tab">👕 <span id="tab-title">${SCREENS[0].title}</span> · tee.shop <span class="x">×</span></div>
    </div>
    <div class="bar" aria-hidden="true">
      <span>←</span><span>→</span><span>↻</span>
      <div class="url">🔒 <span><span class="host" id="host">localhost</span><span id="path">${SCREENS[0].path}</span></span></div>
    </div>
    <div class="page">
      <div class="store-head">
        <div class="logo" aria-hidden="true">tee<span>.</span>shop</div>
        <div class="bag" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
          <b id="bag-count">0</b>
        </div>
      </div>
      <div id="screen">${SCREENS[0].html}</div>
      <div class="actions">
        <div id="toolbar">
      ${buttons}
        </div>
        <p id="status" role="status"></p>
      </div>
    </div>
  </div>

  <div class="side">
  <section>
    <h2>Bot health</h2>
    <div id="health" data-level="unknown"><span class="dot"></span><div><div id="health-label">Checking…</div><div id="health-detail"></div><a id="health-link" href="${escape(workflowUrl)}" target="_blank" rel="noopener" class="muted">Open the run</a></div></div>
    <ul id="checks"><li class="muted">No checks since you arrived.</li></ul>
  </section>

  <section>
    <h2>Sabotage</h2>
    <form id="sabotage">
      <select name="button" aria-label="Button">${options(BUTTON_KEYS)}</select>
      <select name="mutation" aria-label="Change">${options(MUTATIONS)}</select>
      <button class="break" type="submit" id="break">Break it</button>
      <button type="button" id="reset">Reset shop</button>
    </form>
    <p class="muted" id="sabotage-msg">Last change (v${state.version}): ${lastChange}</p>
  </section>

  <section>
    <h2>Activity since you opened this page</h2>
    <ul id="activity"><li class="muted">Loading…</li></ul>
    <p class="muted">Live logs: <a href="${escape(workflowUrl)}" target="_blank" rel="noopener">all runs on GitHub Actions</a></p>
  </section>
  </div>
</main>
<script>
  const STEPS = ${JSON.stringify(steps)};
  const MESSAGES = ${JSON.stringify(STEP_MESSAGES)};
  const SCREENS = ${JSON.stringify(SCREENS.map((s) => s.html))};
  const TITLES = ${JSON.stringify(SCREENS.map((s) => s.title))};
  const PATHS = ${JSON.stringify(SCREENS.map((s) => s.path))};
  const screen = document.getElementById('screen');
  const actions = document.querySelector('.actions');
  function show(i) {
    actions.remove();
    screen.innerHTML = SCREENS[i];
    screen.querySelector('.slot').append(actions);
    document.getElementById('tab-title').textContent = TITLES[i];
    document.getElementById('path').textContent = PATHS[i];
  }
  const status = document.getElementById('status');
  const bag = document.getElementById('bag-count');
  document.getElementById('host').textContent = location.host;
  let progress = 0;
  document.getElementById('toolbar').addEventListener('click', (e) => {
    const el = e.target.closest('[data-n]');
    if (!el) return;
    e.preventDefault();
    if (STEPS[el.dataset.n] !== progress) { status.textContent = 'Not yet'; status.className = 'bad'; return; }
    status.textContent = progress < 3 ? MESSAGES[progress] : 'Order #' + Math.floor(1000 + Math.random() * 9000) + ' confirmed';
    status.className = progress < 3 ? '' : 'ok';
    show(progress + 1);
    if (progress === 0) bag.textContent = '1';
    if (progress === 3) bag.textContent = '0';
    progress = progress < 3 ? progress + 1 : 0;
    showButton();
  });
  function showButton() {
    for (const el of document.querySelectorAll('#toolbar [data-n]')) el.classList.toggle('now', STEPS[el.dataset.n] === progress);
  }
  screen.querySelector('.slot').append(actions);
  showButton();

  const msg = document.getElementById('sabotage-msg');
  const breakBtn = document.getElementById('break');
  const resetBtn = document.getElementById('reset');
  function store(key, value) { try { sessionStorage.setItem(key, value); } catch {} }
  function recall(key) { try { return sessionStorage.getItem(key); } catch { return null; } }
  async function post(path, body, btn, busyText) {
    const idle = btn.textContent;
    breakBtn.disabled = resetBtn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>' + busyText;
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
      if (res.ok) {
        const data = await res.json();
        store('changedAt', String(data.at));
        store('dispatched', String(data.dispatched));
        return location.reload();
      }
      msg.textContent = res.status === 409 ? 'That change would do nothing. Try another one.' : 'Request failed (' + res.status + ').';
    } catch {
      msg.textContent = 'Network error. Try again.';
    }
    btn.textContent = idle;
    breakBtn.disabled = resetBtn.disabled = false;
  }
  document.getElementById('sabotage').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    post('/api/sabotage', { button: f.get('button'), mutation: f.get('mutation') }, breakBtn, 'Breaking…');
  });
  resetBtn.addEventListener('click', () => post('/api/reset', null, resetBtn, 'Resetting…'));

  const __name = (f) => f;
  const botHealth = ${botHealth.toString()};
  const sinceOpened = ${sinceOpened.toString()};
  const OPENED_AT = ${now};
  const openedAt = Number(recall('openedAt')) || OPENED_AT;
  store('openedAt', String(openedAt));
  const list = document.getElementById('activity');
  const health = document.getElementById('health');
  const checksList = document.getElementById('checks');
  function showChecks(checks) {
    const mine = sinceOpened(checks, openedAt);
    checksList.replaceChildren(...(mine.length ? mine : [null]).map((c) => {
      const li = document.createElement('li');
      if (!c) { li.className = 'muted'; li.textContent = 'No checks since you arrived.'; return li; }
      li.className = c.ok ? 'ok' : 'bad';
      const shot = document.createElement(c.shot ? 'a' : 'span');
      shot.className = 'shot';
      if (c.shot) {
        shot.href = c.shot; shot.target = '_blank'; shot.rel = 'noopener';
        const img = document.createElement('img'); img.src = c.shot; img.loading = 'lazy'; img.alt = 'Screenshot taken by the bot';
        shot.append(img);
      }
      const body = document.createElement('div');
      const verdict = document.createElement('span'); verdict.className = 'verdict';
      verdict.textContent = (c.ok ? '✓ Passed' : '✗ Failed');
      const when = ' · ' + (c.kind === 'repair' ? 'after the repair' : 'health check') + ' · ' + new Date(c.at).toLocaleTimeString() + ' · ';
      const logs = document.createElement('a'); logs.href = c.runUrl; logs.target = '_blank'; logs.rel = 'noopener'; logs.textContent = 'logs';
      body.append(verdict, when, logs);
      if (c.error) {
        const err = document.createElement('span'); err.className = 'err'; err.textContent = c.error;
        if (c.detail) err.title = c.detail;
        body.append(err);
      }
      li.append(shot, body);
      return li;
    }));
  }
  function showHealth(items, checks) {
    const changedAt = Number(recall('changedAt')) || null;
    const dispatched = recall('dispatched');
    const h = botHealth(items, checks, changedAt, dispatched === null ? null : dispatched === 'true');
    health.dataset.level = h.level;
    document.getElementById('health-label').textContent = h.label;
    document.getElementById('health-detail').textContent = h.detail;
    const link = document.getElementById('health-link');
    if (h.url) link.href = h.url;
  }
  async function refresh() {
    try {
      const [all, checks] = await Promise.all([fetch('/api/activity').then((r) => r.json()), fetch('/api/checks').then((r) => r.json())]);
      showHealth(all, checks);
      showChecks(checks);
      const items = sinceOpened(all, openedAt);
      list.replaceChildren(...(items.length ? items : [null]).map((it) => {
        const li = document.createElement('li');
        if (!it) { li.className = 'muted'; li.textContent = 'Nothing since you arrived. Break something!'; return li; }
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
