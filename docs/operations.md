# Operations

Commands in this file run from the repository root and assume `npx` is on
your PATH. Repository: `jhonpedro/self-healing-bot`.

## The live demo

- Shop: https://self-healing-bot.ipo-promos.workers.dev
- Repair runs: https://github.com/jhonpedro/self-healing-bot/actions/workflows/repair.yml
- KV namespace `SHOP`: `d2a853e17f404914ba6228562e1fabc1`

## Secrets

| Secret | Where | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | GitHub: Settings > Secrets and variables > Actions | The agent step of `repair.yml` |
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
silently stores an empty secret.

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
curl -s https://self-healing-bot.ipo-promos.workers.dev/api/state
```

The last command doesn't show the flag. To see it, sabotage the shop: the
response's `dispatched` field says whether a run was started.

With dispatch off, the 30 minute cron still repairs the bot. It just
reacts later.

## Testing end to end

1. **Healthy shop, no agent.** Run `gh workflow run repair.yml --repo
   jhonpedro/self-healing-bot`. The run should be green after "Run the bot",
   and the agent steps should be skipped.
2. **Fixable sabotage.** Open the shop, pick `checkout` + `rename-id`, and
   press "Break it". With dispatch on, a run named `repair: checkout:
   rename-id → ...` starts within seconds and shows up under "Recent
   activity". Expect a `bot-fix` PR that changes only `bot/`. With
   `AUTO_MERGE=true` it is merged right away.
3. **Harder sabotage.** Try `change-tag` (a `div` has no button role) or
   `rename-text` on a button the bot finds by its text.
4. **Impossible flow.** `remove` any button. Expect a failed run and a
   `bot-broken` issue. Press "Reset shop": the next run passes and closes
   the issue.

Each run uploads the bot's trace as an artifact (`repair-<run id>`). Open it
with `npx playwright show-trace`.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Sabotage response has `"dispatched": false` | Dispatch is off, the Worker token is missing, empty or expired, or the token lacks Actions write |
| "Recent activity" stays on "Nothing yet." | The token can't read Actions or Issues, or no run has happened yet |
| A run fails at "Ask the agent" | `ANTHROPIC_API_KEY` is missing or out of credit |
| A run fails at "Open a fix PR" with a permissions error | The "Allow GitHub Actions to create and approve pull requests" setting is off |
| A scheduled run fails with "Skipping the agent" | A `bot-fix` PR or a `bot-broken` issue is open. Merge or close it, or sabotage or reset the shop to trigger a dispatched run. |
| The bot fails locally against the live shop | `SHOP_URL` is unset or empty, so the bot targets `localhost:8787` |

## Costs

- **The scheduled run.** It happens every 30 minutes and costs GitHub
  Actions minutes only. The agent runs only when the bot fails.
- **Each agent run.** It costs one headless Claude Code session (Sonnet),
  capped by the job's 20 minute timeout.
- **The Worker and KV.** They fit the Cloudflare free tier for demo traffic.
  KV allows one write per second to the same key, so a flood of sabotages
  can return errors.
