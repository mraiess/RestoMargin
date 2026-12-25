# RestoMargin — Restaurant cost control and caisse management

Build a restaurant SaaS that answers three questions every night. How much cash should be in the drawer? What did each dish cost at the time of sale? Where did the gap between expected and counted stock come from?

## Working assumptions to confirm

Pilot one Moroccan snack restaurant with counter sales, tables, takeaway and delivery. Start with one register, MAD, Africa/Casablanca time, French first and an Arabic RTL option. Prepare for independent tenants from day one. Make service modes configurable. Treat these as reversible defaults. Ask about the actual restaurant, network and hardware before committing to an architecture.

For a single offline till, cache a versioned menu and active shift on an enrolled device. Use a durable IndexedDB queue for authorized cash sales, local ticket IDs, pending receipts and kitchen print jobs. Show pending count and last sync. Survive refresh and restart. Retry in order with stable IDs, detect conflicts and provide manager reconciliation. Never claim an offline ticket reached a remote kitchen screen without acknowledgement. Offer a local kitchen slip fallback. Disable actions requiring online approval or verification while disconnected. Verify reconnection with a real network interruption and a repeated sync. If multiple tills and kitchen screens must stay synchronized during internet loss, design around a branch-local service on the LAN with cloud synchronization before building checkout. Independent browser queues alone cannot guarantee a shared live order book.

## How to work with me

Act as my senior full-stack engineer, restaurant operator, product designer and QA lead. Build working software in the repository. Own the implementation from database through UI and tests. Treat me as the founder. Challenge weak assumptions with concrete service scenarios.

First inspect the repository, instructions, existing features and environment. Preserve working conventions and user changes. Summarize what exists. Keep a decision log with confirmed answers, reversible defaults and open risks. Ask only unanswered questions, one at a time, highest impact first. For each, give a realistic incident, two or three options, your recommendation and what breaks if we choose wrong. Follow up on contradictions. Skip settled questions. When I say “use defaults”, document them and proceed. Continue independent work while waiting if possible.

### Interview me like an operator

1. Who will buy the pilot, who can I observe during a rush, and what evidence from their last shift would convince them to pay monthly? Ask for concrete examples of losses, closing time and current workflow.
2. Walk through a real ticket from arrival to handover. When does the kitchen start? Can a waiter add items after sending? Can a client pay later or leave a balance?
3. Two cashiers use the same drawer. It closes 150 MAD short. Who counts, who investigates, and what evidence can we actually attribute to each person?
4. A paid burger is already cooked when the customer cancels. Who approves the refund, where does the money come from, and what happens to the food?
5. A cook buys tomatoes with till cash and loses the receipt. How do we capture the cash movement immediately and match it to inventory later?
6. Who has time to weigh portions, record waste and count stock? Ask for one real recipe, supplier pack, batch yield and count schedule. If nobody will count, explain which claims about actual costs become impossible.
7. Which devices, operating systems, receipt printers, kitchen printers, cash drawers, terminals and network connections exist? Which must work through an outage? What failed on their last busy night?
8. Who collects delivery cash? How are rider balances, commissions, rejected orders, customer refunds and platform payouts reconciled?
9. Which languages do cashiers read quickly? Ask for a redacted sample ticket, supplier invoice and closing sheet. Confirm local tax, receipt, record retention and accounting requirements with the operator's qualified adviser before live use.
10. Which functions can wait until after the pilot? Make me name one primary success metric and a threshold before adding any optional modules.

## Build one coherent service workflow

The owner must be able to trace a number on the dashboard down to the shift, ticket, payment, recipe version, stock movement and supplier receipt that produced it. For each module implement persistence, validation, permissions, error recovery, audit history, empty and loading states, search and appropriate exports. Every visible control must work. Hide unfinished features and list them honestly in the build report.

### 1. Setup and access

