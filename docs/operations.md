# Operations

Commands in this file run from the repository root and assume `npx` is on
your PATH. Repository: `jhonpedro/self-healing-bot`.

## The live demo

- Shop: https://self-healing-bot.jhonpedro.com
- Repair runs: https://github.com/jhonpedro/self-healing-bot/actions/workflows/repair.yml
- KV namespace `SHOP`: `d2a853e17f404914ba6228562e1fabc1`

## Secrets

| Secret | Where | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | GitHub: Settings > Secrets and variables > Actions | The agent step of `repair.yml` |
| `REPORT_TOKEN` | Both: GitHub repository secret **and** Worker secret, same value | Workflows sending check reports to `POST /api/checks`. Without it, checks still run and repairs still happen, but the page shows no reports. |
| `GITHUB_TOKEN` | Cloudflare: Workers & Pages > `self-healing-bot` > Settings > Variables and Secrets (type Secret) | The Worker, to start the workflow and read the activity feed |

The Worker's `GITHUB_TOKEN` is a fine-grained personal access token. It
covers only this repository and has two permissions: **Actions: read and
write** and **Issues: read-only**. When it expires, dispatch and the
activity feed stop working without any error on the page.

The workflow doesn't need a token of its own. GitHub gives every run one
automatically, and the workflow uses it to push branches, open PRs and
issues, and merge.

Set secrets in the dashboards, not through a non-interactive terminal.
`wrangler secret put` without a TTY reads from stdin. With empty stdin it
silently stores an empty secret. Piping a file in works:

```sh
openssl rand -hex 32 > tmp/report-token
gh secret set REPORT_TOKEN --repo jhonpedro/self-healing-bot < tmp/report-token
npx wrangler secret put REPORT_TOKEN -c site/wrangler.toml < tmp/report-token
rm tmp/report-token
```

## Variables

| Variable | Where | Value |
|---|---|---|
| `SHOP_URL` | GitHub repository variable | The shop URL above |
| `AUTO_MERGE` | GitHub repository variable | `true` to merge fix PRs right away |
| `GITHUB_DISPATCH_ENABLED` | Worker variable | `"true"` to start a repair on every sabotage or reset |
| `GITHUB_REPO` | Worker variable, in `site/wrangler.toml` | `jhonpedro/self-healing-bot` |

The repository also needs one setting turned on: Settings > Actions >
General > "Allow GitHub Actions to create and approve pull requests".

## Turning the demo on and off

**Current state: off.** Since 2026-11-29, both workflows are disabled,
`GITHUB_DISPATCH_ENABLED` is `false` and `AUTO_MERGE` is `false`. To turn
the demo back on, do all three:

```sh
gh workflow enable health.yml --repo jhonpedro/self-healing-bot
gh workflow enable repair.yml --repo jhonpedro/self-healing-bot
npx wrangler deploy -c site/wrangler.toml --var GITHUB_DISPATCH_ENABLED:true
```

Then set `AUTO_MERGE` if you want fixes merged automatically, and remove the
"off" note from the README. To turn it off again, disable the two
workflows, run `npm run deploy` and set `AUTO_MERGE` to `false`.

A disabled workflow doesn't run at all: no 30 minute check, no dispatch
from the shop, no manual runs.

`site/wrangler.toml` keeps `GITHUB_DISPATCH_ENABLED = "false"`, and every
plain deploy resets the Worker to that value. To turn dispatch on, override
the variable in a single deploy:

```sh
npx wrangler deploy -c site/wrangler.toml --var GITHUB_DISPATCH_ENABLED:true
```

Turn dispatch off:

```sh
npm run deploy
```

Turn auto-merge on and off:

```sh
gh variable set AUTO_MERGE --body true --repo jhonpedro/self-healing-bot
gh variable set AUTO_MERGE --body false --repo jhonpedro/self-healing-bot
```

Check the current values:

```sh
gh variable list --repo jhonpedro/self-healing-bot
curl -s https://self-healing-bot.jhonpedro.com/api/state
```

The last command doesn't show the flag. To see it, sabotage the shop: the
response's `dispatched` field says whether a run was started.

With dispatch off, the 30 minute health check still catches breakage and
starts repairs. It just reacts later.

## Testing end to end

1. **Healthy shop, no agent.** Run `gh workflow run health.yml --repo
   jhonpedro/self-healing-bot`. The run should be green, and a passing check
   with a screenshot should appear in Bot health.
2. **Fixable sabotage.** Open the shop, pick `checkout` + `rename-id`, and
   press "Break it". With dispatch on, a `check: checkout: rename-id → ...`
   run starts within seconds. It reports "Step 3 of 4: button not found."
   with a screenshot, then starts a `repair: ...` run. Expect a `bot-fix`
   PR that changes only `bot/`, and a passing check "after the repair". With
   `AUTO_MERGE=true` the PR is merged right away.
3. **Harder sabotage.** Try `change-tag` (a `div` has no button role) or
   `rename-text` on a button the bot finds by its text.
4. **Impossible flow.** `remove` any button. Expect a failed run and a
   `bot-broken` issue. Press "Reset shop": the next run passes and closes
   the issue.

Each run uploads the bot's trace as an artifact (`health-<run id>` or `repair-<run id>`). Open it
with `npx playwright show-trace`.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Sabotage response has `"dispatched": false` | Dispatch is off, the Worker token is missing, empty or expired, or the token lacks Actions write |
| "Recent activity" stays on "Nothing yet." | The token can't read Actions or Issues, or no run has happened yet |
| A run fails at "Ask the agent" | `ANTHROPIC_API_KEY` is missing or out of credit |
| "Report the result to the shop" prints `HTTP 401` | `REPORT_TOKEN` is missing on one side, or the two values differ |
| No checks show up, but runs do | Same as above, or KV hasn't caught up yet (up to a minute) |
| A run fails at "Open a fix PR" with a permissions error | The "Allow GitHub Actions to create and approve pull requests" setting is off |
| A scheduled health check fails and says "Not starting another repair" | A `bot-fix` PR or a `bot-broken` issue is open. Merge or close it, or sabotage or reset the shop to trigger a dispatched run. |
| The bot fails locally against the live shop | `SHOP_URL` is unset or empty, so the bot targets `localhost:8787` |

## Costs

- **The scheduled health check.** It happens every 30 minutes and costs
  GitHub Actions minutes only. The agent runs only when the bot fails.
- **Each agent run.** It costs one headless Claude Code session (Sonnet),
  capped by the job's 20 minute timeout.
- **The Worker and KV.** They fit the Cloudflare free tier for demo traffic.
  KV allows one write per second to the same key, so a flood of sabotages
  can return errors.
