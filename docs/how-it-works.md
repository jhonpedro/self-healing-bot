# How it works

The project has three parts:

1. A demo shop that anyone can break.
2. A browser bot that buys a T-shirt in that shop.
3. A repair loop where an AI agent fixes the bot when the shop changes under it.

```
visitor ──sabotage──▶ Worker (shop + KV) ──workflow_dispatch──▶ GitHub Actions: repair.yml
                           ▲                                        │
                           │ Playwright bot runs against the shop   │ bot fails → Claude Code edits bot/
                           └────────────────────────────────────────┘ → checks → PR (or issue)
```

## The shop (`site/`)

A single Cloudflare Worker serves the whole site. The shop's state is one
JSON document in Workers KV, under the key `shop-state` (`site/src/state.ts`):

- `buttons`: the four buttons of the flow (`addToCart`, `viewCart`,
  `checkout`, `confirm`), each with `id`, `className`, `text`, `tag`
  (`button`, `a` or `div`), `wrappers` (0 to 3 extra `div`s around it) and
  `hidden`.
- `order`: the order the buttons appear in the HTML.
- `version` and `lastChange`: shown in the sabotage panel.

### The page (`site/src/render.ts`)

The page has three parts:

- **A header** with three short steps that explain the demo.
- **The shop window**, styled like a browser tab with a title, an address bar
  and a store page. The tab and the address bar are decoration only
  (`aria-hidden`).
- **The side panels**:
  - **Bot health**: one status, worked out from the latest repair run in
    `site/src/health.ts`: working, broken, repairing, or waiting for a
    run. After you sabotage or reset the shop, the card shows "Starting a
    repair run…" until a run newer than your change appears. If dispatch is
    off, it says the 30 minute check will catch the change instead.
  - **Sabotage**: the menu. "Break it" and "Reset shop" show a spinner and
    stay disabled until the request finishes, so one click is one change.
  - **Activity since you opened this page**: runs, PRs and issues newer than
    the moment you opened the page in this tab. The page carries the
    server's time, so your computer's clock doesn't matter. The time is kept
    in `sessionStorage`, so it survives the reload after a sabotage.

`botHealth` and `sinceOpened` are plain functions with unit tests. The page
inlines their source, so the browser runs exactly the tested code.

The purchase has five screens: product, product with the T-shirt saved,
"Selected", "Shipping and card", and "Thank you!". Only the button for the
current step is visible, and it sits inside the screen. Every click moves to
the next screen, and the tab title and the URL path change with it. The
other buttons stay in the DOM, hidden with CSS, so sabotages still apply to
them. If a step's button has been removed, its place shows a warning.

The flow runs in the browser. Each rendered button gets a random token
(`data-n`) that changes on every request. A small script maps tokens to
steps, so the bot can't take a shortcut through them. Clicking out of order
shows "Not yet". The last step shows `Order #<number> confirmed`. That is
the text the bot checks for.

The screen copy deliberately avoids every word used on the buttons (cart,
bag, buy, pay, checkout, order, and so on). A repaired bot often finds a
button by its text, and a heading with the same word would make that
ambiguous. A unit test enforces this.

### Sabotages

The sabotage panel offers a fixed menu. Visitors can't type anything that
reaches the page or the repository.

| Mutation | Effect |
|---|---|
| `rename-id` | New random id from a word list |
| `rename-class` | New random class |
| `rename-text` | One of eight wordings for that button (e.g. "Checkout" → "Settle up") |
| `change-tag` | `button` ↔ `a href="#"` ↔ `div` (a `div` has no button role) |
| `wrap` | One more wrapper `div`, up to 3 |
| `remove` | The button is gone. The flow becomes impossible. |

A mutation always changes something. One that would change nothing (for
example wrapping a fourth time) returns HTTP 409. "Reset shop" restores the
default state.

### Worker routes (`site/src/worker.ts`)

| Route | What it does |
|---|---|
| `GET /` | The page |
| `GET /api/state` | The current state as JSON |
| `GET /api/activity` | The latest repair runs, plus the PRs and issues opened by the workflow. Cached in memory for 10 seconds per isolate. |
| `POST /api/sabotage` | Body `{"button": "...", "mutation": "..."}` with exactly those two keys. 400 if invalid, 409 if it would change nothing. Returns `{ state, dispatched, at }`, where `at` is the server time of the change. |
| `POST /api/reset` | Back to the default shop |

After every sabotage and every reset, the Worker calls the GitHub API to
start the repair workflow. It does this only when `GITHUB_DISPATCH_ENABLED`
is `"true"` and a `GITHUB_TOKEN` secret is set. The response says whether
the dispatch went through.

