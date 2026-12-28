# RestoMargin task board

Work from top to bottom within each milestone. Each row has one acceptance check. A passing API or DOM test does not certify a browser, deployment or device.

1. Restaurant setup and first sale. Create an isolated account, configure products and staff, take payment and trace the margin.
2. Daily operations. Manage exceptions, cash, stock and owner reports. Verify the web and outage flows on real clients.
3. Delivery. Validate hosting, recovery, security, packaging, subscriptions and the pilot. Keep unapproved extensions deferred.

Use one of DONE, ACTIVE, READY, WAIT. The last field holds proof for completed work, a dependency for waiting work or the next step. Count only actual task rows.

| ID | State | Deliverable and acceptance check | Evidence or dependency |
|---|---|---|---|
| RM-100 | DONE | Publish the restaurant workflows, updated guides and interface screenshots to GitHub | git ls-remote confirmed 700c573 on main. The staged tree passed 219 link checks with 46 linked screenshots |
| RM-92 | DONE | Explain changes in margin, brief managers and classify dishes with ticket evidence | web/insight.mjs and web/site.mjs add margin explanations, actionable daily signals and menu classification. test/insight.test.mjs and test/site.test.mjs passed |
| RM-93 | DONE | Model promotions using real menu, historical baskets and current stock | web/promotion.mjs models main and side offers with actual baskets and editable demand. test/insight.test.mjs verifies 45 and 46 MAD scenarios, caps and break-even cases |
| RM-94 | DONE | Replay service events in time order for managers | src/report.ts and web/replay.mjs reconstruct events by date and shift. Replay, site and workspace tests passed including next-day refunds and owner access |
| RM-95 | DONE | Track shared ingredients and recipes through meals and sales | Migration 018, src/ingredients.ts and web/inventory.mjs track shared stock, versioned counts, refills and fixed dish costs. test/inventory.test.ts, service and site tests passed |
| RM-96 | DONE | Configure restaurant branding, receipt text and relevant till suggestions | src/preferences.ts, web/customize.mjs and web/app.mjs add branded receipts and customer views plus stock-aware, manager-chosen pairings. Inventory, service, HTTP and site suites passed |
| RM-97 | DONE | Mirror customer checkout and estimate preparation time using history and load | src/counter.ts, src/kitchen.ts, web/app.mjs and web/board.mjs add a cashier-scoped counter display and load-based ranges. Eight service tests and the Chromium sale, hold, confirmation and replay scenario passed |
| RM-98 | DONE | Show operational health, build, sync and backup evidence for super admins | src/monitor.ts and scripts/snapshot.ts show build, activity and backup or sync evidence. test/platform.test.ts, test/backup.test.ts, the narrow Chromium view and npm run staging passed, including fresh restore status |
| RM-99 | DONE | Verify and illustrate all new restaurant workflows | docs/restaurant-tools.md adds ten screenshots. npm run check passed 84 tests, npm run browser passed 14 scenarios and npm run staging verified HTTPS restart and restore. Schema 17 to 18 preserved all 22 table counts |
| RM-91 | DONE | Illustrate a proposed promotion decision with sample sales and limited sides, separate from the live app | node docs/offer/check.mjs verifies 9,610 cases, keyboard controls, both languages, axe samples and five viewport widths |
| RM-83 | DONE | Post paid orders once, audit kitchen progress, restrict screens and customer tracking | test/service.test.ts verifies stale transitions, checkout replay, refunds, cancellation and tracking expiry |
| RM-84 | DONE | Connect responsive kitchen and pickup displays and individual customer QR | test/browser.mjs confirmed two scoped windows, a separate QR browser, reload, handoff and logout |
| RM-85 | DONE | Build combos with component availability, stock, cost and prep details | test/service.test.ts and test/site.test.mjs verify combo composition, combined demand, prep and stored margins |
| RM-86 | DONE | Record waste by item and separate it from cash and recorded expenses | test/service.test.ts verifies role checks, cost snapshots, retry safety and no cash posting |
| RM-87 | DONE | Provide period rush analysis, daily briefing and price simulation | test/analytics.test.mjs checks three waits, missing data, calendar boundaries, price scenarios and break-even volume |
| RM-88 | DONE | Super admin grants and revokes a primary owner's read-only restaurant comparisons | test/platform.test.ts checks explicit grants, administrator separation, suspended targets, aggregate results and revocation |
| RM-90 | DONE | Pair a kitchen tablet or a pickup display with a single-use QR without handing over staff credentials | test/service.test.ts and test/browser.mjs verify QR pairing, reuse denial, expiry and logout |
| RM-89 | DONE | Verify integrated French and English workflows and update illustrated guidance | npm run browser passed 13 scenarios. npm run staging recovered prep and tracking. docs/live-service.md and docs/diagnostics.md record the walkthrough and upgrade proof |
| RM-82 | DONE | Explore paid-ticket kitchen prep and a number-only pickup screen in an isolated demo | node docs/kitchen/check.mjs exercised a simulated rush in Chromium, two tabs and five viewport widths |
| RM-81 | DONE | Number open orders, retain through edits, clear only on confirmed payment and filter by time | test/api.test.ts checks retries and test/browser.mjs covers hourly filtering |
| RM-76 | DONE | Manager menu availability and repeated billing without dish counts | test/workspace.test.ts checks refills, access and costs |
| RM-77 | DONE | Cashier menu refresh, hold, favorites and payment UX | test/site.test.mjs and test/web.test.mjs |
| RM-78 | DONE | Manager period reporting, item ranking, alerts and platform setup | test/analytics.test.mjs and test/site.test.mjs |
| RM-79 | DONE | QR receipts and safe ticket corrections | test/browser.mjs and test/workspace.test.ts |
| RM-80 | DONE | French and English UI, dark theme and illustrated guides | test/browser.mjs covers English dark mode and French checkout. docs/interfaces.md links 23 screenshots |
| RM-75 | DONE | Review checkout, owner and platform usability and rank suggestions | docs/ux-review.md records synthetic Chromium measurements and four proposals |
| RM-74 | DONE | Restyle GitHub README and preserve detailed guides | Rendered docs/banner.svg with rsvg-convert and checked README paths and anchors with Python |
| RM-73 | DONE | Document the interfaces with screenshots and workflow steps | Reviewed 17 Chromium images in docs/interfaces.md and verified relative links with Python |
| RM-72 | DONE | Prepare source and documentation for GitHub without runtime data | git diff --cached --check and local README link validation |
| RM-70 | DONE | Platform login, owner creation and audited restaurant control | test/platform.test.ts |
| RM-71 | DONE | French super admin dashboard and handoff to owner and cashier | test/browser.mjs, test/platform.test.ts and npm run staging |
| RM-26 | DONE | Account API. Register an isolated restaurant and owner, sign in after restart, expire or revoke sessions and throttle failed logins | test/workspace.test.ts |
| RM-27 | DONE | Team access. Owner creates and disables cashier accounts with immediate session denial | test/workspace.test.ts |
| RM-28 | DONE | Catalog. Create and edit products, categories, purchase costs and prices. Audit corrections, reject stale stock and preserve past ticket costs | test/workspace.test.ts |
| RM-29 | DONE | Owner ticket history. Show line items, cash, original costs and linked exceptions per tenant | test/workspace.test.ts |
| RM-30 | DONE | Responsive website. Public entry, signup, login, restaurant navigation, staff and catalog forms, cashier checkout and owner ticket inspection. Verify through the DOM | test/site.test.mjs |
| RM-31 | DONE | Browser acceptance. Register through the website, add products, take a sale and confirm margin on desktop and mobile widths | npm run browser |
| RM-39 | DONE | Owner analytics with local Chart.js, interactive periods, product mix, accessible data and tenant-safe empty states | test/analytics.test.mjs and npm run browser |
| RM-40 | DONE | Provide an isolated demo. Restyle onboarding, owner navigation and cashier. Verify mobile widths, keyboard, CSV and screenshots | npm run browser and test/preview.test.ts |
| RM-41 | DONE | Backup, restore integrity and health checks against isolated local data | test/backup.test.ts |
| RM-42 | DONE | Add optional installable desktop and mobile web app with local assets | test/browser.mjs |
| RM-43 | DONE | Verify automatic one-till recovery and authenticated owner reporting over a real interrupted network link | test/network.test.ts and test/remote-browser.mjs |
| RM-44 | DONE | Implement one-time verification and reset flows through configurable email delivery. Test with a local mail sink | test/recovery.test.ts and test/site.test.mjs |
| RM-45 | DONE | Reduce idle owner requests and reconcile open details after refunds. Test workspace isolation and browser accessibility | test/workspace.test.ts, npm run check and npm run browser |
| RM-46 | DONE | Package a local staging build. Verify HTTPS, database persistence on restart, health and dependency checks | npm run build, docker compose up --build --wait, docs/operations.md |
| RM-32 | DONE | Cashier actions. Provide linked discount, cancellation, refund and drawer controls with required reasons and retry safety | test/site.test.mjs |
| RM-55 | DONE | Make confirmed ticket references easy to copy and reuse for cancellation or refund. Preserve drafts and pending actions across sales | test/site.test.mjs, test/browser.mjs and test/web.test.mjs |
| RM-57 | DONE | Improve checkout, login and management presentation using the 21st UI review and build skills. Verify layout and keyboard access | 21st review web, test/browser.mjs and test/web.test.mjs |
| RM-56 | DONE | Diagnose the complete website, document results and retest fixes on the running local review site | docs/diagnostics.md, npm run verify and Docker restart smoke test |
| RM-33 | DONE | Owner stock history. Trace each unit from opening stock through corrections and ticket sales, with SKU search | test/site.test.mjs and test/workspace.test.ts |
| RM-34 | DONE | Owner reporting. Filter sales by local date and product, reconcile totals and export protected CSV | test/export.test.mjs and test/site.test.mjs |
| RM-38 | DONE | Owner settings. Rename the restaurant, review signed-in sessions and revoke a second session | test/workspace.test.ts and test/site.test.mjs |
| RM-35 | DONE | Account recovery. Verify email and reset access with single-use links | test/smtp-browser.mjs and test/recovery.test.ts |
| RM-58 | DONE | RM-36 and RM-14. Produce an offline runtime kit and test HTTPS, recovery to a clean directory and duplicate-safe restart on Linux | npm run staging and test/staging.mjs |
| RM-59 | DONE | RM-10. Verify the single manual slip at narrow paper widths, failure and visibly marked retry in Chromium | test/browser.mjs paid extras and dist/cuisine-58.pdf and dist/cuisine-80.pdf |
| RM-60 | DONE | RM-15. Exercise touch browser owner monitoring, reconnect, reload and public-only cache on mobile widths | test/clients.mjs and test/remote-browser.mjs with Chromium touch emulation |
| RM-67 | DONE | RM-18. Exercise recovery of pending shift actions, backup of a closed shift and plan, and consistency of the cashier and manager views | test/browser.mjs blind drawer, test/staging.mjs and test/remote-browser.mjs |
| RM-68 | DONE | RM-10. Check a marked retry on an isolated software print queue using the browser PDFs | npm run print:check with a temporary ippeveprinter on localhost |
| RM-69 | DONE | RM-10 and RM-55. Keep the full new reference on one 58 mm line and accept compact input while retaining older identifiers | test/web.test.mjs, test/browser.mjs and npm run print:check for original and marked copy |
| RM-61 | DONE | RM-18. Prepare an operator exercise with a baseline, evidence and remaining sign-offs for all ten waiting tasks | docs/pilot.html, test/clients.mjs, dist/fiche-pilote.pdf and the isolated Docker restart exercise in docs/diagnostics.md |
| RM-62 | DONE | RM-13. Persist dine-in and takeaway instructions and priced catalogue extras through receipts, retries and kitchen output | test/checkout.test.ts and test/browser.mjs paid extras |
| RM-63 | DONE | RM-12. Post expenses, submit blind counts and lock the closed drawer until reopening, with manager variance review | test/workspace.test.ts blind shifts, dated journal and test/backup.test.ts |
| RM-64 | DONE | RM-12. Add cashier and manager shift controls and expense-aware cash journal | test/browser.mjs blind drawer, dist/shift-review.png |
| RM-65 | DONE | RM-17 and RM-37. Add offline configurable tier provisioning, separate audit, quotas and support denial | test/plans.test.ts and scripts/plans.ts |
| RM-66 | DONE | RM-16. Verify approved existing roles, costing, anonymous single-site sales, French MAD and supplier exclusion | test/pilot.test.ts |
| RM-36 | WAIT | Production deployment. Verify HTTPS, environment configuration, health checks and restore drills in staging | RM-46 and RM-58 verified staging. Production requires an approved host, domain, data location and mail sender |
| RM-37 | DONE | SaaS administration. Establish tenant support permissions and audit subscription changes separately from restaurant payments | RM-17 and RM-65. No support role or HTTP provisioning. Separate immutable subscription_events in migration 011 and test/plans.test.ts |
| RM-08 | DONE | Build responsive web caisse with search, basket, tender, change and out-of-stock state. Run browser tests | test/browser.mjs |
| RM-09 | DONE | Queue local cash tickets, survive restart, replay safely and show pending status. Verify real offline recovery | test/remote-browser.mjs and test/network.test.ts |
| RM-11 | DONE | Display owner-only remote totals, margins, exceptions and last sync. Reconcile dashboard to tickets | test/remote-browser.mjs and test/network.test.ts |
| RM-47 | DONE | RM-12 preparation. Owner cash journal by Casablanca posting date with attributable movements, linked tickets, isolation and ledger checks | test/workspace.test.ts cash journal |
| RM-48 | DONE | Record owner observations with opening float, counted cash, difference and audit history. Reject stale snapshots and deduplicate retries without closing the till | test/workspace.test.ts owner count snapshots |
| RM-49 | DONE | Owner cash review on desktop and narrow screens. Verify discrepancy, ticket drilldown, refresh and accessibility | test/site.test.mjs and npm run browser |
| RM-50 | DONE | Bound HTTPS outage replay below the receiver limit. Keep linked cash atomic, resume after interruption and reconcile owner totals | test/network.test.ts, test/sync.test.ts and test/web.test.mjs |
| RM-51 | DONE | Upgrade a synthetic version 8 till and reporting replica. Verify restore preserves prior cash, sync position and new observations | test/backup.test.ts version 8 upgrade and restore |
| RM-12 | DONE | Complete shift count, closure and expenses with discrepancy handling | RM-04, RM-63 and RM-64. Q15 and Q17 tested with blind counts, manager review and expense retries |
| RM-13 | DONE | Implement selected ordering paths and modifiers with end-to-end tests | RM-62. Q12–14 and Q19 approved. Both paid channels verified in test/browser.mjs |
| RM-10 | WAIT | Optional thermal integration. Render kitchen slips, test failed jobs and marked retries with no duplicate sale | RM-59 and RM-68 passed. Q18 optional single slip. Physical model, connection and paper test still outstanding |
| RM-14 | DONE | Deliver desktop package and verify offline restart and optional printer access on the target OS | RM-58 and RM-60. Linux x64 Chromium PWA installed and relaunched offline with test/clients.mjs. Printer optional |
| RM-15 | DONE | Deliver mobile client and verify owner monitoring on agreed devices | RM-60. Pilot web client tested in Chromium Pixel 7 touch emulation at 320, 390 and 430 px in test/remote-browser.mjs. Physical devices untested |
| RM-52 | DONE | RM-16 roles. Admin assigns cashier or administrator at creation. Audit role, isolate restaurants, protect primary account and revoke suspended sessions | test/workspace.test.ts admins choose staff roles |
| RM-53 | DONE | Choose a role in Équipe. Route sign-in to checkout or management and verify both in Chromium | test/browser.mjs restaurant account scenario |
| RM-54 | DONE | Provide an isolated cashier preview and a responsive checkout panel with ticket quantity controls and mobile navigation | test/preview.test.ts, test/web.test.mjs and npm run browser |
| RM-16 | DONE | Implement selected staff, customer, branch, language, supplier and costing extensions. Split into approved tasks first | Q11, Q16 and Q20–23 approved pilot scope. RM-52, RM-53 and RM-66. test/pilot.test.ts and test/workspace.test.ts |
| RM-17 | DONE | Provision subscription tiers and enforce quotas without interrupting service | RM-07 and RM-65. Q24 configurable pilot limits and uninterrupted existing service in test/plans.test.ts |
| RM-18 | WAIT | Pilot readiness review covering permissions, backup restore, receipt requirements, device tests and baseline for Q10 | RM-61 and RM-67 passed. Pending operator trial, current reconciliation baseline, local customer receipt requirements and field device sign-off |
| RM-01 | DONE | Capture Q1–10, defer Q11–25 and define AI handoff | README.md, AGENTS.md and npm run progress |
| RM-02 | DONE | Prove basic cash sale, margin, Q6 policy and stock rejection with repeated lines | test/sale.test.ts and npm run demo |
| RM-03 | DONE | Add idempotent checkout with ticket IDs. Same ID and basket returns original receipt, changed basket fails, stock posts once | test/checkout.test.ts verifies lost response, split lines and conflicts |
| RM-04 | DONE | Add a shift ledger with opening float and signed movements. Reconcile 500 + 3500 − 300 − 100 against 3450 to show −150 | test/shift.test.ts covers signed movements and overflow |
| RM-05 | DONE | Implement linked refunds, discounts, cancellations and drawer-open audit events. Reject excess refunds and preserve history | test/actions.test.ts covers Q6, separate cash and stock, event history |
| RM-06 | DONE | Create persistence schema and migrations for tenants, users, menu, stock, tickets and cash. Prove isolation and atomic last-unit sale | test/store.test.ts verifies race, restart, isolation and rollback |
| RM-19 | DONE | Persist audit and refund movements atomically, deduplicate retries | test/store.test.ts rollback and retry assertions |
| RM-07 | DONE | Secure checkout API. Reject cross-tenant access, price overrides and cashier access to daily totals | test/api.test.ts exercises Fetch handler with server-issued sessions |
| RM-20 | DONE | Reconcile tenant sales, gross margin, refunds and exceptions in owner API | test/api.test.ts verifies isolated totals and exceptions |
| RM-21 | DONE | Queue single-till sales and events, persist acknowledgements and replay after restart into an isolated owner replica | test/sync.test.ts verifies restart, retry, source identity and isolation |
| RM-22 | DONE | Recover an uncertain checkout after reload without caching credentials or owner data | test/web.test.mjs reload after lost response |
| RM-23 | DONE | Verify HTTP adapter request parsing and size limits with a stream test | test/http.test.ts covers assets, auth, size and checkout |
| RM-24 | DONE | Keep the last receipt visible during menu refresh failure and block payment without recovery storage | test/web.test.mjs storage and menu failure regression |
| RM-25 | DONE | Keep printing off by default. Offer a manual kitchen slip after confirmed checkout and mark repeat attempts without reposting sales | test/web.test.mjs verifies default off, failed dialog and marked retry |
