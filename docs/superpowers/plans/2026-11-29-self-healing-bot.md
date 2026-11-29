# Self-healing bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public demo where visitors sabotage a fake shop, a Playwright bot breaks, and a Claude Code agent in GitHub Actions fixes the bot and opens a PR (optionally auto-merged).

**Architecture:** One Cloudflare Worker (+ one KV key) renders the shop from a JSON state and accepts sabotage from a fixed menu. The bot and the agent both run in a single GitHub Actions workflow; the bot on `main` is "production", so merge = deploy.

**Tech Stack:** TypeScript, Cloudflare Workers + KV (wrangler 4), Playwright Test, Vitest, Claude Code CLI, GitHub Actions + `gh`.

**Spec:** `docs/superpowers/specs/2026-11-29-self-healing-bot-design.md`

## Global Constraints

- Everything in the repo is in English: code, comments, UI copy, README, commit messages.
- README contains the exact sentence: `This project was vibe coded.`
- No free-text input reaches state: sabotage is `{ button: ButtonKey, mutation: Mutation }` only; every value comes from fixed lists in `site/src/state.ts`.
- The agent may only change files under `bot/`. Enforced by `scripts/check-diff-scope.mjs`, not only by the prompt.
- One repair run at a time: workflow `concurrency: { group: repair, cancel-in-progress: false }`.
- Flags default off: Worker var `GITHUB_DISPATCH_ENABLED = "false"`, repo variable `AUTO_MERGE` unset/`false`.
- Single root `package.json` (no workspaces). Node 22.
- Commits: write the message to `tmp/commit-msg.txt` and run `git commit --file tmp/commit-msg.txt`; `tmp/` is gitignored. End each message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Creating the GitHub repo, the Cloudflare KV namespace, secrets and the first deploy act on the owner's accounts: ask the owner before each (Task 6).

## Review Focus

