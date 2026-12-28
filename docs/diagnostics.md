# RestoMargin website diagnostics

## Restaurant operations · 28 December 2026

The [illustrated walkthrough](restaurant-tools.md) covers RM-92 through RM-99. The earlier diagnostic entries below refer to previous builds.

| Area | Reproducible evidence |
| --- | --- |
| Money and reporting | `test/insight.test.mjs` reconciles volume, mix, prices, costs, discounts and refunds to the actual margin change. The meal simulation checks the 45 MAD and 46 MAD outcomes. The independent example passed all 9,610 cases in `node docs/offer/check.mjs`. |
| Shared ingredients | `test/inventory.test.ts` verifies a rejected overdraw, combined recipe consumption, stale refills, isolation, unchanged dish costs and retry handling. A 40 g component used twice leaves 20 g from a 100 g count. In `test/store.test.ts` two simultaneous sales compete for 40 g. Only one payment and one kitchen order are created. |
| Checkout and kitchen | `test/service.test.ts` verifies stale menu displays, role restrictions, held orders, expiry, backlog, rush and forecast capture. Chromium confirmed that a 49 MAD order paid with 50 MAD showed 1 MAD change, the customer saw no kitchen note, and the same number survived a hold and payment. |
| Monitoring and recovery | `test/platform.test.ts` and `test/backup.test.ts` cover roles, missing, stale and failed backup attempts, pending synchronization and stale acknowledgements. `npm run staging` passed on the packaged HTTPS service. Restoring preserved kitchen progress, recipe, ingredient count, branding and cash while clearing the source file’s backup indicator. |
| Upgrade | Created private snapshots before and after moving from schema 17 to 18. Validated a trial copy, then the running store. Counts matched across all 22 existing tables. Integrity and foreign keys passed. |
| Interface | All 14 scenarios in `npm run browser` passed. An additional live check found contrast issues during theme changes and on refill buttons. Removed the background transition and corrected the refill text. Sampled axe checks then passed. No horizontal overflow in the sampled cashier, customer and owner flows at 320, 375, 768 and 1366 px. The local 21st review reported 79 suggestions, zero errors and zero warnings. |

