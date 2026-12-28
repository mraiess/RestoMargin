# RestoMargin interface guide

[Platform](#platform) · [Management](#management) · [Checkout](#checkout) · [Refunds](#refunds) · [Closing](#closing) · [Reports](#reports) · [Kitchen and owner tools](live-service.md) · [New restaurant tools](restaurant-tools.md)

These Chromium screenshots use fictional restaurants and MAD amounts. Phone views use emulated screen sizes. The owner and cashier demos have separate data. To follow a sale across roles, use accounts in the same test restaurant.

## Sign in

Enter the email and password issued for your account and choose **Se connecter**. Super admins land on the restaurant list, administrators on the dashboard and cashiers at checkout. Use **Démo gestion** or **Démo caisse** to explore without credentials.

![Sign-in screen with two demo options](screenshots/login.png)

Select **FR** or **EN** before sign-in. The moon button toggles the light or dark theme at any time. Preferences stay on this device. Product names, categories and notes stay as the restaurant entered them.

![English cashier view with a short tender in dark mode](screenshots/dark.png)

## Platform

[Check platform health](restaurant-tools.md#super-admin) before reviewing the reporting connection or the latest backup record.

Only the super admin can create restaurants. Under **Nouveau restaurant**, enter the restaurant name and the owner's contact and login details. Select **Créer le compte administrateur**. The setup checklist flags a missing menu, cashier or first sale. Check the new row before handing over access. **Gérer** opens that restaurant's management view.

![Super admin restaurant directory and owner creation form](screenshots/platform.png)

See [comparison access](live-service.md#compare-restaurants) to grant one primary owner read-only totals from another restaurant.

### Set limits

Choose **Formule** on the restaurant row. Enter the plan name, active account limit excluding the owner, product limit and reason. Choose **Enregistrer**. These limits do not trigger billing.

![Plan dialog with both quotas and a required reason](screenshots/plan.png)

## Management

Open the [manager walkthrough](restaurant-tools.md#manager) for recipe limits, branding, meal promotions, margin analysis and shift replay.

In **Vue d’ensemble**, select today, this week, month or year, a rolling 7, 30 or 90 days, or **Dates personnalisées**. A single day shows hours. Weeks start on Monday. Compare net sales and gross margin on the left, then check which products account for the units sold on the right. Review low stock before service.

![Owner dashboard with margin trend and product mix](screenshots/overview.png)

**Marge brute** is net sales minus the costs recorded at the time of sale. **Marge après dépenses** also deducts expenses logged in the selected period. Unrecorded costs such as rent or wages are excluded. Refunds adjust the original sale date here. The cash journal uses the actual payout date.

![English dashboard and expenses in dark mode](screenshots/eng.png)

**Marge par plat** ranks items by their total contribution in MAD. Discounts and refunds are apportioned by item selling price. Older mixed tickets with no individual cost records are left out of the ranking and included in the overall totals.

![Dish ranking by margin contribution](screenshots/ranking.png)

Open the [daily briefing and rush hours](live-service.md#service-times) to see where customers waited. For menu decisions, try the [price simulator](live-service.md#pricing), [meal builder and waste log](live-service.md#meals-and-waste).

### Give a cashier access

Open **Équipe**, leave **Caissier** selected, enter the employee's name, unique email and password, then choose **Créer l’accès**. Use **Administrateur** only for staff who should manage the restaurant and see margins.

![Team form with cashier selected and account controls below](screenshots/team.png)

### Prepare the menu

In **Menu → Ajouter au menu**, enter the dish name, category, sale price and unit cost. Leave the reference empty for automatic assignment. Leave stock empty for an unlimited dish. Enter a quantity to track individual units. Zero means sold out.

Use **Modifier → Passer en illimité** to stop counting. Use **Mettre en pause** to suspend sales without changing any count. Cashiers can refresh the menu immediately or wait for the automatic refresh, normally within 15 seconds.

![Product prices, costs and available stock](screenshots/catalog.png)

Choose **Réapprovisionner** on a tracked item. Enter the units received and a reason. Adding 24 to 4 makes 28. A concurrent stock change requires a refresh before retrying.

![Additive stock refill for an existing drink](screenshots/refill.png)

### Check restaurant settings

In **Paramètres**, compare active members and products against the plan limits before adding more. Check the restaurant name before saving a change.

![Plan usage, restaurant name and sessions](screenshots/settings.png)

## Checkout

The [customer counter](restaurant-tools.md#cashier) can display a draft before payment. Pickup and preparation only show paid orders.

Open **Service de caisse** to record the float before selling. Choose **À emporter** for takeaway. Tap **Tacos poulet** twice and **Frites maison** once. The total is 84 MAD. Enter 100 MAD under **Espèces reçues** and check that **À rendre** shows 16 MAD before selecting **Encaisser**.

![Three items and 16 MAD change at the till](screenshots/checkout.png)

### Numbered orders

1. Tap a dish again to increase the quantity on the same line. Use the star by the search field to select favorites. Tap the star again to finish.
2. Choose **Mettre en attente** before payment. The server assigns an order number and frees the till for the next order. No money or stock moves yet.
3. Open **Commandes en cours** under the same cashier account and select the number. Review current prices and availability. Edit the bill, then choose **Enregistrer la commande** to put it back or **Encaisser** to take payment.
4. Confirmed payment clears the open order. Its number, opening time and payment time stay in **Tickets**. If payment is uncertain, retry that same ticket. **Abandonner la commande** discards an unpaid draft after confirmation. Finish outstanding orders before closing the till.

![An unpaid numbered order ready to resume](screenshots/orders.png)

### On a phone

Tap **Voir le ticket** at the bottom of the product list to check quantities, enter cash received and confirm payment.

| Choose items | Review the basket |
|---|---|
| ![Mobile menu and ticket shortcut](screenshots/phone.png) | ![Mobile basket and payment controls](screenshots/basket.png) |

## Refunds

After payment, choose **Copier la référence** to save the ticket number. For an immediate correction, **Annulation ou remboursement** fills in the reference for you.

![Last paid ticket with copy and correction buttons](screenshots/paid.png)

Choose **Ticket client** to display or print the receipt. The short number is for pickup. The upper QR contains the full reference used for corrections. The lower **Suivre ma commande** QR opens a [private order status page](live-service.md#pickup) for up to 24 hours. On the local demo, click that second code on this computer.

![Customer receipt with an order number, reference QR and customer tracking QR](screenshots/qr.png)

For an older sale, use the photo picker to read a QR image locally or paste its reference into **Référence du ticket**. Verify the ticket before proceeding. For a partial refund, enter the amount in MAD and the reason, then choose **Rembourser**. Review the refundable balance and confirm **Rembourser 5.00 MAD** in this example. **Annuler sans rembourser** records a cancellation without paying out cash. Neither operation restores stock automatically.

![Refund form with the same ticket reference and a reason](screenshots/refund.png)

## Closing

Record each cash expense with its amount and reason under **Sortie d’espèces**. At the end of service, count the drawer without seeing the expected balance. Enter the count, confirm and choose **Clôturer le service**.

![Cashier expense and blind close forms](screenshots/service.png)

The administrator opens **Caisse** to review the service history and investigate differences. The dated cash control records an observation separately from closing the service. See [cash review instructions](operations.md#review-cash).

![Administrator cash journal and reconciliation form](screenshots/cashReview.png)

## Reports

### Trace a sale

In **Tickets**, review open orders by start time. Filter paid orders by date and **Heure de paiement** in Casablanca. Search by number such as `#354`, full reference, cashier or product. Select **Voir le ticket** to inspect a sale. A search for `#1` selects exactly order 1. **Exporter en CSV** includes the complete matching tickets, with the order number and local payment time. Refunds appear against the sale date here and the payout date in the cash journal.

![Ticket filters, export and individual sales](screenshots/sales.png)

### Explain a stock change

Under **Stock**, search by product or reference. Follow **Voir le ticket** on a sale to check the quantity deducted.

![Stock movements and links to sales](screenshots/stockHistory.png)

### Monitor remotely

On the optional remote receiver, check **Dernière synchronisation** before interpreting totals. During an outage the displayed activity can lag behind the till. Wait for synchronization to finish before reconciling figures.

![Remote phone report showing one sale and its gross margin](screenshots/remote-phone.png)

[Documentation index](README.md) · [French pilot exercise](fiche-pilote.pdf)