1. Invalid sabotage request (unknown button, unknown mutation, extra fields, non-JSON, free text) → `400`, state unchanged. Test in Task 3.
2. First request ever (KV key missing) → shop renders `DEFAULT_STATE`. Test in Task 3.
3. Dispatch disabled, token missing, or GitHub returns an error → sabotage still returns `200` with `dispatched: false`. Test in Task 3.
4. A mutation that would change nothing (wrap at max depth, remove an already hidden button) → `409`, version unchanged; every accepted mutation produces a visibly different state. Test in Task 1.
5. Shop stays broken across many runs (button removed, PR not merged yet) → no pile of issues or PRs: comment on the open `bot-broken` issue instead of opening another, and close older open `bot-fix` PRs when opening a new one. Verified with the dry-run in Task 5.

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts, .gitignore
site/wrangler.toml
site/src/state.ts       ShopState, DEFAULT_STATE, applyMutation (pure)
site/src/render.ts      renderPage(state, repo): string (pure)
site/src/github.ts      triggerRepair(env, reason), fetchActivity(env)
site/src/worker.ts      fetch handler: routes, KV, validation
site/test/*.test.ts
bot/playwright.config.ts
bot/checkout.spec.ts
scripts/check-diff-scope.mjs   (+ scripts/check-diff-scope.test.ts)
scripts/repair-prompt.md
.github/workflows/repair.yml
README.md
```

---

### Task 1: Scaffold and shop state model

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `site/src/state.ts`
- Test: `site/test/state.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const BUTTON_KEYS = ['addToCart', 'viewCart', 'checkout', 'confirm'] as const
  export type ButtonKey = typeof BUTTON_KEYS[number]
  export const MUTATIONS = ['rename-id', 'rename-class', 'rename-text', 'change-tag', 'wrap', 'shuffle', 'remove'] as const
  export type Mutation = typeof MUTATIONS[number]
  export type Tag = 'button' | 'a' | 'div'
  export interface ButtonState { id: string; className: string; text: string; tag: Tag; wrappers: number; hidden: boolean }
  export interface ShopState { version: number; order: ButtonKey[]; buttons: Record<ButtonKey, ButtonState>; lastChange: string | null }
  export const DEFAULT_STATE: ShopState
  export class NoOpMutationError extends Error {}
  export function applyMutation(state: ShopState, button: ButtonKey, mutation: Mutation, rand?: () => number): ShopState
  export function isButtonKey(x: unknown): x is ButtonKey
  export function isMutation(x: unknown): x is Mutation
  ```

Values:
- `DEFAULT_STATE` buttons: ids `add-to-cart`, `view-cart`, `checkout`, `confirm-order`; texts `Add to cart`, `View cart`, `Checkout`, `Confirm order`; tag `button`; className `btn`; wrappers `0`; hidden `false`; order as `BUTTON_KEYS`; version `0`; lastChange `null`.
- `ID_WORDS = ['cta', 'primary', 'action-1', 'go', 'next-step', 'btn-x']`, `CLASS_WORDS = ['btn-primary', 'cta-button', 'action', 'button-lg', 'x9']`.
- `TEXT_SYNONYMS`: addToCart `['Add to cart', 'Add to bag', 'Buy', 'Add item']`; viewCart `['View cart', 'Open cart', 'Your bag', 'Cart']`; checkout `['Checkout', 'Proceed to payment', 'Continue', 'Pay now']`; confirm `['Confirm order', 'Place order', 'Complete purchase', 'Finish']`.
- `rename-*` and `change-tag` pick a value different from the current one. `wrap` adds 1, max 3. `shuffle` returns an order different from the current one (`button` is ignored). `remove` sets `hidden: true`.
- Every accepted mutation returns a new object with `version + 1` and `lastChange` like `"checkout: rename-text → Pay now"`. Never mutate the input.
- `NoOpMutationError` for: `wrap` at 3, and any mutation (including `remove`) on a hidden button. `shuffle` is never a no-op while at least 2 buttons are visible; with fewer it throws too.

- [ ] **Step 1: Scaffold.** `git init`; `.gitignore` with `node_modules/`, `tmp/`, `test-results/`, `playwright-report/`, `.wrangler/`; `npm init -y`; add devDependencies `typescript vitest wrangler @playwright/test @cloudflare/workers-types`; scripts `"test": "vitest run"`, `"bot": "playwright test -c bot"`, `"dev": "wrangler dev -c site/wrangler.toml"`. `tsconfig.json`: `strict`, `module: ESNext`, `moduleResolution: Bundler`, `types: ["@cloudflare/workers-types"]`.

- [ ] **Step 2: Write failing tests** in `site/test/state.test.ts`:
  - `DEFAULT_STATE` matches the values above.
  - `applyMutation(DEFAULT_STATE, 'checkout', 'rename-text', () => 0)` → new text in `TEXT_SYNONYMS.checkout`, `!== 'Checkout'`; version `1`; input unchanged (deep-equal to a copy taken before).
  - `rename-id`, `rename-class`, `change-tag` each produce a value different from the current one, for `rand` returning `0`, `0.5`, `0.999`.
  - `shuffle` order differs from input and is a permutation of `BUTTON_KEYS`.
  - `wrap` three times → wrappers `3`; fourth throws `NoOpMutationError`.
  - `remove` → hidden `true`; `remove` again throws; `rename-text` on hidden button throws.
  - `isButtonKey('checkout') === true`, `isButtonKey('<script>') === false`, `isMutation('wrap') === true`, `isMutation('delete') === false`.

- [ ] **Step 3: Run** `npm test` → FAIL (module not found).
- [ ] **Step 4: Implement** `site/src/state.ts`.
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat: shop state model and sabotage mutations`.

---

### Task 2: Shop page rendering

**Files:**
- Create: `site/src/render.ts`
- Test: `site/test/render.test.ts`

**Interfaces:**
- Consumes: `ShopState`, `BUTTON_KEYS`, `MUTATIONS` from Task 1.
- Produces: `export function renderPage(state: ShopState, opts: { repo: string; nonce: () => string }): string`

Page layout (one HTML document, inline CSS and JS, no external assets):
- **Shop:** a toolbar with the visible buttons in `state.order`. Each button rendered with its `tag`, `id`, `class`, `text`, wrapped in `wrappers` nested `<div>`s. `a` gets `href="#"`; `div` gets no role. Hidden buttons are not rendered. Below it a status line `<p id="status">`.
- **Click wiring:** each rendered button gets `data-n="<nonce()>"` (fresh random per request); inline script maps nonce → step index. Steps must be clicked in order addToCart → viewCart → checkout → confirm. Status texts: `Cart: 1 item`, `Cart open`, `Checkout started`, then `Order #<random 1000-9999> confirmed`. Wrong order: `Not yet`.
- **Sabotage panel:** form with `<select name="button">` (BUTTON_KEYS) and `<select name="mutation">` (MUTATIONS), a "Break it" button and a "Reset shop" button; JS POSTs JSON to `/api/sabotage` or `/api/reset`, then reloads. Shows `state.lastChange`.
- **Activity panel:** `<ul id="activity">` filled by JS from `GET /api/activity` every 10 s; each item links to its GitHub URL. Header link to `https://github.com/<repo>/actions/workflows/repair.yml`.
- All interpolated strings HTML-escaped.

- [ ] **Step 1: Write failing tests:**
  - default state → contains `id="checkout"` and `>Checkout<`, buttons appear in `order`.
  - `change-tag` to `div` → that button rendered as `<div` without `role=`.
  - `wrappers: 2` → button nested in 2 extra `<div>`s.
  - hidden button → its id absent from output.
  - `nonce` called once per visible button; values appear as `data-n`.
  - text `<b>x</b>` in a hand-built state → output contains `&lt;b&gt;`.
  - output contains the repo's Actions URL.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `site/src/render.ts`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: render shop, sabotage and activity panels`.

---

### Task 3: Worker routes, KV and GitHub calls

**Files:**
- Create: `site/src/github.ts`, `site/src/worker.ts`, `site/wrangler.toml`
- Test: `site/test/worker.test.ts`, `site/test/github.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  ```ts
  export interface Env { SHOP: KVNamespace; GITHUB_REPO: string; GITHUB_DISPATCH_ENABLED: string; GITHUB_TOKEN?: string }
  export async function triggerRepair(env: Env, reason: string): Promise<boolean>   // github.ts
  export interface ActivityItem { kind: 'run' | 'pr' | 'issue'; title: string; status: string; url: string; at: string }
  export async function fetchActivity(env: Env): Promise<ActivityItem[]>             // github.ts
  export default { fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> }  // worker.ts
  ```

Behavior:
- KV key `shop-state`. Missing → `DEFAULT_STATE`.
- `GET /` → `renderPage`. `GET /api/state` → JSON state.
- `POST /api/sabotage` body exactly `{ button, mutation }` → validate with `isButtonKey`/`isMutation` and reject extra keys (`400`); `NoOpMutationError` → `409`; else save, then `dispatched = await triggerRepair(env, lastChange)` → `200 { state, dispatched }`.
- `POST /api/reset` → save `DEFAULT_STATE` with `version = old + 1`, `lastChange: 'reset'`, dispatch the same way (a bot adapted to sabotage breaks on reset).
- `GET /api/activity` → `fetchActivity`, response cached 10 s with `caches.default` (skip cache when unavailable in tests).
- `triggerRepair`: returns `false` without calling fetch unless `GITHUB_DISPATCH_ENABLED === 'true'` and `GITHUB_TOKEN` set. Otherwise `POST https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/repair.yml/dispatches` with `{ ref: 'main', inputs: { reason } }`, headers `Authorization: Bearer`, `Accept: application/vnd.github+json`, `User-Agent: self-healing-bot`. Returns `res.status === 204`; never throws.
- `fetchActivity`: latest 5 runs of `repair.yml` + latest 5 issues/PRs (`/issues?state=all&per_page=5`, PRs have `pull_request`), merged, newest first. Token optional. On error returns `[]`.
- `wrangler.toml`: `name = "self-healing-bot"`, `main = "src/worker.ts"`, `compatibility_date` = today, KV binding `SHOP` (id placeholder filled in Task 6), `[vars] GITHUB_REPO = "OWNER/self-healing-bot"`, `GITHUB_DISPATCH_ENABLED = "false"`.

Tests use an in-memory fake `KVNamespace` (`get`/`put` over a `Map`) and `vi.stubGlobal('fetch', ...)`; call `worker.fetch` directly.

- [ ] **Step 1: Write failing tests:**
  - empty KV → `GET /` 200 and contains `id="checkout"`.
  - `POST /api/sabotage {button:'checkout', mutation:'rename-id'}` → 200, KV version 1, `dispatched: false`, fetch not called (flag `"false"`).
  - invalid bodies → 400 and KV untouched: `{button:'x',mutation:'wrap'}`, `{button:'checkout',mutation:'x'}`, `{button:'checkout',mutation:'wrap',text:'hi'}`, `"not json"`.
  - `wrap` four times → fourth is 409, version stays 3.
  - flag `"true"` + token, fetch returns 204 → `dispatched: true`, fetch called with the dispatches URL and `reason` in body.
  - flag `"true"`, fetch rejects → still 200, `dispatched: false`.
  - flag `"true"`, no token → `dispatched: false`, fetch not called.
  - `POST /api/reset` after a sabotage → state equals `DEFAULT_STATE` except version and `lastChange: 'reset'`.
  - `fetchActivity` with stubbed responses → items sorted newest first, PR detected by `pull_request`; fetch error → `[]`.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `site/src/github.ts`, `site/src/worker.ts`, `site/wrangler.toml`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Run** `npm run dev`, open `http://localhost:8787`, click through the 4 steps by hand → `Order #NNNN confirmed`; break something from the panel → page changes.
- [ ] **Step 6: Commit** `feat: worker routes, sabotage API and GitHub dispatch`.

---

### Task 4: The bot

**Files:**
- Create: `bot/playwright.config.ts`, `bot/checkout.spec.ts`

**Interfaces:**
- Consumes: the live or local shop at `SHOP_URL` (default `http://localhost:8787`).
- Produces: `npm run bot` exits 0 when the checkout completes, non-zero otherwise; artifacts in `test-results/`.

Config: `testDir: '.'`, `use: { baseURL: process.env.SHOP_URL ?? 'http://localhost:8787', trace: 'on', screenshot: 'on' }`, `retries: 0`, `timeout: 30_000`, `expect.timeout: 5_000`, Chromium only, `outputDir: '../test-results'`.

The bot starts with **id selectors on purpose** (`#add-to-cart`, `#view-cart`, `#checkout`, `#confirm-order`) so the first sabotage breaks it. One test `checkout completes`: goto `/`, click the 4 in order, `expect(page.locator('#status')).toHaveText(/Order #\d+ confirmed/)`.

- [ ] **Step 1:** `npx playwright install chromium`.
- [ ] **Step 2: Write** `bot/playwright.config.ts` and `bot/checkout.spec.ts`.
- [ ] **Step 3:** With `npm run dev` running in the background and a reset shop (`curl -X POST localhost:8787/api/reset`), run `npm run bot` → PASS.
- [ ] **Step 4:** `curl -X POST localhost:8787/api/sabotage -H 'content-type: application/json' -d '{"button":"checkout","mutation":"rename-id"}'`, run `npm run bot` → FAIL on the checkout click. Reset again.
- [ ] **Step 5: Commit** `feat: playwright checkout bot`.

---

### Task 5: Repair workflow

**Files:**
- Create: `scripts/check-diff-scope.mjs`, `scripts/check-diff-scope.test.ts`, `scripts/repair-prompt.md`, `.github/workflows/repair.yml`
- Modify: `vitest.config.ts` (include `scripts/**/*.test.ts`)

**Interfaces:**
- Consumes: `npm run bot` (Task 4); `reason` input sent by `triggerRepair` (Task 3).
- Produces: `export function outOfScope(paths: string[], allowedPrefix = 'bot/'): string[]` in `scripts/check-diff-scope.mjs`; run as a CLI it reads `git status --porcelain` paths (including untracked), prints offenders and exits 1 if any.

`scripts/repair-prompt.md` (the agent's instructions), must say:
- The Playwright bot in `bot/` failed against the live shop at `$SHOP_URL`. Failure output: `tmp/bot-output.txt`. Current page HTML: `tmp/page.html`. Trace and screenshot under `test-results/`.
- Edit only files in `bot/`. Do not touch the shop.
- Prefer user-facing locators (`getByRole` with name, `getByText`), fall back to what the page offers. Never use `data-n` or inline `onclick` (they change every page load).
- Verify with `npm run bot` before finishing.
- If the flow is impossible from the page (a step's button is gone), make no change.
- Always write a short English summary to `tmp/summary.md`: what changed in the shop, what you changed in the bot (or why it can't be fixed).

`repair.yml`:
- Triggers: `workflow_dispatch` with input `reason` (default `manual`), `schedule: '*/30 * * * *'`.
- `concurrency: { group: repair, cancel-in-progress: false }`; `permissions: { contents: write, pull-requests: write, issues: write }`.
- Env: `SHOP_URL: ${{ vars.SHOP_URL }}`.
- Steps:
  1. checkout, setup-node 22 with npm cache, `npm ci`, `npx playwright install --with-deps chromium`.
  2. `bot1`: `mkdir -p tmp`, then `npm run bot 2>&1 | tee tmp/bot-output.txt` with `set -o pipefail`, `continue-on-error: true`. If success → remaining steps skipped (`if: steps.bot1.outcome == 'failure'`).
  3. `curl -fsS "$SHOP_URL" > tmp/page.html`.
  4. Agent: `npm i -g @anthropic-ai/claude-code`, then `claude -p "$(cat scripts/repair-prompt.md)" --model claude-sonnet-5-5 --max-turns 30 --allowedTools "Read,Edit,Write,Glob,Grep,Bash(npm run bot)"` with `ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}`. Builder: confirm flag names with `claude --help` and adjust.
  5. `node scripts/check-diff-scope.mjs` (fails the job on any path outside `bot/`; `tmp/` and `test-results/` are gitignored so they don't count).
  6. `bot2`: `npm run bot`, `continue-on-error: true`.
  7. If `bot2` success and `git diff --quiet bot/` is false: configure git user `github-actions[bot]`; branch `fix/run-${{ github.run_id }}`; commit; push; close older open PRs labelled `bot-fix` with comment `Superseded by a newer fix.`; `gh pr create --label bot-fix --title "fix(bot): <reason>" --body-file tmp/summary.md` (body also links the run); if `vars.AUTO_MERGE == 'true'` → `gh pr merge --squash --delete-branch`. Create labels `bot-fix` and `bot-broken` with `gh label create ... || true`.
  8. Else: if an open issue labelled `bot-broken` exists → `gh issue comment` with `tmp/summary.md` and the run link; else `gh issue create --label bot-broken --title "Bot can't be fixed: <reason>" --body-file tmp/summary.md`.
  9. Always: upload `test-results/` and `tmp/` as artifact `repair-${{ github.run_id }}`.

- [ ] **Step 1: Write failing tests** in `scripts/check-diff-scope.test.ts`: `outOfScope(['bot/a.ts'])` → `[]`; `outOfScope(['bot/a.ts','site/src/worker.ts','.github/workflows/repair.yml'])` → the last two; `outOfScope(['botnet/x.ts'])` → `['botnet/x.ts']`; `outOfScope(['bot/../site/x.ts'])` → flagged.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `scripts/check-diff-scope.mjs` (normalize with `path.posix.normalize` before the prefix check).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Write** `scripts/repair-prompt.md` and `.github/workflows/repair.yml`.
- [ ] **Step 6: Validate** with `npx --yes action-validator .github/workflows/repair.yml` (or `actionlint` if available) → no errors.
- [ ] **Step 7: Local agent dry-run:** with the local shop sabotaged (`checkout: rename-text`), run steps 2 to 6 by hand against `SHOP_URL=http://localhost:8787` → bot fixed, diff only in `bot/`, `tmp/summary.md` written. Then `git checkout bot/` and reset the shop. Requires `ANTHROPIC_API_KEY`; ask the owner if not set.
- [ ] **Step 8: Commit** `feat: repair workflow with Claude Code agent`.