`npm run check` passed 84 tests, type checking, lint, board checks and build. To regenerate the ten Atlas Café screenshots, run `RM_GALLERY=1 node --test --test-name-pattern="restaurant operations" test/browser.mjs` in the source tree with dev dependencies installed. The scenario uses a fresh temporary restaurant. The two [rush screenshots](restaurant-tools.md#kitchen) use the French cashier demo. Pay for three sample orders, move one into cooking and one to ready, then enable **Rush · 15 min**. Capture the kitchen board and the till after its next refresh. Select **Fin du rush** and sign out. No physical devices, external mail or production deployment were tested in this pass.

## Live service and manager tools · 28 December 2026

Repeat the [paid service walkthrough](live-service.md) with synthetic accounts. All results below use local software and emulated devices. The closing `npm run check` passed 72 tests, TypeScript, lint, task validation and the archive build.

| Check | Evidence |
|---|---|
| Orders and privacy | `test/service.test.ts` covers unpaid orders, payment retry, simultaneous version conflicts, full refunds, cancellation, rejected undo after cancellation, session revocation and expiry. The customer link reveals one restaurant name, number and stage. |
| Stock and costs | A manager recorded a loss that reduced available meals from two to one. Stale checkout failed without a kitchen order. After refill the cashier sold two meals for 90 MAD, the kitchen received two tacos and two fries, and the owner saw 55 MAD gross margin. Changing component costs leaves the paid snapshot intact. |
| Manager tools | `test/analytics.test.mjs` covers margin scenarios, hourly waits, missing timings and cancellations. `test/platform.test.ts` verifies one-way grants, primary-owner scope, excluded ticket details, revocation and suspension. |
| Chromium | All 13 scenarios passed with `npm run browser`. The tests include an independent customer browser, kitchen and pickup tabs, one-use pairing, refusal of a replayed code, and a refund lookup from a complete two-code receipt. Sampled axe checks passed on the three live screens and management views. |
| Running site | On port 3200, a French demo held an order, resumed it, added a second unit, paid once, followed the same number through ready and collection, then signed out. The one-page Chromium PDF contained the number, full reference and tracking section. ZBar decoded both codes on a single rendering, including the same reference as the printed text. |
| Migration and recovery | A private snapshot copy upgraded from schema 14 to 17. Counts across all 19 original tables matched and SQLite integrity and foreign keys passed. The live local database then passed the same integrity checks. `npm run staging` verified the HTTPS package, restart and restore with cooking stage, checked lines and the customer link preserved. The original screen key stopped working. |
| Design and guides | Local 21st review found zero errors or warnings. The 79 suggestions concern 78 color literals and one uppercase screen label. The guides link all 34 screenshots, with no active pairing codes. |

Physical tablet and TV pairing, phone cameras, paper output, operator timing and public hosting remain unverified. The default loopback address only works on the host computer.

## Menu and numbered orders · 28 December 2026

Use the [interface guide](interfaces.md#numbered-orders) to repeat the cashier workflow. For a cross-role test, sign in to two accounts in the same test restaurant. The temporary demos have separate data.

| Check | Result |
|---|---|
| Cashier and manager | In test/browser.mjs, a manager created an unlimited dish at 35 MAD with a cost of 14.50 MAD. Two taps produced one order for 70 MAD. Reloading preserved the saved order. Confirmed payment removed it. The manager could select the matching hour and see 41 MAD gross margin and 35 MAD after a 6 MAD expense. |
| Recovery | test/api.test.ts and test/web.test.mjs cover declined payment, lost responses, stale edits, interrupted menu refresh and retries. The cashier sees the result above the mobile ticket. A search for `#1` excludes `#10` in test/export.test.mjs. |
| Receipts | Chromium decoded the displayed QR from a screenshot. A 390 × 844 browser check confirmed that the customer receipt PDF contained the order number and full reference. Physical printing and phone-camera performance remain untested. |
| Migration | A private copy of the version 12 database upgraded to version 14 with all 17 existing table counts preserved and clean SQLite integrity and foreign key checks. The staging drill exercised HTTPS, backup and restore. |
| Interface | The French and English views were exercised in Chromium, including dark mode and sampled axe checks. The 21st local review found 63 hardcoded-color suggestions and no errors or warnings. |
| Dependencies | `npm ls --depth=0` passed and `npm audit` reported zero known vulnerabilities on the current lockfile at the time of the check. |

## Earlier results · 25 December 2026

**Local review passed.** The primary defect found was a refund draft that could switch tickets after a new sale. A regression test reproduced the mismatch before the fix. The corrected form keeps the reference, reason and amount together. All checks below used synthetic data.

## Pilot follow-up · 25 December 2026

The results below supersede the earlier diagnostic for the pilot build. All runs used synthetic data. The two roles need accounts at the same restaurant for a handoff. Use the [French operator sheets](pilot.html).

| Original item | Pilot evidence | Remaining boundary |
|---|---|---|
| RM-12 | Opening float, expense, blind count, manager review, reopen, stale rejection and retries after lost responses in test/workspace.test.ts and test/browser.mjs | A missing closure reply previously left checkout visible. The updated UI waits for resolution. |
| RM-13 | Paid dine-in and takeaway tickets with priced extras, exclusions and notes reach the receipt and slip. Both browsers exercised checkout. | Extras are catalogue items. Notes apply to the ticket. |
| RM-14 | Linux x64 Chromium installed the PWA in a temporary profile, relaunched in standalone mode with the service stopped and completed checkout on reconnect. | The web shell can launch alone. Selling still requires the local Node service. |
| RM-15 | Emulated Pixel 7 with touch, HTTPS interruption, automatic replay, 320–430 px widths, public-only cache and clean offline sign-in screen | No physical phone or Safari test. |
| RM-16 | test/pilot.test.ts verified existing roles, single-site anonymous orders, French MAD, simple costing and rejection of unsupported fields. | No payroll, customer database, supplier or branch extension in this pilot. |
| RM-17 and RM-37 | test/plans.test.ts and test/pilot.test.ts verified separate subscription history, isolated usage limits, duplicate-safe provisioning and uninterrupted checkout. | Local operator only. No live billing or web support access. |
| RM-10 | Poppler and Chromium verified the full reference on one line in 58 and 80 mm PDFs. CUPS aborted the original then accepted one marked copy on localhost. | Physical printer model, connection and paper output pending. |
| RM-36 | Packaged HTTPS startup, health, restart and validated clean restore passed with the original plan, counts, review status, payment and refund. | No approved production host, domain, data location or live sender. |
| RM-18 | Operator sheets are separated into two printed pages. A synthetic Docker exercise survived restart. | The field review, actual baseline, device and local customer receipt sign-off are open. |

### Verification records

- `npm run verify` passed 53 application tests, 10 Chromium scenarios and one packaged restore exercise, with no skips. `npm run print:check` passed the additional virtual printer check. TypeScript, Oxlint, project board and runtime build passed. Local 21st UI Review found 43 advisory suggestions and no warnings or errors.
- An isolated Compose build passed its health check. Following the operator sheets gave 40 MAD collected, 5 refunded, 2 spent and 5 opening float. After restart, reauthentication and a replay there was one ticket, one remaining unit of each product, 35 MAD net sales, 18.50 gross margin, 33 net movement, 38 expected and 37 counted. The administrator documented the 1 MAD shortage and the cashier opened the next service. The temporary volume was removed.
- The packaged review on loopback port 3202 passed checkout, reference reuse, refund and seven management views in Chromium. No failed HTTP responses, page exceptions or horizontal overflow in the sampled checkout widths from 320 to 1440 px. A separate Firefox 162 profile passed checkout, reuse, cancellation, all seven management views and logout.
- Keep the generated field sheets private if filled in. Record the actual time, operator findings, required customer receipt fields, device results and approval outside the application repository. No reconciliation time or commercial approval was inferred.

## Earlier website diagnostic · Findings and resolutions

| Priority | Finding | Resolution and evidence |
|---|---|---|
| High | A new checkout could replace the reference in an unfinished refund. | [Selection and draft protection](../web/operations.mjs#L69) keeps the target during a sale. Selecting a different receipt clears the amount and reason. Pending actions keep their original identifiers and lock the picker. Covered in [site tests](../test/site.test.mjs) and [browser tests](../test/browser.mjs). |
| High | Re-entering a long reference by hand creates opportunities for transcription mistakes. | [Copy control](../web/app.mjs#L8) copies only the exact identifier. The same action is available in [owner ticket details](../web/site.mjs#L171). [Recent tickets](../web/site.html#L224) fill the form without posting. Chromium verified clipboard contents, denial fallback, refund on the first ticket, cancellation on the second and clearing on logout. |
| Medium | Phone input clipped the end of the reference and some management destinations required sideways scrolling. | [Wrapped reference field](../web/site.html#L228) and [responsive navigation](../web/site.css#L229). The live layout sweep included 320, 375, 768, 832, 901, 1120, 1121 and 1440 px. |
| Medium | Selecting a product could lose keyboard focus. Cash input recreated the entire menu on each keystroke. | [Focus handling](../web/app.mjs#L137) and [payment updates](../web/app.mjs#L199) passed the new keyboard and element identity checks. |
| Design | Repeated color values and ambiguous visual hierarchy made the interface less consistent. | Shared palette, illustrated food cards, a distinct [ticket heading](../web/style.css#L89), and separate confirmed and warning states. Local 21st review covered six files with zero errors or warnings. Color suggestions decreased from 78 to 43. These are advisory. |

## Verification scope

| Area | Result |
|---|---|
| Engineering | Node 24.1.0. TypeScript, Oxlint, board validation, archive generation and all 48 application tests passed. Six Chromium scenarios passed. No skipped tests. |
| Account and permissions | Verified signup, login, account verification and recovery via an isolated SMTPS inbox, access revocation, cross-restaurant isolation and separation of cashier and administrator data. |
| Sales and reporting | Tested checkout, discounts, tender, change, last-unit competition, rejection of insufficient stock, refunds, cancellations, drawer events, optional kitchen slip retries, stock movements, stored costs, CSV and daily count discrepancies. |
| Connectivity and recovery | Verified one-till HTTPS outage recovery, lost acknowledgements, bounded replay above 8 MiB, offline public assets, SQLite restore and upgrade of synthetic version 8 data. |
| Live Chromium 159 | Checked login, signup, cashier checkout, ticket references and seven management views. No page exceptions, console errors, failed requests or horizontal overflow in the sampled flows. All 17 public cache entries loaded. No API entries were cached. Sampled API responses used no-store. |
| Accessibility | Automated axe checks on selected login, team, management, checkout and correction states passed. Tested keyboard activation, visible focus and clipboard fallback. These are sampled checks, not a conformance certification. |
| Firefox 162 | Separate clean headless profile on the local review instance. Verified checkout, direct ticket reuse, cancellation, seven management views and logout. |
| Docker persistence | Isolated Compose instance passed health checks. An initial test client reused a closed connection across restart. Repeated with fresh connections, checked session invalidation, signed in again and replayed the same identifiers. A 70 MAD sale, 5 MAD refund and cancellation left one ticket, 65 MAD cash, 36 MAD gross margin, one unit and two audit events. Removed only the temporary test container, network and volume. |
| Dependencies | npm ls --depth=0 succeeded. npm audit using system CA trust reported zero known advisories at review time. This does not establish production security. |

## Repeat the checks

Run `npm run verify` from the source tree with Chromium, OpenSSL, tar and localhost available. Run `npm audit` against the current lockfile. Review the [operator steps](operations.md) for manual checks. Firefox, the extended live viewport sweep, dependency audit, local 21st review and container restart were additional checks outside the automated suite.

## Remaining limits

- The till needs the local Node process. Offline checkout applies to loss of the remote reporting connection. The browser alone cannot process sales during a local service outage.
- Initial owner sign-in still downloads full ticket and stock histories. Measure representative large restaurants before deployment.
- Devices, physical printers and drawers, Safari, external mail delivery, public hosting, independent security testing and real operator acceptance remain unverified. Node 24.1 flags SQLite and type stripping as experimental.
- The recent picker shows five confirmed receipts for the current tab session. Older tickets require the full reference from management or a saved receipt. Cancellation and refund remain separate actions. Neither restores inventory.