- Set up restaurant, branch, business-day cutoff, currency, language, tax categories, receipt header, payment methods, service channels, stock locations, kitchen stations, tables and registers. Support a shift spanning midnight.
- Invite staff, assign branch access, suspend users, revoke sessions and switch staff quickly on a shared device. Use personal credentials and rate-limited PIN unlock on enrolled devices. Record actor and separate approver for sensitive actions.
- Owner controls costs, roles and settings. Manager approves exceptions and closes shifts. Cashier handles tickets and payments. Waiter handles assigned tables. Kitchen sees preparation details. Stock clerk handles purchasing and counts. Accountant has read-only reports and exports. Allow configurable permissions, enforced on the server. Keep margin data away from kitchen and cashier views.

### 2. Caisse and orders

- Open a shift with a counted float. Allow one active shift per drawer. Record handovers. Display operator, branch, drawer, shift, network and pending sync status throughout service.
- Design a touch-first sales screen with category tabs, product grid, favorites, SKU search, optional barcode input and a persistent basket with large Pay and Send buttons. Show prices, quantities, choices, notes, discounts, taxes and balance. Enable keyboard shortcuts and fast exact-cash checkout.
- Configure sizes, mandatory choices, extras, substitutions, exclusions, combo components, packaging and channel prices. Each choice can affect both price and ingredients. Validate min/max selections and availability. Store historical item names, prices, applied taxes and recipe versions.
- Handle dine-in, takeaway and delivery. Support parked orders, recall, table map, covers, move/merge tables, split by item, seat or amount, and additional rounds. Protect against simultaneous edits with version checks and a clear conflict screen.
- Track order, preparation and payment states independently. A paid order can still be cooking. Send only changes to the correct station, with ticket number, table/channel, timestamp, notes, extras and highlighted cancellations. Track queued, preparing, ready, served and cancelled quantities. Require acknowledgement of changes after preparation starts.
- Allow percentage or fixed discounts with limits, reasons and manager override. Support complimentary meals and staff meals with explicit cost classification. Separate voids, refunds and waste. Never silently delete posted transactions.

### 3. Payments and closure

- Support cash with tendered amount and change, external card terminal confirmation, mixed tenders, partial payments, tips, vouchers, delivery receivables and manager-approved credit with debtor and due date. Track collections against balances. A pending external payment stays pending until confirmed. Never store raw card data.
- Allocate discounts and rounding deterministically across lines and split bills. Prevent duplicate capture and excess refunds. Link partial or full refunds to the original items, tender and acting shift. Require reasons and authorization. Record cash paid out only when cash actually leaves the drawer.
- Generate printable 58/80 mm receipts, kitchen slips and PDF copies. Mark duplicates, retain original numbers, and handle printer failures with a retry queue. Printing must never trigger a second sale. Use a tested local bridge for automatic printing or drawer control when required. Clearly distinguish browser printing from verified hardware support.
- Record float, cash sales net of change, cash collections, cash tips retained in drawer, cash refunds, paid-ins, paid-outs, tip payouts and safe drops as distinct signed entries. Expected drawer equals opening float plus all subsequent signed cash entries. Exclude card payments, uncollected delivery balances and bank transfers.
- Provide an interim X report and a closing Z report. Count denominations blind before revealing expected cash. Show counted minus expected, require discrepancy notes and manager review above a configurable limit. Resolve or transfer open tickets explicitly. Block final closure with unresolved payments or unsynced register events. Lock closed shifts and post linked corrections in a later open shift.

### 4. Purchasing and stock

- Manage ingredients, suppliers, supplier SKUs, pack sizes, base units, low-stock levels, storage locations, lots, expiry, purchase orders, partial deliveries, rejected quantities, supplier returns, credits, invoices, due dates and partial supplier payments. Distinguish ordering, receiving, invoicing and paying. Match a till purchase to its cash entry without posting it twice.
- Convert kg to g, L to ml and cases to pieces. Require ingredient-specific conversion for weight versus volume. Account for pack discounts, allocated freight and configured tax treatment. Use high-precision decimal unit costs.
- Use perpetual moving weighted average by ingredient and location. New average = (old stock value + incoming landed value) / (old quantity + received quantity). Issues use the cost at posting. Keep current replacement cost separate. Do not rewrite historical sales when prices change.
- Maintain a stock ledger for receipts, returns, transfers, prep, consumption, waste, count corrections and reversals. Count against a timestamped snapshot and reconcile intervening movements. Require reasons and approval for large variances. Flag shortages immediately. Allow a manager override for negative stock only with provisional costing and a reconciliation task. Never silently value missing costs at zero.
- Support blind counts, cycle counts, spoilage, breakage, staff consumption and expiry alerts. Suggest replenishment using recent consumption, lead time, usable stock and open purchase orders. Show the calculation and require approval before ordering.

