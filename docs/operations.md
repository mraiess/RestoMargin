# RestoMargin local operations

Use synthetic data. This is a local review build for one authoritative till per restaurant. Do not expose it publicly or enter real payment or customer information. Use Node.js 24 or later.

## Review the application

Run `npm ci` and `npm start` from the source tree. Open [the restaurant website](http://127.0.0.1:3200). Choose **Démo gestion** for the dashboard or **Démo caisse** for employee checkout. Each opens its own in-memory restaurant with sample transactions. Demo changes are discarded at logout or when the process exits. Sessions expire after 30 minutes in the preview and eight hours for local accounts. Expired previews are collected on the next request. Only five previews can be active at once.

Use a restaurant created by the super admin for persistent data. The operator website uses one local SQLite file, `restaurants.sqlite`, in the working directory. Keep it on a private local disk. Never put the live database on a shared network drive. Keep the till process running during service. Product revisions reject concurrent edits and the browser retains unresolved requests until a successful retry or definitive refusal. Never clear site storage or repeat a payment under a different ticket ID when the outcome is uncertain.

The overview uses dates in Africa/Casablanca, starting with the last seven calendar days including today. Net sales are sales after discounts less refunds. Margin is net sales less original purchase costs. Operating expenses are separate. The doughnut counts units on the original sale. Later refunds and cancellations do not imply physical returns. Search **Tickets** to inspect historical lines and export whole matching tickets in MAD. **Stock** records sale deductions and owner corrections. The drawer button logs an event without operating a physical drawer.

## Paid orders and meal combos

Select **Cuisine** from an active till or manager account. Open **Écran de retrait** from the kitchen tab. Both screens have limited access tied to the originating session. Sign out on the original terminal to close access. The order remains in the database after a restart. Reopen the screens from a new session.

To pair a second device, choose **Associer un écran** in **Service de caisse** or **Paramètres**. Choose **Cuisine** for cooks or **Retrait** for a customer-facing display. For a live draft bill, pair **Écran client** from the cashier session. This display can acknowledge items. It cannot confirm payment. Scan on the intended device within 90 seconds. A new code replaces the previous unused code. Each sign-in can keep eight active screens of each type. The ninth replaces the oldest of that type. The QR never grants access to the cash drawer or owner reports.

The browser on the second device must reach the same trusted HTTPS origin. The default 127.0.0.1 service only works on this computer. Test locally with separate tabs. Use **Ticket client** and click the lower QR to try individual tracking. Treat this link as private. It shows the restaurant identity, number, status and any available wait estimate for 24 hours after payment. A persistent sale survives staff logout. A temporary restaurant disappears on logout.

Tapping an item marks its entire line prepared. The quantity strip shows what remains across tickets. Select a dish to filter. The red timer starts at ten minutes since payment. Ready tickets show time since readiness. The arrow reverses the last stage change from this tab if nobody else has changed it. Refunds alone leave the order active. Choose cancellation explicitly to stop preparation.

In **Menu**, use **+ Formule repas**. Combine at least two units from individual menu items. The meal uses one product slot. Set a selling price and check the savings and gross margin. Component costs, availability and stock determine what can be sold. Change counts or refill the individual items. The kitchen gets the component list and the customer pays for one meal.

## Food waste

Under **Stock → Pertes alimentaires**, select an individual product, enter a positive quantity and a reason, and verify the loss in MAD. Managers record the current unit cost. Counted stock decreases. Unlimited dishes keep their availability. Record the individual components of a wasted combo. The waste log is separate from expenses and sales so it can be reviewed without duplicating a cash payment.

## Restaurant orders and reporting

Back up before upgrading. Migration 013 preserves existing counts and makes new menu items unlimited by default. Migration 014 adds a per-restaurant number sequence and a durable queue for unpaid orders. Migration 015 starts a kitchen record for new sales only. Migration 016 stores meal components. Migration 017 starts with no comparison grants. Migration 018 adds empty ingredient and recipe tables without changing existing product costs, quantities or receipts. The main website uses the restaurant database. Temporary demos discard everything at logout. Use the [illustrated steps](interfaces.md#numbered-orders) for holding, updating and paying orders.

An open order is saved when a cashier selects **Mettre en attente** or **Enregistrer la commande**. Resume with the same account. Edits since the last save stay in the tab. Open orders do not reserve counted units. Payment checks the latest availability and records the sale, stock and order removal in one transaction. Unresolved orders prevent closing. A manual discard requires confirmation. Resolve open orders before suspending the cashier account.

Managers can select **Aujourd’hui**, calendar weeks starting Monday, months, years and custom dates. The single-day view groups payments by Casablanca hour. The stock attention link highlights tracked items at five units or fewer. Margin after expenses subtracts the expenses actually entered in the till, excluding unrecorded costs. The order queue and these management reports are local to the restaurant website.

**Bilan du jour** follows today even when a different report period is selected. **Heures de pointe** uses the selected period and groups receipts by payment hour. Waiting, cooking and pickup means exclude cancellations and incomplete intervals. Choose an hour to open those tickets. **Menu → Simulateur de marge** compares prices using current cost without writing to the menu.

## Platform administration

Use **Comparaisons** on the row of the owner who should see other sites. Select **Accorder l’accès** for a target restaurant and confirm. The primary owner can then open **Mes restaurants**. **Retirer l’accès** revokes it. Each direction requires its own grant. Suspension hides the suspended restaurant from comparisons. Revoke the grant to keep it hidden after reactivation.

On a **fresh installation only**, run the following commands in Bash in the same private working directory as the server. Use a unique email and a password of at least 12 characters. One platform account is allowed per database. The command refuses replacement. Keep the credential in a password manager. Restaurant password reset links exclude the platform identity.

```bash
read -rs -p "Super admin password " platform_password
printf '%s' "$platform_password" | npm run superadmin -- admin@example.test
unset platform_password
```

Sign in through the main login. Use **Nouveau restaurant** to create a separate restaurant and its primary administrator. Provide the credentials privately. **Gérer** opens the selected restaurant with management access. **Plateforme** returns to the directory. The server rotates the session on each switch and preserves its original expiration. The platform log records creation, entry, suspension and reactivation. **Suspendre** disconnects the restaurant team and blocks sign-in. **Réactiver** allows enabled staff to sign in again. Restaurant administrators retain the existing ability to create local administrators and cashiers. They cannot create other restaurants.

## Verify employee access

1. Have the super admin create a test restaurant and sign in as its owner. Add products, then go to **Équipe**. Select **Caissier**, fill in the employee credentials and choose **Créer l’accès**. The role is assigned at creation. Accounts created in a demo disappear when you sign out.
2. Sign out and use **Connexion** with the employee credentials. Check the **Caissier** badge. Find a product by name or code, change its quantity with the ticket buttons and use **Voir le ticket** on a phone. Choose a cash amount or **Appoint** and press **Encaisser**. The cashier sees the current ticket and change, without management reports.
3. Sign in as the original owner. For a trusted colleague, create a separate **Administrateur** account. This grants full restaurant management permissions including costs, margins and team access. Check that this account opens the dashboard. Suspending an employee invalidates their sessions. After reactivation they must sign in again. The primary owner and an administrator’s own account are protected from suspension.

## Reuse a ticket for a refund or cancellation

1. Confirm a sale in **Démo caisse**. Select **Copier la référence** to copy only the full identifier. If the browser denies access, use the selection to copy it manually.
2. Select **Annulation ou remboursement…** to prepare the form with the last confirmed ticket. This shortcut does not submit an action. The recent ticket list covers up to five sales from this tab and clears on logout or reload. For older transactions ask an administrator to open **Tickets**, locate the sale, choose **Voir le ticket** and copy the reference. Paste it in **Référence du ticket**.
3. Verify the identifier. A refund needs an amount and reason. Review the reference and remaining refundable amount, then confirm the displayed action. A QR photo is decoded locally. A cancellation needs a reason and leaves cash unchanged. Neither puts units back into stock. Use the appropriate button once. For an uncertain result, retry the same action without clearing storage. A new payment does not replace the target of a draft. Choosing a different recent ticket clears the previous amount and reason.

## Shift closure

1. In **Service de caisse** open with the physical float. At an installation with no shift, the first new checkout, refund or logged drawer opening starts a service with zero float if one was not entered. Earlier historical transactions stay in the dated journal. Use one active till per restaurant. Shift boundaries are explicit and independent of the Casablanca calendar day.
2. Enter positive expenses and a reason. Keep explanations and kitchen notes free of personal data. Expenses reduce the drawer balance and dated cash journal. The sales dashboard, ticket CSV and read-only remote report show net sales and gross margin before operating expenses.
3. Resolve any pending payment or adjustment, count the drawer, then confirm **Clôturer le service**. The cashier gets no expected amount, difference or sales totals. The server rejects stale counts, new sales, payouts and drawer openings on a closed service. Replays of recorded transactions remain valid. A cancellation without payout remains possible.
4. If the amount differs, sign in with an administrator account. In **Caisse → Services de caisse**, compare the expected and counted amounts, check the history and document the explanation. **Valider la clôture** records the review without changing the balance. The cashier can now reopen with a new float. A balanced service can reopen immediately.
5. On a lost response choose **Réessayer la même opération**. For persistent accounts an unresolved cashier request survives sign-in in this browser. Do not clear storage. After a lost manager response, retry in the same tab or check the service history after reload. The interface lists the most recent 100 service events. The database keeps the full history.

Use [the operator sheets](pilot.html) to check the two roles. Print page 1 for the cashier, page 2 for the manager. Keep the blind count separate. Record the baseline with the current procedure before testing the new procedure.

## Review cash

1. Select **Démo gestion**, then **Caisse**. Choose a day with activity. The journal shows each sale after discounts, refunds on their own payout date and operations with no cash effect. **Voir le ticket** opens the original basket. In contrast, **Tickets** and the overview attribute refunds to the original sale day.
2. Enter an opening float of 100 MAD. Add that to the displayed net movement and enter the result as the amount counted. Check for **Équilibré**. Reduce the count by 1.50 MAD and check for **Manque**. Record a short explanation without personal details and save. The history should show the operator, time, original float, expected and counted amounts and difference.
3. Save another count to confirm the first remains visible. Later movements do not rewrite past observations. The daily review is available to the local owner only. It includes expenses in the expected balance. Saving the observation leaves stock, sales, cash and shift status unchanged. A day runs midnight to midnight in Africa/Casablanca. This view does not establish a shift cutoff.
4. If another operation changes the journal, recheck and re-enter the count. For a lost response use **Réessayer** in the same tab. The request ID is held in memory only. After closing or reloading the tab, inspect the saved history before entering another observation. Counts for registered restaurants persist in the local database and its backups. The disposable demo is cleared on logout.

## Build and run

- `npm run check` type checks, lints, runs application tests, validates the board and builds `dist/restomargin.tar.gz`. The source checkout needs tar and OpenSSL. The latter generates temporary test certificates.
- `npm run verify` adds real Chromium tests including HTTPS outage recovery, standalone desktop installation, narrow PDF output, the field worksheet, accessibility scans and a clean packaged restore. Chromium with PWA automation support and Poppler’s pdftotext are required. Set `CHROMIUM` if the executable differs from `/usr/bin/chromium`.
- `npm run bundle` builds `dist/restomargin-offline.tar.gz` with the locked runtime dependencies. The build uses the local npm cache or downloads missing packages. Extract this kit into a private empty directory on a Node 24+ machine and run `node scripts/serve.ts` there without installing packages. It contains no database. Keep the working directory stable and back it up. `npm run staging` repeats this build, checks TLS startup and health, takes a live backup and starts independent copies sequentially to verify payment, refund, stock, plan and shift recovery.
- `npm run print:check` uses Chromium, pdftotext, CUPS ippeveprinter and ipptool on Linux. It creates a temporary loopback printer, aborts the initial job, then checks that the marked retry is accepted once. The system printer configuration stays unchanged. For manual service open `/?kitchen=1` and select the configured device in the browser print dialog. Check paper before retrying. The browser cannot tell whether the slip actually printed. Keep printing off until a paper test if needed.
- For the smaller `dist/restomargin.tar.gz`, extract the archive into an empty private directory. Run `npm ci --omit=dev --ignore-scripts` and `npm start`. The archive contains runtime sources and the dependency lock. Tests, actual databases, credentials and development instructions remain outside the runtime bundle.
- Alternatively run `docker compose up --build --wait` in the source tree. Use `RM_LOCAL_PORT=3210` before the command if port 3200 is occupied. Compose binds to loopback and persists a separate database in the named volume. `docker compose down` keeps the volume. Do not remove the volume if it contains data you need.
- `GET /health` executes a database read. It returns only an availability flag. It does not test mail or remote reporting.

The web manifest allows installation on supported browsers. In Chromium choose the install option and open in a standalone window. On a phone use the trusted HTTPS origin of the remote receiver for read-only monitoring. A loopback URL on a phone points to the phone itself. A service worker caches public interface files only. The cached sign-in screen cannot authenticate without the local Node service. Physical phone acceptance, native packages, cross-device isolation and live deployment require separate reviews.

## Pilot plans

Open **Paramètres** as administrator to see the restaurant identifier, tier revision and usage. No plan means unrestricted pilot usage. The super admin can set limits under **Formule** on the restaurant row. A trusted deployment operator can also create a private JSON file like this synthetic example. Replace the restaurant identifier and use a fresh change ID per assignment. The numbers below are test limits only.

```json
{
  "tenant": "REPLACE_WITH_RESTAURANT_ID",
  "operator": "pilot-operator",
  "reason": "Test de capacité",
  "id": "trial-001",
  "previous": 0,
  "plan": "Essai",
  "plans": [
    {"name": "Essai", "staff": 2, "products": 30},
    {"name": "Étendu", "staff": 6, "products": 120}
  ]
}
```

Run `npm run plan -- restaurants.sqlite /private/path/assignment.json` against the correct existing till database. In a container use `node /opt/restomargin/scripts/plans.ts /data/restaurants.sqlite /private/path/assignment.json` with the file mounted privately. The operator label is supplied by the trusted command. Restrict OS access to the command and store. There is no dedicated web support role, public provisioning route or billing processor.

Use the current revision as `previous` (zero initially). Retrying the identical assignment returns its recorded revision. Check the current version before changing it again. The separate append-only subscription ledger records each assignment and its limits. Staff includes enabled employee administrators and cashiers, excluding the primary owner. A downgrade leaves existing access, products, corrections, sales and refunds intact. It blocks new products or staff and reactivation at the respective limit. There is no deletion of restaurant records.

## Environment

Use the process environment or a protected, untracked environment file with `node --env-file=/private/path scripts/serve.ts`. Never commit a secret, database or private key. The defaults bind the site to 127.0.0.1 port 3200. Use `RM_PORT` and `RM_BIND` to change those values. Keep the local process on loopback. For staging HTTPS set both `RM_TLS_CERT` and `RM_TLS_KEY` to the certificate chain and private key file paths. Use a certificate trusted by clients. Never disable TLS validation.

For account recovery configure all three values before starting the account website.

- `RM_SMTP_URL` holds an authenticated smtps URL.
- `RM_SITE_URL` is the canonical HTTPS origin serving the website.
- `RM_MAIL_FROM` is the approved sender.

The sign-in page offers verification and recovery only when mail is configured. Links expire in 15 minutes and are single use. The server stores the hash, never the raw token. Reset invalidates existing sessions for that account. The generic request message does not confirm delivery. The automated browser test uses an isolated SMTPS inbox. Verification is available without being a mandatory registration gate. Live mail delivery and production abuse prevention remain to be reviewed.

## Optional owner reporting over HTTPS

Use a dedicated, trusted receiver for one restaurant. The source remains the sole stock and payment authority. The reporting copy contains sensitive ticket, operator, cost and audit data. Confirm hosting location and access before sending anything outside a test environment.

1. Copy the restaurant identifier from **Paramètres** into `RM_SYNC_TENANT` on both machines.
2. Provision two separate random keys, each at least 32 bytes before encoding. Supply `RM_SYNC_SECRET` only to the two services. Supply `RM_OWNER_KEY` only to the receiver and authorized owner. Rotate both before production. The owner key is a read-only prototype credential.
3. In a separate working directory set receiver `RM_TLS_CERT`, `RM_TLS_KEY`, and the three values above. Run `npm run remote`. The default address is 127.0.0.1 port 3443. A different private bind address requires controlled network access. The receiver creates `reporting.sqlite`.
4. On the source provide the receiver HTTPS origin as `RM_SYNC_URL` and, for a private CA, the trusted CA file path in `RM_SYNC_CA`. Restart the source. The source contacts the receiver every five seconds. The owner opens the receiver URL and enters the read-only key. The local website is usable if the receiver is down.
5. Verify a test sale, then stop the receiver, take another test sale, and verify pending status. Restart the till and then the receiver. Check that the remote total includes the new sale once. Inspect the last sync time. If disconnected, retain the source file and investigate certificate, key, tenant or source identity errors. Do not force the cursor forward.

Back up both stores before updating. Upgrade the receiver and till together. Migration 009 adds indexes for owner cash review and migration 010 records partial sync progress. The till sends consecutive pages of up to 8 MiB each. Each page includes the cash and any discount belonging to its sales and the cash for its refunds. Each committed page can be resumed after a restart. The remote owner sees **Totaux partiels** and the last complete sync time during catch-up. Wait for this warning to clear before reconciling. The till remains authoritative. If one imported posting alone exceeds the limit, the transfer stops without skipping that posting. Investigate the source and preserve the queue.

Migration 011 adds subscription events and shift indexes. Back up before upgrading. The remote copy excludes plans, expenses, drawer history and local count observations. An initial owner view still loads the complete history. A revision check avoids redownloading unchanged data on idle polls. The remote copy omits accounts and menu configuration and cannot replace a backup.

## Backup and restore drill

Use `npm run snapshot -- restaurants.sqlite /private/path/backup.sqlite` to copy a live local store. Create the destination directory first. The command checks SQLite integrity, foreign keys and expected tables, then publishes a private file without overwriting an existing path. Backups include account and restaurant data. Protect storage and access separately.

Open **État de la plateforme** as super admin to inspect the server build, Node version, schema, uptime, staff sessions, last sale and reporting status. Active sessions may be idle. The build ID covers the application source, web assets and dependency lock at startup. The local indicators flag a missing or failed copy, a copy at least 24 hours old or a reporting acknowledgement at least 60 seconds old. An unconfigured replica is shown separately. Refresh manually or wait for the 30-second update.

The snapshot command records timestamps and the last attempt in a private `restaurants.sqlite.health.json` file beside the source. It needs write access there to update the indicator. Watch the command output in case status recording fails. Keep this metadata out of the restore directory. A restored file starts without evidence. The indicator confirms a copy passed checks at creation time. It cannot verify continued availability, retention or a later restore. Schedule and test independent protected copies separately.

For a drill run `npm run snapshot -- /private/path/backup.sqlite /private/empty/restaurant-test.sqlite`. Keep the original safe. Run an isolated instance in a separate directory with the recovered file named `restaurants.sqlite`, no mail or sync configuration and a different port. Check login, latest tickets, stock, refunds and balances against the source. Do not run two active tills against copies of the same stock. Before any real recovery, stop writes, preserve the current file and reconcile intervening transactions.

## Remaining pilot checks

Confirm the host, domain, data location and sender before production deployment. Review the local customer receipt requirements with the operator. The kitchen slip is internal. Run the operator exercise, record the current reconciliation time and trial time, test the actual phone and obtain feedback. If using printing, record model and connection, inspect the printed reference and test a failed job and a marked retry. No field timing or production approval is assumed.
