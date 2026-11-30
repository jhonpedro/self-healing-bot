# Self-healing bot

A Playwright bot buys a T-shirt in a tiny demo shop. Anyone can sabotage the
shop live: rename a button's id, class or text, turn it into a link or a
plain `div`, wrap it in extra elements or remove it. Like a real shop, each
step shows a new screen with only the next button on it.
When the bot breaks, an AI agent (Claude Code, running in GitHub Actions)
figures out what changed, fixes the bot and opens a pull request. If the
bot can't be fixed from the page, it opens an issue instead.

This project was vibe coded.

## How it works

1. **Shop** (`site/`): one Cloudflare Worker renders the shop from a small
   JSON state kept in Workers KV. The sabotage panel only offers a fixed menu
   of changes; nothing a visitor types reaches the page or the repo.
2. **Trigger**: each sabotage calls `workflow_dispatch` on the repair
   workflow (when `GITHUB_DISPATCH_ENABLED` is on). The workflow also runs
   every 30 minutes and can be run by hand.
3. **Repair** (`.github/workflows/repair.yml`): run the bot. If it fails,
   give Claude Code the failure output, the trace and the current page HTML,
   and let it edit `bot/` only. A script rejects any change outside `bot/`.
   Run the bot again.
4. **Outcome**: if the bot passes, open a PR (and merge it when `AUTO_MERGE`
   is on). The bot on `main` is the production bot, so merging is the
   deploy. If it still fails, open (or comment on) a `bot-broken` issue.

One repair runs at a time. The shop's "Recent activity" panel lists the
latest runs, PRs and issues, and links to the live Actions run.

## Flags

| Flag | Where | Default | Effect |
|---|---|---|---|
| `GITHUB_DISPATCH_ENABLED` | Worker variable (`site/wrangler.toml` or the Cloudflare dashboard) | `false` | Sabotage triggers the repair workflow |
| `AUTO_MERGE` | GitHub repository variable | unset | `true` merges fix PRs right after they are opened |

## Local development

Requires Node 22+.

```sh
npm install
npx playwright install chromium
npm run dev          # shop on http://localhost:8787
npm run bot          # run the bot against SHOP_URL (default: localhost:8787)
npm test             # unit tests
```

Break the local shop from the page, or with:

```sh
curl -X POST localhost:8787/api/sabotage -H 'content-type: application/json' \
  -d '{"button":"checkout","mutation":"rename-id"}'
curl -X POST localhost:8787/api/reset
```

## Deploying your own

1. `npx wrangler kv namespace create SHOP` and put the id in `site/wrangler.toml`.
2. Set `GITHUB_REPO` in `site/wrangler.toml` and run `npm run deploy`.
3. Create a fine-grained GitHub token for this repository only, with
   **Actions: read and write** and **Issues: read-only**, then `npx wrangler secret put GITHUB_TOKEN -c site/wrangler.toml`.
4. In the repository settings:
   - secret `ANTHROPIC_API_KEY`
   - variable `SHOP_URL` (the Worker's URL)
   - Actions > General > Workflow permissions: allow GitHub Actions to create pull requests
5. Flip `GITHUB_DISPATCH_ENABLED` to `"true"` when you are ready, and set
   `AUTO_MERGE` to `true` if you want fixes merged automatically.

## License

MIT
