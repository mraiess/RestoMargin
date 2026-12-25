# RestoMargin interface guide

[Platform](#platform) · [Management](#management) · [Checkout](#checkout) · [Refunds](#refunds) · [Closing](#closing) · [Reports](#reports)

These Chromium screenshots use fictional restaurants and MAD amounts. Phone views use emulated screen sizes. The owner and cashier demos have separate data. To follow a sale across roles, use accounts in the same test restaurant.

## Sign in

Enter the email and password issued for your account and choose **Se connecter**. Super admins land on the restaurant list, administrators on the dashboard and cashiers at checkout. Use **Démo gestion** or **Démo caisse** to explore without credentials.

![Sign-in screen with two demo options](screenshots/login.png)

## Platform

Only the super admin can create restaurants. Under **Nouveau restaurant**, enter the restaurant name and the owner's contact and login details. Select **Créer le compte administrateur**. Check the new row before handing over access. **Gérer** opens that restaurant's management view.

![Super admin restaurant directory and owner creation form](screenshots/platform.png)

### Set limits

Choose **Formule** on the restaurant row. Enter the plan name, active account limit excluding the owner, product limit and reason. Choose **Enregistrer**. These limits do not trigger billing.

![Plan dialog with both quotas and a required reason](screenshots/plan.png)

## Management

In **Vue d’ensemble**, choose 7, 30 or 90 days. Compare net sales and gross margin on the left, then check which products account for the units sold on the right. Review low stock before service.

![Owner dashboard with margin trend and product mix](screenshots/overview.png)

### Give a cashier access

Open **Équipe**, leave **Caissier** selected, enter the employee's name, unique email and password, then choose **Créer l’accès**. Use **Administrateur** only for staff who should manage the restaurant and see margins.

![Team form with cashier selected and account controls below](screenshots/team.png)

### Prepare the menu

Use **Nouveau produit** in **Produits** to add a menu item. Verify its purchase cost, sale price and available units. Choose **Modifier** to correct an existing item.

![Product prices, costs and available stock](screenshots/catalog.png)

### Check restaurant settings

In **Paramètres**, compare active members and products against the plan limits before adding more. Check the restaurant name before saving a change.

![Plan usage, restaurant name and sessions](screenshots/settings.png)

## Checkout

Open **Service de caisse** to record the float before selling. Choose **À emporter** for takeaway. Tap **Tacos poulet** twice and **Frites maison** once. The total is 84 MAD. Enter 100 MAD under **Espèces reçues** and check that **À rendre** shows 16 MAD before selecting **Encaisser**.

![Three items and 16 MAD change at the till](screenshots/checkout.png)

### On a phone

Tap **Voir le ticket** at the bottom of the product list to check quantities, enter cash received and confirm payment.

| Choose items | Review the basket |
|---|---|
| ![Mobile menu and ticket shortcut](screenshots/phone.png) | ![Mobile basket and payment controls](screenshots/basket.png) |

## Refunds

After payment, choose **Copier la référence** to save the ticket number. For an immediate correction, **Annulation ou remboursement** fills in the reference for you.

![Last paid ticket with copy and correction buttons](screenshots/paid.png)

For an older sale, paste its reference into **Référence du ticket**. Verify the ticket before proceeding. For a partial refund, enter the amount in MAD and the reason, then choose **Rembourser**. The example shows 5 MAD ready to submit. **Annuler le ticket** cancels the entire sale. Neither operation restores stock automatically.

![Refund form with the same ticket reference and a reason](screenshots/refund.png)

## Closing

Record each cash expense with its amount and reason under **Sortie d’espèces**. At the end of service, count the drawer without seeing the expected balance. Enter the count, confirm and choose **Clôturer le service**.

![Cashier expense and blind close forms](screenshots/service.png)

The administrator opens **Caisse** to review the service history and investigate differences. The dated cash control records an observation separately from closing the service. See [cash review instructions](operations.md#review-cash).

![Administrator cash journal and reconciliation form](screenshots/cashReview.png)

## Reports

### Trace a sale

In **Tickets**, filter by date, reference, cashier or product. Select **Voir le ticket** to inspect a sale. **Exporter en CSV** includes the complete matching tickets. Refunds appear against the sale date here and the payout date in the cash journal.

![Ticket filters, export and individual sales](screenshots/sales.png)

### Explain a stock change

Under **Stock**, search by product or reference. Follow **Voir le ticket** on a sale to check the quantity deducted.

![Stock movements and links to sales](screenshots/stockHistory.png)

### Monitor remotely

On the optional remote receiver, check **Dernière synchronisation** before interpreting totals. During an outage the displayed activity can lag behind the till. Wait for synchronization to finish before reconciling figures.

![Remote phone report showing one sale and its gross margin](screenshots/remote-phone.png)

[Documentation index](README.md) · [French pilot exercise](fiche-pilote.pdf)
