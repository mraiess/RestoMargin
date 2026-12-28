# From a menu decision to a paid order

[Home](../README.md) · [Cashier](#cashier) · [Kitchen](#kitchen) · [Manager](#manager) · [Super admin](#super-admin)

These screenshots follow a fictional Atlas Café order and a practice rush at Snack Atlas in the working website. Open the [French demo](http://127.0.0.1:3200/?lang=fr) or the [English demo](http://127.0.0.1:3200/?lang=en). Each demo has its own temporary restaurant. To check the same sale in two roles, use two test accounts at the same restaurant in separate browser profiles.

## Cashier

Open **Service de caisse → Écran client** and allow the popup. For another device, choose **Associer un écran → Écran client** and scan the one-use code within 90 seconds. Both devices need the same reachable HTTPS site. The default loopback address works on this computer.

1. Tap **Tacos poulet** in the cashier demo. The restaurant suggests fries. Select the suggestion to add fries at the menu price and mark them as an extra. Tap the dish again to add a second unit, or use the minus button to remove it.
2. In **Suppléments et consignes**, enter an exclusion under **Sans**. The customer sees exclusions and extras. The private kitchen note and discount reason stay off the display.
3. For one 35 MAD taco and 14 MAD fries, enter 50 MAD. The display shows the 49 MAD total and 1 MAD change. The customer can confirm the details. A change to the displayed basket clears that acknowledgement.
4. **Mettre en attente** clears the display and saves a numbered order without reserving stock. Resume it and collect payment at the till. Only the successful payment sends the order to the kitchen and clears it from the open list.

![French till with a suggested extra, remaining portions and an estimated wait](screenshots/suggestion.png)

| Check the order | After cashier payment |
| --- | --- |
| ![Customer reviews items, exclusion, wait, cash and change](screenshots/counter.png) | ![Order 13 and one dirham change after successful payment](screenshots/counter-paid.png) |

Customer confirmation is optional and has no payment authority. The display follows one signed-in cashier session. Its draft is held in server memory and expires after 12 seconds without refresh. The paid number clears automatically after about ten seconds or when the next order starts. Sign out to revoke the linked displays.

## Kitchen

Open **Cuisine** from a staff session. Use **Rush · 15 min** when the kitchen is unusually busy. The till asks staff to verify the wait, and new estimates pause for 15 minutes. Choose **Fin du rush** to resume earlier. The till refreshes automatically, typically within 15 seconds.

| Kitchen during a rush | Cashier on the next refresh |
| --- | --- |
| ![Three paid orders at different stages and the Fin du rush control](screenshots/rush-kitchen.png) | ![The cashier sees Cuisine chargée · vérifiez le délai above the menu](screenshots/rush-till.png) |

Order 354 is ready for collection. Order 355 is cooking, and 356 is waiting to start. The rush alert lets the cashier check the wait with the team before quoting a time. Staff can continue taking orders and moving them through the kitchen.

The till and counter show a range only with at least five comparable past orders. The service uses payment-to-ready times from the last 28 days, considers the 100 most recent completed preparations and selects up to 20 with a similar queue. It excludes cancellations and missing, negative or exceptionally long timings. The tracking link adjusts for time already spent waiting. The estimate can change as work progresses.

**Heures de pointe** compares the range saved at payment with actual readiness. A late order exceeded the upper bound. Orders ready earlier than the lower bound count separately from those inside the window. Untimed and cancelled orders stay outside this check. [Follow an order through pickup](live-service.md#run-a-practice-order).

## Manager

### Stock and recipes

Under **Stock → Ingrédients et recettes**, add an ingredient in pieces, grams or millilitres. Enter the count and reason. Select a dish, enter whole units used per serving and save. Enter zero to unlink a component. **Réapprovisionner** adds to the current count. **Corriger** replaces it with a new count.

![Recipe using two pieces of cheddar per taco, leaving 14 possible portions](screenshots/ingredients.png)

In this example, 28 slices make 14 portions. One paid taco leaves 26 slices and 13 portions. The dish keeps its manager-set cost of **14.50 MAD**. Recipes affect stock only. A meal uses the costs and ingredients of its components. If a dish also has a separate stock count, the tighter limit applies. The server checks combined demand for shared ingredients across the whole basket before accepting a sale.

Historical ticket costs stay frozen. Cancellations and refunds do not automatically return ingredients. Record physical corrections with a reason. The dish waste log reduces counted dish units. Adjust raw ingredient losses in the ingredient count when applicable.

### Restaurant identity and recommendations

In **Paramètres**, choose a PNG, JPEG or WebP logo up to 8 MB, an accent colour and a short receipt message. The browser scales the logo locally. Add ordered pairs of dishes under **Suggestions en caisse**, then save the preferences. The till offers the first available pairing that fits the basket. Staff decide whether to add it.

![Restaurant settings with a logo, ocean accent, thank-you message and tacos-to-fries rule](screenshots/preferences.png)

### Test a meal deal

Choose the dates in **Vue d’ensemble**, then open **Menu → Tester une formule**. Pick two items or select a saved two-item meal with one unit of each. The planner counts matching full-price main dishes and pairs purchased together. Discounts, refunds and cancellations are excluded. Recorded drops to zero refer to counted menu items. Untracked or ingredient-only shortages may have no recorded drop.

Review the editable number of extra requests, available sides and proposed price. When there are no comparable purchases the planner labels the sample assumptions. The main dish is assumed available. The model keeps demand fixed when changing price. A real price increase can reduce demand. Testing a price leaves the live menu, stock and till untouched.

![The planner shows 20 MAD of additional sales but a loss of 7 MAD of gross margin](screenshots/deal.png)

With 40 mains, ten existing pairs, twelve extra requests and sixteen portions, 45 MAD loses 7 MAD of gross margin. At the same volume, **46 MAD gains 9 MAD**. With eighteen portions at 45 MAD the gain is 4 MAD. [Check the arithmetic](offer/README.md#what-the-numbers-mean).

### Explain a margin change

Open **Bilan du jour** for current alerts, peak sales, discounts and tickets with negative margins. **Variation de marge** compares the selected dates with the preceding period of equal length. Today compares with yesterday up to the same Casablanca time. Select either set of receipts to investigate.

![Gross margin falling 117.50 MAD, including 97.33 MAD from lower volume and 20.17 MAD from mix](screenshots/bridge.png)

Volume uses the earlier margin per unit before discounts and refunds. Prices and costs compare the same products. Dish mix includes changes in the products sold, new dishes and residual centimes. Older receipts without line costs can limit attribution. Expenses and food waste are shown separately.

**Performance des plats** compares unit volume with the average per dish and unit margin with the weighted average. Select a dish to inspect its receipts. A high-volume low-margin dish is a reason to check the recipe and supplier price before changing the menu.

![The four groups show tacos to keep visible, panini to promote, fries to cost-check and juice to reassess](screenshots/engineering.png)

### Review a shift

Open **Tickets → Revoir un service**. Pick a date or a shift opening. Play, step or drag the timeline. A shift runs to the next opening so the review can include a close and its subsequent reconciliation. Recorded orders, payments, kitchen actions, waste, drawer events and refunds appear when they happened. Open the related receipt when available. Replay has no effect on the original sale.

![Shift replay with the second event selected and a link to the receipt](screenshots/replay.png)

## Super admin

Open **État de la plateforme**. Review the build, database schema, uptime, last sale and staff session counts. Idle sessions can remain signed in. Sync and backup indicators distinguish disabled reporting, pending data, old evidence and failed copies. This example uses a new temporary restaurant with no backup record.

![Platform status indicating local reporting and missing backup evidence](screenshots/monitor.png)

Use the [backup and restore drill](operations.md#backup-and-restore-drill) to check a copy. Keep the super admin account separate from restaurant and screen accounts.