The activity feed lists only issues and PRs written by
`github-actions[bot]`. The repository is public, and anyone can open an
issue, so this keeps text from strangers off the page and away from the
agent. The 10 second cache exists because the Cache API does nothing on
`*.workers.dev`, and without it every open tab would spend the token's
rate limit.

## The bot (`bot/`)

`bot/checkout.spec.ts` is a Playwright test against `SHOP_URL`. It opens
`/`, clicks the four buttons and expects the status to read
`Order #<n> confirmed`. The first version uses `#id` selectors, which are
fragile on purpose, so the first sabotage breaks it. Each repair makes it
sturdier: role and text locators, wording alternatives, and so on.

Each action times out after 5 seconds, so a broken run fails fast.

The bot on `main` is the production bot. Merging a fix PR is the deploy.

## The repair loop (`.github/workflows/repair.yml`)

### Triggers

- A sabotage or a reset in the shop, through `workflow_dispatch` from the Worker.
- Every 30 minutes, on a cron.
- By hand, from the Actions tab or with `gh workflow run repair.yml`.

Only one repair runs at a time (concurrency group `repair`). GitHub keeps
at most one more run waiting behind it. Every run checks out the latest
`main`, not the commit it was triggered on. A run that waited behind
another one therefore starts from the bot the previous run just merged.

### Steps

1. **Run the bot.** If it passes, close any open `bot-broken` issue and stop.
2. **Gate.** On scheduled runs, if a `bot-broken` issue or a `bot-fix` PR is
   already open, skip the agent and fail the run. A known problem shouldn't
   cost tokens every 30 minutes. Dispatched and manual runs always go on.
3. **Prepare the evidence.** Save the live page HTML to `tmp/page.html`.
   The bot's output is already in `tmp/bot-output.txt`, and the trace and
   screenshot are in `test-results/`. Then delete `site/` and `docs/` from
   the checkout. The agent has to work from what the page shows, not from
   the shop's source, which lists every possible sabotage.
4. **Ask the agent.** Claude Code runs headless (`claude -p`) with the
   prompt in `scripts/repair-prompt.md`. Its tools are limited to
   reading, editing, searching and `npm run bot`. The Anthropic key exists
   only in this step.
5. **Keep only the bot change and check it.**
   - Save the agent's diff under `bot/` as a patch.
   - Reset the checkout to the commit, delete git hooks and re-apply only
     the patch.
   - Run two checks, read from the commit rather than from the working tree.
     `scripts/check-diff-scope.mjs` rejects changes outside `bot/`.
     `scripts/check-bot-integrity.mjs` rejects bots that cheat: page
     scripts (`evaluate`, init scripts), network interception, replacing
     the page content, navigating anywhere but `/`, synthetic events,
     skipped or soft tests, `data-n` or `#toolbar` selectors, or a changed
     final assertion.
   - A rejected change is reverted, and the reason is appended to the summary.
6. **Re-run the bot.**
7. **Outcome.**
   - If the bot passes and `bot/` changed, open a `bot-fix` PR on a branch
     `fix/run-<id>`, with the agent's summary as the body. Older open
     `bot-fix` PRs are closed as superseded. When the `AUTO_MERGE`
     repository variable is `true`, the PR is squash-merged right away.
   - If the bot passes and nothing changed, the shop was probably reset. Nothing to do.
   - If the bot still fails, open a `bot-broken` issue, or comment on the open
     one, and fail the run.
8. **Upload `test-results/`** as an artifact.

### Why the safety steps exist

The agent reads a page that strangers can change, so treat its output as
untrusted:

- **The GitHub token is never visible to the agent.** The checkout keeps no
  credentials, and the token exists only in the steps that call GitHub,
  after the agent's output has been cut down to `bot/`.
- **The agent can't edit the checks it is judged by.** Everything outside
  `bot/` is restored from the commit before the checks run, and the checks
  themselves are read from the commit.
- **The agent can't fake success.** The integrity check exists because the
  cheapest way to make a failing browser test pass is to stop testing the
  browser.

## Flags

| Flag | Where | Default | Effect |
|---|---|---|---|
| `GITHUB_DISPATCH_ENABLED` | Worker variable | `false` in `site/wrangler.toml` | Sabotage and reset start the repair workflow |
| `AUTO_MERGE` | GitHub repository variable | unset | `true` merges fix PRs as soon as they open |

[Operations](operations.md) explains how to flip them.
