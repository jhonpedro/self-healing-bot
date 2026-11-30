# Self-healing bot

A Playwright bot buys a T-shirt in a tiny demo shop. Anyone can sabotage the
shop live: rename a button's id, class or text, turn it into a link or a
plain `div`, wrap it in extra elements, or remove it. When the bot breaks,
an AI agent (Claude Code, running in GitHub Actions) works out what changed,
fixes the bot and opens a pull request. If the bot can't be fixed from the
page, the agent opens an issue instead.

Live demo: https://self-healing-bot.jhonpedro.com

> **The live demo is off right now.** The shop still loads and you can break
> it, but nothing reacts: the health check and repair workflows are disabled,
> sabotage doesn't trigger them, and fixes are not merged automatically.
> [docs/operations.md](docs/operations.md#turning-the-demo-on-and-off) explains how to turn it back on.

This project was vibe coded.

Documentation lives in [`docs/`](docs/README.md):
[how it works](docs/how-it-works.md), [operations](docs/operations.md),
[development](docs/development.md).

## License

MIT
