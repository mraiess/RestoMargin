# Local setup and pilot walkthrough

[Back to RestoMargin](../README.md) · [Interface guide](interfaces.md)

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

Use the [two-page French operator exercise](pilot.html) with a fresh test restaurant and a separate cashier account. Print it single-sided. Keep the second page with the administrator. The disposable demos are separate restaurants.

- **Ordering** · Choose **Sur place** or **À emporter** before payment. Add extras as normal catalogue products. In **Suppléments et consignes** tick the items that are extras. Their normal prices, costs and stock apply once. Exclusions and kitchen notes are ticket-wide instructions with no price adjustment. Use anonymous instructions only.
- **Service de caisse** · Enter the opening float before the first sale, or the first new cash operation starts a zero-float service automatically. A cashier records an expense with a positive amount and reason. The end count is blind. Review a discrepancy under **Caisse → Services de caisse** as an administrator before reopening. [Cash and recovery steps](operations.md#shift-closure).
- **Formule** · **Paramètres** shows the active product and staff limits. The super admin or trusted local operator can [assign a pilot tier](operations.md#pilot-plans). No support account or live billing.
- **Clients** · Install the website through the browser on a trusted device. The first pilot targets Linux x64 Chromium and an emulated Pixel 7 touch browser, selected under the founder’s delegated choice of devices. A real phone still needs a field check. Sales require the local service. [Offline package](operations.md#build-and-run).

### Restaurant website

The default website runs on [port 3200](http://127.0.0.1:3200). If that port is occupied, use `RM_PORT=3201 npm start` and open [port 3201](http://127.0.0.1:3201). Choose **Démo caisse** to try checkout immediately or **Démo gestion** to explore the dashboard and role selector. Each demo is temporary and isolated. Only the super admin creates persistent restaurants. See [operations and deployment](operations.md) for Docker, HTTPS, backup, account mail and owner reporting. This local development site stores each restaurant’s data in tenant-scoped rows in `restaurants.sqlite`. It starts empty and is separate from the seeded demo. Use synthetic data and test passwords only.

1. Sign in as super admin. Under **Nouveau restaurant**, enter the restaurant, owner name, unique email and password of at least 12 characters. Click **Créer le compte administrateur**. Sign out and sign in as the owner. See [first installation](operations.md#platform-administration).
2. Under **Menu → Ajouter au menu**, create T01, Tacos poulet, category Tacos, sale price 35 MAD, purchase cost 14.50 MAD and three units. Enter an opening stock reason. Price or stock edits require a reason. If another sale changes the product, refresh and reopen the editor.
3. Under **Équipe**, choose **Caissier** (the default), enter a name, a different email and a test password, then select **Créer l’accès**. Sign out and use **Connexion** with those credentials. Checkout opens immediately. Select the product twice, enter 100 MAD and click **Encaisser**. Expect 30 MAD change. Fixed discounts require a reason. The drawer action records an event only. Cancellation and refund are separate and neither returns units to stock.
4. Sign back in as the owner. With no refunds or discounts, expect 70 MAD sales, 29 MAD purchase cost, 41 MAD gross margin and one unit left. **Stock** links a sale to its ticket. **Tickets** filters by sale date in Africa/Casablanca, product, reference or cashier and exports whole tickets as CSV. A product match includes the entire basket, including later refunds against the original sale date.
5. Under **Paramètres**, rename the restaurant or revoke another owner session. Use **Équipe** to suspend or reactivate an employee. A session lasts up to eight hours. A page reload requires signing back in. Restarting the process clears all sessions. Password recovery and verification links require optional mail configuration. Browser tests use an isolated local SMTPS server. A production mail provider has not been configured.

**Ticket references** · New browser tickets use a single-line code such as `RM-ABCD-EFGH-JKLM-NPQR`. For corrections and owner search type the complete code including RM, with or without hyphens, in either case. Existing identifiers are unchanged. After payment choose **Copier la référence** or **Annulation ou remboursement…**. The shortcut opens the form with the full reference and waits for confirmation. Use **Choisir un ticket récent de cette session** for the last five confirmed sales in this tab. For older tickets, an administrator can use **Tickets → Voir le ticket → Copier la référence**. If clipboard access is denied, copy the selected text manually. See [website diagnostics](diagnostics.md) and [operator checks](operations.md).

**Owner cash review** · Open **Caisse**, select a Casablanca date and enter the opening float and the physical count. For a 70 MAD sale, 5 MAD float and 73.50 MAD counted, expect a 1.50 MAD shortage. Add a short note for any difference. **Enregistrer le contrôle** saves a dated observation without closing the till or posting an adjustment. Refresh to see later activity. Use **Voir le ticket** to investigate individual movements. A refund reduces this journal on its actual payout date, even when the ticket belongs to another day. Expenses also reduce the journal on their payout date. The shift history separately records openings, closures and reviews across midnight. See the [review steps](operations.md#review-cash).

For manual kitchen slips append `?kitchen=1` to the website URL. Optional printing never triggers a sale. Use one active till. Unresolved checkouts and sensitive actions can store their request details, including reasons, kitchen instructions and unresolved shift actions, in this browser until retried. Keep reasons free of personal data. Do not clear site storage while a payment or refund is uncertain.

The owner view checks for changes every 15 seconds. Its charts support hourly and daily views, calendar periods and custom dates in Casablanca. A local till can continue selling when the optional remote HTTPS receiver is disconnected. The browser still requires its local Node service. The public interface can be installed through compatible browsers. Production hosting and hardware acceptance remain outstanding. Billing is disabled. Owner sign-in still loads full ticket and stock histories. Remote reporting replays long outages in bounded pages, marks interim totals as partial and retains the last complete synchronization time. Upgrade the till and receiver together.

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
