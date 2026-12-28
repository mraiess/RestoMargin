# Development guide

[Back to RestoMargin](../README.md) · [Setup and tests](walkthrough.md) · [Product decisions](decisions.md)

## Project map

- `src/sale.ts`, `src/checkout.ts`, `src/actions.ts`, `src/shift.ts` and `src/drawer.ts` handle centimes, stock, retry identity, sensitive actions and reconciliation.
- `src/store.ts` applies versioned SQL from `src/migrations/`. The transaction covers ticket, stock, cash and audit writes. Cancellation records an event. Refunds move cash separately and leave stock unchanged.
- `src/api.ts` and `src/http.ts` serve the web files and tenant-scoped API. The shared cashier UI supports checkout, fixed discounts and optional kitchen slips. The account website also supports linked actions.
- `src/orders.ts` stores open orders by restaurant and cashier. Migration 014 separates the restaurant order number from the full ticket reference. Saving a draft has no stock or cash effect. Checkout verifies its version and removes it in the sale transaction.
- `src/kitchen.ts` creates the fulfillment record inside checkout, validates versioned changes and authorizes limited screens. `web/screens.mjs` and `web/board.mjs` handle screen handoff and polling. Tracking and display keys travel in URL fragments and subsequent authorization headers. They stay outside the remote reporting stream.
- `src/combos.ts` expands meals for stock and preparation. `src/waste.ts` logs cost and quantity separately from cash. `src/comparison.ts` handles grants and day totals. `web/performance.mjs` calculates rush timings and price scenarios.
- `src/ingredients.ts` and migration 018 support shared counts, usage and capacity. The debit runs inside checkout after combo expansion. `src/preferences.ts` scopes versioned branding and pairing rules per restaurant. `web/inventory.mjs` and `web/customize.mjs` provide the manager controls.
- `src/counter.ts` validates the visible draft and estimates queue timing. The counter uses a limited display token. A cashier publishes a versioned draft via `/api/mirror`. Customer acknowledgement uses `/api/board` and cannot call checkout. Forecasts saved at payment support the manager’s timing review.
- `web/insight.mjs`, `web/promotion.mjs` and `web/replay.mjs` analyze owner data, with event times from `src/report.ts`. See [restaurant tools](restaurant-tools.md) for the calculations and limitations.
- `src/monitor.ts` serves super admin metadata. `scripts/snapshot.ts` uses `src/backup.ts` to record backup evidence outside the source database.
- `src/calendar.ts` supplies local timestamps for journal entries and sales. `web/analytics.mjs` groups the records into Casablanca hours or days and ranks dishes using cost snapshots. `web/export.mjs` filters and exports the matching receipts.
- `web/app.mjs` handles the menu, open orders and payment retries. `web/operations.mjs` generates receipt codes and reads images in the browser. `web/language.mjs` manages French and English labels and the theme.
- `src/plans.ts` and `scripts/plans.ts` manage the provisioning ledger independently of restaurant cash.
- `src/cash.ts` checks the dated owner journal against signed cash postings and saves observations in the changes ledger. `web/cash.mjs` handles count differences and retries.
- `src/sync.ts` copies immutable records to a local reporting replica. `src/report.ts` checks cash against discounted sales less refunds and subtracts purchase cost to compute gross margin.
- `scripts/serve.ts` starts the account website. `src/workspace.ts`, `src/accounts.ts` and `src/catalog.ts` manage restaurant access, products and stock. `web/site.mjs` connects the views to the API.
- `scripts/start.ts` starts the seeded local demo. `scripts/demo.ts` exercises the terminal calculation. Tests live in `test/`. `scripts/progress.mjs` reads the task board.

## Continue in Codex

Open the whole folder as a project so Codex can read [AGENTS.md](../AGENTS.md). Give it this instruction.

> Read README.md and AGENTS.md. Run npm run progress, claim the first ready task in TODO.md and implement it with tests. Maintain the backlog and PROGRESS.md yourself, including evidence and the next action. Use my latest answers, defer unanswered questions until they affect the work and keep going on independent tasks. Finish with npm run check and report what actually works.

[Task board](../TODO.md) · [Session history](../PROGRESS.md) · [Original brainstorming brief](original-brief.md)

The task board is the only source of task status. The progress command reads it live. Codex maintains these files during active sessions. The board uses no paid AI API or external task service.