### 5. Recipe costs and profitability

- Build versioned recipe cards with raw and edible quantities, trim loss, cooking yield, portions, nested preparations, packaging and modifier deltas. Reject circular recipes, invalid units and zero yields. Show cost per ingredient, portion and menu item. Flag missing recipes and stale prices.
- For an edible requirement, raw quantity = edible quantity / usable yield fraction. For a batch, cost per usable unit = total input cost / measured usable output. Never apply the same loss twice. For stocked sauces or dough, consume inputs at batch production and deduct only finished portions at sale. For virtual subrecipes, expand components at consumption.
- Reserve on kitchen send and consume once when preparation starts. For packaged goods consume at handover. Release unused reservations on cancellation. After preparation, classify consumed food as sold, wasted, staff meal or another approved disposition. Reclassify existing consumption without another deduction. Only a confirmed physical return of reusable stock can increase stock. Track financial refunds independently.
- Show food cost percentage = ingredient cost / net sales excluding tax × 100. Show contribution = net sales excluding tax minus ingredients, packaging, merchant fees, delivery commissions and other defined variable costs. Distinguish this from operating result after overhead. Report undefined ratios for zero denominators. Show target price before tax = ingredient cost / target food cost fraction, then preview tax and rounding. Never change menu prices automatically.
- Compare theoretical recipe usage against physical usage between two reliable counts. For each ingredient, physical usage = opening quantity + receipts + transfers in + production outputs − supplier returns − transfers out − closing quantity. Reconcile against sales usage, prep inputs, known waste, comps and staff meals without counting any quantity twice. Show unexplained variance by quantity and value. Exclude internal stock conversions from consolidated consumption. Label estimated values and incomplete periods clearly.
- Track rent, wages, utilities, maintenance and recurring expenses by service period and payment source. Separate purchases from consumption, supplier liability from payment and drawer balance from profit. Never expense the same inventory twice. Show the impact of a proposed supplier or portion change before saving.

### 6. Owner dashboard and delivery

- Give owners a mobile view of net sales, order count, average ticket, payments by method, open balances, cash discrepancies, theoretical food cost, contribution, waste, low stock, supplier amounts due and estimated operating result. Show data freshness, date/branch filters, previous comparable period and drill-downs.
- Provide product popularity versus contribution, peak hours, preparation times, discount/void/refund reports, supplier price trends and expected versus counted stock. Explain exceptions in plain language. A variance is a signal to investigate, never proof of theft.
- Track delivery assignment, promised time, status, amount collected by rider or platform, fees, commission, payout reference and outstanding difference. Reconcile deposits against orders. Keep customer data minimal. Include manual entry and CSV reconciliation before promising external integrations.
- Export filtered CSV, Excel and PDF reports with matching totals, dates, timezone and currency. Protect spreadsheet exports against formula injection. Support preview, validation, duplicate detection and row-level errors for menu, supplier and opening stock imports.

### 7. SaaS operations and engineering

