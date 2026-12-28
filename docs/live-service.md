# From payment to pickup

[Start the app](../README.md#quick-start) · [Pickup](#pickup) · [Pair a display](#pair-a-display) · [Service times](#service-times) · [Pricing](#pricing) · [Meals and waste](#meals-and-waste) · [Compare restaurants](#compare-restaurants)

The examples below use fictional sales and sample timings in the integrated app. Phone views are emulated in Chromium. The screenshots show separate exercises. The codes printed in them belong to an expired demo.

## Run a practice order

To review the basket and amount with the customer before payment, use the separate [counter screen](restaurant-tools.md#cashier). For load warnings and order timing, see [estimated wait and rush mode](restaurant-tools.md#kitchen).

1. Open [Démo caisse](http://127.0.0.1:3200/?lang=fr) and select **Cuisine** in the top bar. Allow pop-ups. Open **Écran de retrait** in the kitchen tab.
2. Go back to the till. Tap **Tacos poulet** twice, add a note under the order instructions and choose **Mettre en attente**. The order has a number. It stays off the kitchen screen while unpaid.
3. Reopen that number, add **Frites maison**, enter 100 MAD and confirm the 84 MAD payment. The cashier gives 16 MAD change. The same number moves from the open orders list onto both displays.
4. In the kitchen, choose **Commencer**. Tap a line to check off that whole quantity. **Marquer prête** calls the number for pickup. Choose **Remise au client** at handoff.

![Six paid orders in the French kitchen with items, notes, stage timers and grouped quantities](screenshots/kitchen.png)

**À préparer** adds the quantities still needed across new and cooking tickets. Choose a dish to show the orders that still need it. Select it again to clear the filter. Check each card for exclusions and special instructions before preparing a batch.

The clock uses Casablanca time. New and cooking tickets show elapsed time since payment, with a red timer from ten minutes. Ready tickets show time waiting at the counter. On a narrow screen, use the three tabs to switch stages. The back arrow reverses the last stage change in this tab if the ticket has stayed unchanged.

**Refunds and cancellations are separate.** Even a full refund leaves the kitchen working. To stop an outstanding order, find its full ticket reference and confirm **Annuler sans rembourser**. A cancellation leaves the cash balance unchanged. Neither action puts items back into stock. [Review a correction](interfaces.md#refunds).

## Pickup

The public screen displays the restaurant name and numbers grouped by status. Guests see no order contents, notes, prices or staff controls. Collection removes the number from both live boards. The sale stays in management history.

![Orders 346 and 345 ready for pickup, with four more being prepared](screenshots/pickup.png)

| On the receipt | What it does |
| --- | --- |
| Short number | Matches the kitchen card and pickup screen. |
| Upper QR and full reference | Lets staff find the exact ticket for a correction. |
| Lower QR under **Suivre ma commande** | Opens only this order’s status. Anyone holding the link can see the restaurant, number and stage for up to 24 hours after payment. |

On the local demo, click the lower QR on **Ticket client** to try tracking on this computer. The link stops working when the demo is discarded. The individual view shows when to present the number and confirms collection or cancellation. While connected, the shared displays check for updates about every two seconds and the individual view every four seconds.

| Kitchen in dark mode | Individual customer view |
| --- | --- |
| ![Kitchen for a narrow touch screen](screenshots/cook-phone.png) | ![Order 345 ready to collect at Atlas](screenshots/tracking.png) |

## Pair a display

Cashiers open **Service de caisse → Associer un écran**. Managers use **Paramètres → Associer un écran**. Choose **Cuisine** for a cook who needs to update orders, or **Retrait** for the read-only customer screen. Scan on the intended device within 90 seconds. The code works once. Generating a new one replaces the last unused code for this sign-in.

![Manager selecting a kitchen or pickup display before generating the pairing code](screenshots/pairing.png)

A separate tablet or phone needs a trusted HTTPS address that both devices can reach. A phone opening 127.0.0.1 would connect to itself. Keep the default local review on one computer and use separate tabs.

Sign out on the original terminal to disconnect its displays. A server restart also requires a new sign-in and new displays. In a persistent restaurant, orders retain their last recorded stage and checked items. If a connection warning appears, wait for the boards to refresh and check the ticket before trying a stage change again.

## Service times

[See the rush alert in the kitchen and at the till](restaurant-tools.md#kitchen). During a rush, check the expected wait with the kitchen before giving a customer a time.

In **Vue d’ensemble**, open **Bilan du jour** for today's net sales, gross margin, recorded expenses, waste, refunds and highest margin contribution. The briefing flags long waits, negative-margin sales and drawer differences needing review. It always follows today's Casablanca date.

**Heures de pointe** follows the selected report period. Each row groups receipts by the local hour of payment, busiest first. Select an hour to see the matching receipts.

![Daily briefing and rush hours report showing a long wait and three distinct time measurements](screenshots/briefing.png)

| Column | Time measured |
| --- | --- |
| Attente / Wait | Payment to start of cooking |
| Cuisine / Kitchen | Start of cooking to ready |
| Retrait / Pickup | Ready to collected |

The count includes paid tickets. Each mean uses completed intervals and excludes cancelled tickets. A dash means no usable observations. Sales from before the upgrade have no kitchen timings and never enter the live queue.

## Pricing

Open **Menu → Simulateur de marge**. Select a dish, a proposed price and a reference quantity. At a cost of 14.50 MAD, ten tacos sold at 35 MAD contribute 205 MAD. Dropping the price to 30 MAD reduces that contribution to 155 MAD. You would need **14 sales** at the proposed price to match or exceed the original margin.

![Proposed price and minimum quantity needed to match the original margin](screenshots/simulation.png)

The simulation leaves the menu unchanged. It uses current unit cost and excludes discounts, refunds and operating expenses.

## Meals and waste

In **Menu → + Formule repas**, choose at least two units of individual products. The manager sets the selling price. The example meal costs 19 MAD, saves the customer 4 MAD and contributes 26 MAD before discounts. The meal uses one product slot. A meal cannot contain another meal.

![Menu du midi calculated from one portion each of tacos and fries](screenshots/combo.png)

The customer pays for one meal. The kitchen sees its components. The till checks the total needed for meals and separately ordered items together. If only one portion of fries remains, the same sale cannot consume it both ways. Pause or refill the component in **Menu**. Changing its cost affects future sales and preserves the cost saved on older tickets.

In **Stock → Pertes alimentaires**, choose an individual item, enter the quantity and reason and check the value before saving. Two portions of fries at 4.50 MAD record a 9 MAD loss. For a wasted meal, record the components that were actually lost.

![Two overcooked portions recorded in the manager’s food waste history](screenshots/waste.png)

Waste reduces counted units and leaves unlimited items available. Its cost appears separately from sales, recorded expenses and cash. **Marge après dépenses** deducts recorded expenses from gross margin. It cannot account for costs the restaurant has not entered.

## Compare restaurants

1. As super admin, find the restaurant whose **primary owner** should see additional totals. Choose **Comparaisons** on that row.
2. Choose **Accorder l’accès** next to a second restaurant and confirm. In this example the owner of Atlas can see Medina's totals. Use **Retirer l’accès** to revoke that permission.
3. Sign in as the primary owner at Atlas. Open **Vue d’ensemble → Mes restaurants** and select the report dates. The total line includes the home restaurant and every authorized active restaurant.

![Platform comparison access for the primary owner of Atlas](screenshots/grants.png)

![Two authorized restaurants and combined period totals](screenshots/portfolio.png)

Each grant works in one direction on this installation. Other administrators and cashiers do not inherit the permission. Comparison access provides read-only daily totals. Individual receipts, employees, product details and editing stay within each restaurant. Suspending a restaurant hides it from comparisons until reactivation. Revocation removes access at the server. An open dashboard normally refreshes within 15 seconds.
