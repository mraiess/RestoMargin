# Development guide

[Back to RestoMargin](../README.md) · [Setup and tests](walkthrough.md) · [Product decisions](decisions.md)

## Project map

- `src/sale.ts`, `src/checkout.ts`, `src/actions.ts`, `src/shift.ts` and `src/drawer.ts` handle centimes, stock, retry identity, sensitive actions and reconciliation.
- `src/store.ts` applies versioned SQL from `src/migrations/`. The transaction covers ticket, stock, cash and audit writes. Cancellation records an event. Refunds move cash separately and leave stock unchanged.
- `src/api.ts` and `src/http.ts` serve the web files and tenant-scoped API. The shared cashier UI supports checkout, fixed discounts and optional kitchen slips. The account website also supports linked actions.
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
