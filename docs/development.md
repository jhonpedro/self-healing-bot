# Development

Requires Node 22 or newer.

```sh
npm install
npx playwright install chromium
npm run dev          # the shop on http://localhost:8787, with a local KV
npm run bot          # the bot against SHOP_URL (default http://localhost:8787)
npm test             # unit tests (Vitest)
npm run typecheck    # tsc --noEmit
```

To try check reports locally, put `REPORT_TOKEN=<anything>` in
`site/.dev.vars` (git-ignored) and restart `npm run dev`. Then run the
health check and send its report:

```sh
npx playwright test -c scripts/health.config.ts
SHOP_URL=http://localhost:8787 REPORT_TOKEN=<anything> \
  RUN_URL=https://github.com/jhonpedro/self-healing-bot/actions/runs/1 \
  node scripts/report-check.mjs check health-1
```

To break the local shop without the page:

```sh
curl -X POST localhost:8787/api/sabotage -H 'content-type: application/json' \
  -d '{"button":"checkout","mutation":"rename-id"}'
curl -X POST localhost:8787/api/reset
```

To run the agent locally the way the workflow does, start from a broken
shop. First save the evidence: the bot's output in `tmp/bot-output.txt` and
the page HTML in `tmp/page.html`. Then run `claude -p "$(cat
scripts/repair-prompt.md)"` with the same `--allowedTools` as in
`repair.yml`. Revert `bot/` afterwards if you don't want to keep the result.

## Layout

| Path | What it is |
|---|---|
| `site/src/state.ts` | The shop state, the sabotage menu and `applyMutation` |
| `site/src/render.ts` | The HTML page: header, shop window, screens, health, sabotage and activity panels |
| `site/src/health.ts` | Pure functions the page inlines: bot health from runs and check reports, and the "since you opened" filter |
| `site/src/checks.ts` | Check reports: receive, list, serve screenshots |
| `site/src/github.ts` | Workflow dispatch and the activity feed |
| `site/src/worker.ts` | Routes and the activity cache |
| `site/test/` | Unit tests for the above, with a fake KV in `helpers.ts` |
| `site/wrangler.toml` | Worker config: KV binding and variables |
| `bot/` | The Playwright bot and its config. This is the only folder the agent may change. |
| `scripts/health.config.ts` | Playwright config used to judge the bot: screenshot and JSON report always on |
| `scripts/report-check.mjs` | Summarizes the JSON report and posts it to the shop |
| `scripts/repair-prompt.md` | The agent's instructions |
| `scripts/check-diff-scope.mjs` | Rejects agent changes outside `bot/` |
| `scripts/check-bot-integrity.mjs` | Rejects bots that cheat instead of finding the buttons |
| `.github/workflows/health.yml` | The health check: run the bot, report, start a repair if broken |
| `.github/workflows/repair.yml` | The repair loop |
| `docs/` | All documentation |

## Conventions

- **Everything in the repository is in English.**
- **No comments in code.** Explanations belong in `docs/`.
- **Screen copy must not reuse button wordings.** A unit test checks the
  screens, titles, URL paths and status messages against a list of button
  words.
- **Keep the integrity check and the prompt in sync.** When you change what
  the integrity check rejects, update the list in
  `scripts/repair-prompt.md` too, so the agent knows the rules.
- **Keep the bot's ids, `#status` and the final assertion as they are.**
  The first bot depends on the default ids. The integrity check requires
  the exact final assertion, and the agent is told to keep it.
