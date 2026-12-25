# RestoMargin

[Documentation](docs/README.md) · [Operations](docs/operations.md) · [Printable pilot sheets](docs/fiche-pilote.pdf)

Cost and caisse management for snacks and fast food restaurants. The owner wants a detailed view of what happened during service, including information they might otherwise miss. The first example tracks a cash sale from price and cost through change and remaining units.

[Explore all 17 interface screenshots](docs/interfaces.md) · [Set up a restaurant](docs/interfaces.md#platform) · [Take a payment](docs/interfaces.md#checkout) · [Refund a ticket](docs/interfaces.md#refunds)

| Owner dashboard | Cashier checkout |
|---|---|
| [![Sales and gross margin](docs/screenshots/overview.png)](docs/interfaces.md#management) | [![Takeaway ticket and change](docs/screenshots/checkout.png)](docs/interfaces.md#checkout) |

## Start here

Use Node.js 24 or later and npm. Run these commands in the project root. The server uses Node HTTP and SQLite with optional Nodemailer delivery. Chart.js, Manrope and Lucide are served locally. Development checks use TypeScript, Oxlint, DOM tests, axe-core and Chromium. Install tar, OpenSSL, Chromium and Poppler (pdftotext) for the build and integration suite.

```sh
npm ci
npm run progress
npm run check
npm start
```

The separate terminal demo (`npm run demo`) resets each run. It sells two tacos for 70 MAD, returns 30 MAD from 100, shows 41 MAD gross margin before other expenses and blocks the next sale.

### First pilot

Use the [two-page French operator exercise](docs/pilot.html) with a fresh test restaurant and a separate cashier account. Print it single-sided. Keep the second page with the administrator. The disposable demos are separate restaurants.

- **Ordering** · Choose **Sur place** or **À emporter** before payment. Add extras as normal catalogue products. In **Suppléments et consignes** tick the items that are extras. Their normal prices, costs and stock apply once. Exclusions and kitchen notes are ticket-wide instructions with no price adjustment. Use anonymous instructions only.
- **Service de caisse** · Enter the opening float before the first sale, or the first new cash operation starts a zero-float service automatically. A cashier records an expense with a positive amount and reason. The end count is blind. Review a discrepancy under **Caisse → Services de caisse** as an administrator before reopening. [Cash and recovery steps](docs/operations.md#shift-closure).
- **Formule** · **Paramètres** shows the active product and staff limits. The super admin or trusted local operator can [assign a pilot tier](docs/operations.md#pilot-plans). No support account or live billing.
- **Clients** · Install the website through the browser on a trusted device. The first pilot targets Linux x64 Chromium and an emulated Pixel 7 touch browser, selected under the founder’s delegated choice of devices. A real phone still needs a field check. Sales require the local service. [Offline package](docs/operations.md#build-and-run).

### Restaurant website

The default website runs on [port 3200](http://127.0.0.1:3200). If that port is occupied, use `RM_PORT=3201 npm start` and open [port 3201](http://127.0.0.1:3201). Choose **Démo caisse** to try checkout immediately or **Démo gestion** to explore the dashboard and role selector. Each demo is temporary and isolated. Only the super admin creates persistent restaurants. See [operations and deployment](docs/operations.md) for Docker, HTTPS, backup, account mail and owner reporting. This local development site stores each restaurant’s data in tenant-scoped rows in `restaurants.sqlite`. It starts empty and is separate from the seeded demo. Use synthetic data and test passwords only.

1. Sign in as super admin. Under **Nouveau restaurant**, enter the restaurant, owner name, unique email and password of at least 12 characters. Click **Créer le compte administrateur**. Sign out and sign in as the owner. See [first installation](docs/operations.md#platform-administration).
2. Under **Produits**, create T01, Tacos poulet, category Tacos, sale price 35 MAD, purchase cost 14.50 MAD and three units. Enter an opening stock reason. Price or stock edits require a reason. If another sale changes the product, refresh and reopen the editor.
3. Under **Équipe**, choose **Caissier** (the default), enter a name, a different email and a test password, then select **Créer l’accès**. Sign out and use **Connexion** with those credentials. Checkout opens immediately. Select the product twice, enter 100 MAD and click **Encaisser**. Expect 30 MAD change. Fixed discounts require a reason. The drawer action records an event only. Cancellation and refund are separate and neither returns units to stock.
4. Sign back in as the owner. With no refunds or discounts, expect 70 MAD sales, 29 MAD purchase cost, 41 MAD gross margin and one unit left. **Stock** links a sale to its ticket. **Tickets** filters by sale date in Africa/Casablanca, product, reference or cashier and exports whole tickets as CSV. A product match includes the entire basket, including later refunds against the original sale date.
5. Under **Paramètres**, rename the restaurant or revoke another owner session. Use **Équipe** to suspend or reactivate an employee. A session lasts up to eight hours. A page reload requires signing back in. Restarting the process clears all sessions. Password recovery and verification links require optional mail configuration. Browser tests use an isolated local SMTPS server. A production mail provider has not been configured.

**Ticket references** · New browser tickets use a single-line code such as `RM-ABCD-EFGH-JKLM-NPQR`. For corrections and owner search type the complete code including RM, with or without hyphens, in either case. Existing identifiers are unchanged. After payment choose **Copier la référence** or **Annulation ou remboursement…**. The shortcut opens the form with the full reference and waits for confirmation. Use **Choisir un ticket récent de cette session** for the last five confirmed sales in this tab. For older tickets, an administrator can use **Tickets → Voir le ticket → Copier la référence**. If clipboard access is denied, copy the selected text manually. See [website diagnostics](docs/diagnostics.md) and [operator checks](docs/operations.md).

**Owner cash review** · Open **Caisse**, select a Casablanca date and enter the opening float and the physical count. For a 70 MAD sale, 5 MAD float and 73.50 MAD counted, expect a 1.50 MAD shortage. Add a short note for any difference. **Enregistrer le contrôle** saves a dated observation without closing the till or posting an adjustment. Refresh to see later activity. Use **Voir le ticket** to investigate individual movements. A refund reduces this journal on its actual payout date, even when the ticket belongs to another day. Expenses also reduce the journal on their payout date. The shift history separately records openings, closures and reviews across midnight. See the [review steps](docs/operations.md#review-cash).

For manual kitchen slips append `?kitchen=1` to the website URL. Optional printing never triggers a sale. Use one active till. Unresolved checkouts and sensitive actions can store their request details, including reasons, kitchen instructions and unresolved shift actions, in this browser until retried. Keep reasons free of personal data. Do not clear site storage while a payment or refund is uncertain.

The owner view checks for changes every 15 seconds. Its charts use 7, 30 or 90 Casablanca calendar days. A local till can continue selling when the optional remote HTTPS receiver is disconnected. The browser still requires its local Node service. The public interface can be installed through compatible browsers. Production hosting and hardware acceptance remain outstanding. Billing is disabled. Owner sign-in still loads full ticket and stock histories. Remote reporting replays long outages in bounded pages, marks interim totals as partial and retains the last complete synchronization time. Upgrade the till and receiver together.

### Seeded local demo


Use synthetic data only. Never process real sales with this prototype.

1. Run `npm run demo:web` and open [the till](http://127.0.0.1:3100). Enter the process key printed in that terminal. Use one browser tab for the till.
2. Search for T01, tap it twice and enter 100 MAD. Select **Encaisser**. A fresh demo shows 30 MAD change and both units sold. Menu and tickets persist in `demo.sqlite`. A new process generates a new session key.
3. Run `npm start -- --owner` in a second terminal and open [the owner view](http://127.0.0.1:3101) with its separate key. This read-only view uses `owner.sqlite`. The owner process copies committed records every five seconds and the page polls every five seconds. Reports cover all recorded tickets. The monitor displays its last synchronization in Casablanca time.
4. To exercise the local queue, stop the owner process, complete another cash sale and check the pending indicator. Restart the owner process and use its new key. The owner copy should catch up and the pending indicator clear. Both processes use local files on the same host. The separate HTTPS receiver has an automated outage drill on loopback. A field network still needs verification.
5. For an uncertain checkout, retry the same ticket. The browser saves the outstanding order, including any discount, by database, tenant and operator. Reopen the same browser profile and sign in to recover it. Do not clear site data while a ticket is unresolved. The API rejects changes to the basket, tender or discount on replay.

Optional kitchen slips are off by default. Open [the till with manual printing](http://127.0.0.1:3100/?kitchen=1) to show a print button after checkout. It opens the browser print dialog for the latest confirmed ticket until the next payment attempt or reload. Repeat attempts are marked COPIE because the browser cannot confirm paper output. Hardware and routing remain unverified.

`npm run check` runs strict TypeScript checks, lint, Node tests including DOM and HTTP streams, board validation and a runtime archive build. `npm run verify` adds browser checks and the packaged HTTPS restore drill. `npm run print:check` separately exercises an isolated CUPS software printer. `npm run browser` separately tests phone and desktop widths against the application handler in Chromium. Set `CHROMIUM` to the executable path if it differs from `/usr/bin/chromium`. A real browser and socket-capable environment are required for release verification.

This is a single-till engineering prototype. The SQLite files contain sensitive information. Keep them on a trusted development machine. Local process keys do not provide production account management or OS-level isolation. There is no public deployment, payment processor, physical drawer or printer integration. Node 24.1 labels SQLite and TypeScript execution experimental.

## Continue in Codex

Open the whole folder as a project so Codex can read [AGENTS.md](AGENTS.md). Give it this instruction.

> Read README.md and AGENTS.md. Run npm run progress, claim the first ready task in TODO.md and implement it with tests. Maintain the backlog and PROGRESS.md yourself, including evidence and the next action. Use my latest answers, defer unanswered questions until they affect the work and keep going on independent tasks. Finish with npm run check and report what actually works.

[Task board](TODO.md) · [Session history](PROGRESS.md) · [Original brainstorming brief](docs/original-brief.md)

The task board is the only source of task status. The progress command reads it live. Codex maintains these files during active sessions. The board uses no paid AI API or external task service.

## Confirmed decisions from Mohamed

| ID | Choice | Product requirement |
|---|---|---|
| Q1 | A | Serve snacks and fast food first. |
| Q2 | D | Deliver desktop, web and mobile experiences. Installable web clients approved for the first pilot. |
| Q3 | B | Keep the caisse usable offline and synchronize automatically when reconnected. |
| Q4 | Optional · 2026-12-25 | Thermal kitchen printing is optional. Checkout and the pilot can proceed without a printer. Model and connection remain open. |
| Q5 | Yes | Owner can monitor remotely in real time when connected. Show last synchronization during outages. |
| Q6 | See below | Apply the cashier permissions exactly as recorded. |
| Q7 | A | Basic purchase cost and selling price. Gross margin is sales less purchase cost. Other operating expenses remain separate. |
| Q8 | A | Block a sale when tracked stock is insufficient. No negative-stock override. |
| Q9 | E | Multiple subscription tiers. Pilot quotas are configurable. Commercial entitlements and prices remain open. |
| Q10 | Founder goal | Cover the operator's daily needs and surface useful details they might never think to request. Validate with a pilot. |

### Platform access · 2026-12-25

The founder requires exclusive restaurant creation by the platform super admin. Public registration is closed. The shared login routes the super admin to **Gestion des restaurants**, the owner to restaurant management and the cashier to checkout. The super admin can manage each restaurant, set plan limits, suspend and restore restaurant access. **Gérer** records an audited visit under a dedicated platform identity. **Plateforme** returns to the restaurant list. Restaurant administrators manage only their own team.

### Q16 · Employee access · 2026-12-25

The administrator chooses the role when creating an employee account. Employees assigned to the caisse go directly to checkout after signing in. The two existing permission sets are **Caissier** and **Administrateur**. An administrator has the same restaurant management access as the owner, including revenue, costs and team administration. The primary owner and the current session’s account cannot be suspended from Équipe. Suspending another employee revokes their sessions. Only the super admin can register a new restaurant and its primary owner. Employees use **Connexion**, never a public role selector. The pilot retains these roles and excludes workforce scheduling, payroll and performance tracking.

### Q6 · Cashier permissions

| Action | Cashier |
|---|---|
| Cancel order | Allowed |
| Refund | Allowed |
| Apply discount | Allowed |
| Open cash drawer | Allowed |
| Edit product price | Denied |
| Consult daily revenue | Denied |

On 2026-12-25 the founder requested easy copying and reuse of ticket references for cancellation or refund. Keep sale totals visible on the ticket. Protect daily revenue and costs in server responses, exports, local caches and reports. Record sensitive actions with operator, time, reason and ticket reference where applicable. Additional approval thresholds are suggestions pending a decision.

### Approved pilot · 2026-12-25

Mohamed approved the following scope for the first pilot. This supersedes earlier open choices for this pilot only.

- Q12–14 and Q19 · Cashier enters dine-in or takeaway, paid before preparation. Include extras, exclusions and notes.
- Q15 and Q17 · Blind cashier count. An administrator reviews differences. Till expenses require an amount and a reason.
- Q11, Q16 and Q20–23 · Simple product costing, existing roles, anonymous orders, one restaurant site, French, MAD and no supplier module.
- Q18 · One optional kitchen slip. No printer is required for the pilot.
- Q2, Q9 and Q24 · Installable web clients. Configurable plans with no live billing. No support access to restaurant records. No commercial prices approved.

## Working assumptions and boundaries

- Use MAD integer centimes in the demo and count sellable product units. This implements Q7 and Q8 together. Tracking shared chicken across several dishes would require ingredient quantities. No recipe mode has been approved.
- Prototype one till first. Two disconnected tills cannot both guarantee exclusive use of the last unit without coordination or separate stock allocations. Resolve Q25 before committing to offline multi-till architecture.
- Use French, Africa/Casablanca and a single site for this pilot. The installable browser clients share the Node and SQLite service. Hardware and production hosting remain separate decisions.
- The original brief is a historical idea list. This README governs scope. In particular, ignore the older negative-stock override, mandatory advanced recipe work and upfront interview. Keep unapproved modules out of the active build.
- Candidate pilot measure for Q10 is the time needed to reconcile a shift and explain discrepancies. Measure the current process before setting a target or claiming savings.

## Original interview options · Q11–Q25

See the approved pilot above for current answers. Q25 and expansion beyond that scope remain open.

| ID | Decision area | Options |
|---|---|---|
| Q11 | Expand beyond basic costs? | A simple only, B ingredient recipes, C both modes. Keep Q7 for now. |
| Q12 | Who enters orders? | A cashier, B add mobile waiters, C add table QR, D add online store, E by plan |
| Q13 | Payment time | A before prep, B after, C by order type, D owner setting |
| Q14 | Channels, select several | A dine-in, B takeaway, C internal delivery, D external delivery, E scheduled, F telephone, G pickup |
| Q15 | Drawer closure | A expected shown, B blind, C manager only, D count then manager review of differences |
| Q16 | Further staff scope | A existing roles only, B add shifts, C add attendance and pay, D add performance |
| Q17 | Till expenses | A unrestricted, B reason and amount, C optional receipt as well, D manager approval |
| Q18 | Thermal routing if enabled | A one slip, B by station, C configurable |
| Q19 | Customization | Extras, exclusions, sauces, portions, combos, notes and offers. Choose supported rules. |
| Q20 | Customers | A anonymous, B contact details, C history and loyalty, D debt and promotions too |
| Q21 | Multiple branches | Shared account, comparisons, stock transfers, local managers, pricing and consolidated reporting |
| Q22 | Localization | French, Arabic RTL, English, Spanish, MAD or other currency, themes |
| Q23 | Suppliers | Balances, payments, reminders, comparisons, invoices and cost alerts |
| Q24 | Plans | Prior examples of 99, 199 and 349 MAD monthly are unapproved. Decide features and limits. |
| Q25 | Two offline tills, one unit | A reconcile later conflicts with Q8, B local network coordination, C one active till, D preallocated quantities |

## Delivery sequence

1. Prove the basic stock, cash and role rules with repeatable tests.
2. Add durable records and a usable cashier checkout. Keep orders, payment, printing and stock effects separately traceable. Retry a sale without duplicating payment.
3. Demonstrate outage recovery and remote owner reporting. Verify thermal output on the chosen device only if printing is enabled.
4. Deliver each client, then pilot with real operators after access, isolation, restore, receipt and local requirements have been reviewed. Validate pricing before activating subscriptions.

## Project map

- `src/sale.ts`, `src/checkout.ts`, `src/actions.ts` `src/shift.ts` and `src/drawer.ts` handle centimes, stock, retry identity, sensitive actions and reconciliation.
- `src/store.ts` applies versioned SQL from `src/migrations/`. The transaction covers ticket, stock, cash and audit writes. Cancellation records an event. Refunds move cash separately and leave stock unchanged.
- `src/api.ts` and `src/http.ts` serve the web files and tenant-scoped API. The shared cashier UI supports checkout, fixed discounts and optional kitchen slips. The account website also supports linked actions.
- `src/plans.ts` and `scripts/plans.ts` manage the provisioning ledger independently of restaurant cash.
- `src/cash.ts` checks the dated owner journal against signed cash postings and saves observations in the changes ledger. `web/cash.mjs` handles count differences and retries.
- `src/sync.ts` copies immutable records to a local reporting replica. `src/report.ts` checks cash against discounted sales less refunds and subtracts purchase cost to compute gross margin.
- `scripts/serve.ts` starts the account website. `src/workspace.ts`, `src/accounts.ts` and `src/catalog.ts` manage restaurant access, products and stock. `web/site.mjs` connects the views to the API.
- `scripts/start.ts` starts the seeded local demo. `scripts/demo.ts` exercises the terminal calculation. Tests live in `test/`. `scripts/progress.mjs` reads the task board.