---

### Task 6: README, publish and deploy

**Files:**
- Create: `README.md`
- Modify: `site/wrangler.toml` (KV id, repo name)

README (English): what it is (one paragraph), how it works (4 steps), the two flags table from the spec, local dev (`npm run dev`, `npm run bot`, `npm test`), deploy setup (below), and the line `This project was vibe coded.`

- [ ] **Step 1: Write** `README.md`. Commit `docs: readme`.
- [ ] **Step 2: Ask the owner** for: GitHub owner/org and repo name, Cloudflare account/route on their domain. Do not proceed without answers.
- [ ] **Step 3 (with owner's ok):** `gh repo create <owner>/<name> --public --source . --push`.
- [ ] **Step 4 (with owner's ok):** `npx wrangler kv namespace create SHOP`, put the id in `wrangler.toml`, set `GITHUB_REPO`, `npx wrangler deploy -c site/wrangler.toml`. Commit.
- [ ] **Step 5 (owner does it):** create the fine-grained token (this repo only, Actions read/write) and run `npx wrangler secret put GITHUB_TOKEN -c site/wrangler.toml`; add repo secret `ANTHROPIC_API_KEY`; add repo variable `SHOP_URL`. Claude never handles these values.
- [ ] **Step 6: End-to-end check:** run the workflow manually (`gh workflow run repair.yml`) on a healthy shop → bot passes, nothing opened. Sabotage `checkout: rename-id` from the live page, run the workflow → PR opened touching only `bot/`. Then the owner flips `GITHUB_DISPATCH_ENABLED` to `"true"` when ready.
