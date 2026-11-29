# Self-healing bot: design

Date: 2026-11-29
Status: draft, awaiting approval

## Intent

A public example repo that shows an AI agent keeping a browser bot alive. Visitors sabotage a demo shop live (rename a button, change its id, reorder buttons). The bot breaks, the agent figures out why, fixes the bot and opens a pull request. In the most permissive mode the fix is merged right away. A visitor should be able to watch their own sabotage turn into a PR, live.

It is a demo of an idea the owner wants for a real project where bots perform multi-step actions on websites.

## Goals

- A visitor breaks the shop and, minutes later, sees a PR fixing the bot (and, if enabled, the merge).
- Everything visible: the shop links to the live GitHub Actions run and to the PRs/issues.
- Minimal moving parts. Shortcuts are fine and are listed below.

## Non-goals

- Production-grade abuse protection, real-time log streaming, a separate deploy pipeline.
- Fixing the shop itself. The agent only ever changes the bot.

## Anti-goals

- A visitor being able to get arbitrary text or code into the repo or into production.
- The agent inventing a hack when the flow is truly impossible (e.g. a button removed). It must open an issue instead.

## Constraints

- Everything in the repo is in English, including the shop UI.
- The README must say the project was vibe coded.
- Public GitHub repo.
- One agent run at a time.

## Approaches considered

1. **Agent in GitHub Actions, shop and production bot on a server** (Fly.io or Cloudflare Workers + Durable Objects + Browser Run). Real deploy step, real-time log. Rejected by the owner as too complex.
2. **Agent on the shop's server.** Faster start, but the internet-facing box would hold a repo write token. Rejected.
3. **Minimal (chosen):** one Cloudflare Worker + KV for the shop; bot and agent both run in GitHub Actions; the bot on `main` is "production".

## Design

Four parts:

```
site/worker.js                 Cloudflare Worker + KV: shop, sabotage panel, state API
bot/checkout.spec.ts           Playwright bot (TypeScript)
.github/workflows/repair.yml   runs the bot; on failure runs the agent
README.md                      includes "This project was vibe coded."
```

### Shop (Worker + KV)

- A fake store with a 4-step flow: Add to cart, View cart, Checkout, Confirm order. Success is a page showing "Order #N confirmed".
- The rendering of each button (id, class, text, tag/role, order, wrapper element) comes from a small JSON in KV. The shop is global: every visitor and the bot see the same state.
- Sabotage panel: pick a button, pick a mutation from a **fixed menu**. Rename text picks from a fixed word list; no free text anywhere. The Worker validates and rejects anything else.
- Mutations include text and role changes, so even well-written selectors (`getByRole` with a name) can break and the demo keeps working after the bot is fixed once.
- A "Reset shop" action restores the default JSON.
- Recent activity panel: lists the latest workflow runs, PRs and issues using the public GitHub API from the browser (polled every few seconds), each linking to GitHub. The live view is GitHub Actions itself.

### Trigger

- After each accepted sabotage, the Worker calls GitHub `workflow_dispatch` on `repair.yml`, **only if `GITHUB_DISPATCH_ENABLED` is `true`** (Worker variable, default `false`).
- The Worker's GitHub token is fine-grained, scoped to this repo, with only Actions read/write. It cannot push code.
- `repair.yml` also runs on a cron and can be run manually.

### Repair workflow

- `concurrency` group with `cancel-in-progress: false`: one run at a time, later triggers queue (GitHub keeps at most one pending).
- Steps:
  1. Run the bot against the live shop. Pass: stop.
  2. Fail: run Claude Code with the failure output, the Playwright trace/screenshot and the current page HTML. It may only edit files under `bot/`.
  3. Run the bot again.
  4. Pass: open a PR. If the repo variable `AUTO_MERGE` is `true`, merge it immediately.
  5. Still failing or agent gives up: open an issue describing what changed in the shop and why it can't be fixed from the bot.
- A check fails the run if the agent's diff touches anything outside `bot/`.

### Flags

| Flag | Where | Default | Effect |
|---|---|---|---|
| `GITHUB_DISPATCH_ENABLED` | Worker variable | `false` | Sabotage triggers the repair workflow |
| `AUTO_MERGE` | GitHub repo variable | `false` | Fix PRs are merged right after creation |

## Shortcuts (accepted)

- No separate deploy: the bot on `main` is the production bot, so merge = deploy.
- No real-time log: the shop shows GitHub data polled every few seconds; real time is the Actions page.
- No sabotage rate limit: the one-run-at-a-time rule caps the cost.

## Left to the builder

- Exact sabotage menu and word list.
- How Claude Code is invoked in Actions (official action vs. CLI) and which model.
- Shop styling.
- Repo name (working name: `self-healing-bot`).
