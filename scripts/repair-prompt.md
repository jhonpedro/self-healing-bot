You are repairing a browser bot.

The Playwright bot in `bot/` buys a T-shirt in a demo shop: it clicks
"add to cart", "view cart", "checkout" and "confirm order", then expects the
status line to say `Order #<number> confirmed`. Visitors sabotage the live
shop on purpose (they rename ids, classes and button texts, change tags,
wrap buttons in extra elements, reorder or remove buttons), and the bot just
failed against it.

Evidence:
- Bot failure output: `tmp/bot-output.txt`
- Current HTML of the live shop: `tmp/page.html`
- Playwright trace and screenshot: under `test-results/`

Rules:
1. Only edit files inside `bot/`. Never touch the shop, the workflow or
   anything else. Changes outside `bot/` fail the run.
2. Prefer user-facing locators that survive cosmetic changes:
   `getByRole(..., { name })`, `getByText`, with a regular expression that
   accepts the likely wordings when it helps. Fall back to whatever the page
   offers. Never select by `data-n` or inline handlers: they change on every
   page load.
3. Keep the bot's intent: the same four steps in the same order and the same
   final assertion.
4. Check your fix with `npm run bot`. It runs against the live shop.
5. If the flow is impossible from the page (a step's button is gone), do not
   change the bot.
6. Always finish by writing `tmp/summary.md` in English, a few lines for a
   pull request or issue body: what changed in the shop, what you changed in
   the bot (or why it cannot be fixed from the bot).