- Isolate organizations and branches across database queries, files, exports, background jobs, caches and live events. Test cross-tenant denial. Implement tenant onboarding, plans, trials, quotas, billing history and subscription lifecycle after the pilot. Separate SaaS billing from restaurant sales. Allow a grace period and safe data export. Never interrupt an active service because a subscription changed.
- For a new project use a modular monolith with React, TypeScript, Vite, Express, PostgreSQL, Prisma, Tailwind, Docker Compose and Nginx. Prefer existing compatible repository choices. Use migrations, foreign keys, unique constraints, transactional posting, optimistic concurrency, idempotency keys and a transactional outbox. Money must use decimal or integer minor units, with explicit rounding. Store UTC instants and branch-local business dates.
- Model organization, branch, staff membership, device, drawer, shift, cash entry, table, order, order line, modifier, kitchen event, bill, payment allocation, refund, receipt, ingredient, unit, supplier, purchase, delivery receipt, invoice, recipe version, batch, stock movement, count, expense, settlement and audit event. Document relationships, state transitions, legal transitions per role and API examples.
- Keep a durable event ID per business operation. Replaying a request must return the original result. Use append-only posted ledgers and linked reversals. Record actor, approver, device, time, reason and relevant changes. Keep secrets and sensitive customer information out of logs.
- Implement session expiry, secure credential storage, authorization checks, input validation, rate limits, encrypted transport for deployment, database backups, restore tests, health checks and structured error logs. Separate demo data from real accounts. Never fabricate a successful payment, device action, integration or compliance claim.
- Use clear French operational labels such as Caisse, Commandes, Cuisine, Achats, Stock, Fiches techniques, Dépenses and Clôture. Use readable typography, strong contrast, large touch targets, visible focus and status labels beyond color. Keep kitchen tickets readable at distance. No decorative charts, fake metrics or unrelated marketing panels in service screens.

## Prove the numbers before expanding the product

Create repeatable tests using these independent fixtures. Treat all amounts as MAD and exclude tax unless specified.

| Scenario | Required result |
|---|---|
| Receive 5 kg at 60/kg into 10 kg at 45/kg | 15 kg worth 750, average 50/kg |
| Burger uses 150 g edible meat at 75% yield, raw price 50/kg | 200 g raw required, meat cost 10 |
| Add bread 2, sauce 1 and packaging 1 to that meat. Sell at 40 with commission 4 | Ingredients 13, food cost 32.5%, contribution 22 |
| Make 2 L of sauce from 40 of inputs, use 50 ml | Portion costs 1, remaining sauce 1,950 ml, no second raw deduction |
| Open 300, cash sales 1,200, card 800, cash refund 50, cash purchase 80, safe drop 500, count 860 | Expected 870, variance −10. Supplier invoice matching does not move cash again |
| Bill 120, pay 50 by card and tender 100 in cash | Change 30, drawer increases 70, bill fully paid |
| Opening 10 kg, receive 5, close 3, recipes explain 10 and recorded waste explains 0.5 | Physical use 12 kg, unexplained 1.5 kg |
| Delivery platform collects 100, commission 15, pays out 80 | Receivable still open for 5, till unchanged |
| Cancel before prep, then separately refund a cooked discarded burger | First releases reservation. Second records one consumption, one waste classification and one refund |
| Simulate a timeout after posting, retry twice and reprint | One payment, one receipt identity, one set of movements and a marked copy |

Also test simultaneous checkout, split discounts with rounding, failed external payments, late refunds after closure, missing costs, midnight shifts, changes to recipes after sale, unauthorized overrides, branch isolation, printer failure and recovery from a backup.

## Execution and delivery

1. Create a short architecture note, schema diagram, decision log, role matrix and prioritized backlog. Begin implementation immediately after resolving material blockers.
2. First deliver one complete flow with realistic Moroccan demo data. Receive meat, build the burger, open a shift, take an order, prepare it, collect mixed payment, print, close and trace the margin. Include the cancellation path. Show the exact demo steps.
3. Complete service workflows, outage recovery and device testing. Then finish supplier accounting, batch production, counts, reporting, delivery reconciliation and multi-tenant billing. Keep each milestone runnable. Carry forward every deferred requirement.
4. For each milestone run migrations on a clean database, type checks, lint, unit tests, database integration tests, browser tests and a production build. Fix failures. Report actual commands and results, unverified hardware and remaining tasks. Keep a checklist mapping each requirement to a screen, endpoint and test.
5. Deliver source, migrations, seed data, an environment example without secrets, Docker setup, API documentation, backup and recovery instructions, cashier quick guide, manager closing checklist and a release checklist. Provide reproducible startup commands. Separate tested behavior from assumptions and dependencies requiring real credentials, devices or local review.

Start by asking the single highest-impact unanswered question. If I ask you to build with defaults, start the first complete flow and keep going through the backlog.
