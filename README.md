![RestoMargin — Du comptoir à la marge](docs/banner.svg)

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="docs/interfaces.md"><strong>Interface tour</strong></a> ·
  <a href="docs/fiche-pilote.pdf"><strong>French pilot sheets</strong></a> ·
  <a href="docs/README.md"><strong>Documentation</strong></a>
</p>

**RestoMargin** is a French and English point of sale for fast-food restaurants in Morocco. Cashiers take orders and give change in MAD. Owners can follow each ticket through stock movements, cash reconciliation and gross margin.

| [Cashier · Caisse](docs/interfaces.md#checkout) | [Owner · Vue d’ensemble](docs/interfaces.md#management) |
| :--- | :--- |
| [![Takeaway order with 16 MAD change](docs/screenshots/checkout.png)](docs/screenshots/checkout.png) | [![Seven-day sales trend, gross margin and items sold](docs/screenshots/overview.png)](docs/screenshots/overview.png) |
| Add extras, record kitchen notes and collect cash before preparation. | Compare sales and margin, check low stock and investigate individual tickets. |

## Quick start

Install **Node.js 24+** and **npm**, then run these commands in a terminal.

```sh
git clone https://github.com/mraiess/RestoMargin.git
cd RestoMargin
npm ci
npm start
```

Open **[127.0.0.1:3200](http://127.0.0.1:3200/)** and choose **Démo caisse** or **Démo gestion**. Select **FR** or **EN** before signing in. The moon button switches themes. Each demo opens a separate temporary restaurant. Use sample data only.

### Try a sale in Démo caisse

1. Choose **À emporter**. Tap **Tacos poulet** twice and **Frites maison** once.
2. Enter **100 MAD** in **Espèces reçues**. Check the change before selecting **Encaisser**.
3. Select **Copier la référence** to keep the ticket number. For an immediate correction, **Annulation ou remboursement** opens the form with the reference filled in.

| Order | Total | Cash received | Change |
| :--- | ---: | ---: | ---: |
| 2 × 35 MAD + 1 × 14 MAD | **84 MAD** | 100 MAD | **16 MAD** |

[Hold a numbered order](docs/interfaces.md#numbered-orders) · [See mobile checkout](docs/interfaces.md#on-a-phone) · [Refund a ticket](docs/interfaces.md#refunds) · [Close a shift](docs/interfaces.md#closing)

## Set up a restaurant

Only the **super admin** can create a restaurant. On a fresh installation, [create the platform account](docs/operations.md#platform-administration) first. Everyone uses the same sign-in page. The assigned role determines the opening screen.

| Role | First screen | What to do there |
| :--- | :--- | :--- |
| Super admin | [Gestion des restaurants](docs/interfaces.md#platform) | Create the restaurant and its owner, set plan limits or suspend access. |
| Owner or administrator | [Vue d’ensemble](docs/interfaces.md#management) | Set prices and costs, add cashiers under **Équipe** and review cash differences. |
| Cashier | [Caisse](docs/interfaces.md#checkout) | Sell, discount, refund and count the drawer. Daily revenue and product costs stay private. |

To trace a sale from checkout to the owner dashboard, use two accounts at the **same restaurant**. The [sample shift walkthrough](docs/walkthrough.md#restaurant-website) includes expected stock and margin figures.

## Menu and profit decisions · 28 December 2026

**Ingredient decision · 28 December 2026** Recipes control stock only. Managers set the cost of each dish directly in Menu. Recipe edits, counts and refills leave costs unchanged.

New items are unlimited by default. Managers can opt into quantity tracking, refill counted items or pause a dish. Each tap adds one unit to the bill. Cashiers cannot edit the menu or view costs. Selecting **Mettre en attente** saves a numbered order. The cashier can reopen it and keep adding dishes. Confirmed payment clears it from **Commandes en cours** and keeps its number on the receipt.

Managers can check open orders, search paid orders by number or payment hour, and compare gross margin with the amount remaining after recorded expenses. Single-day charts summarize each hour in Casablanca. The pilot uses French and English, MAD and a light or dark theme.

## Service and management decisions · 28 December 2026

Cashiers and managers may launch limited kitchen and customer screens. Only confirmed payments go to the kitchen. A refund leaves preparation active, even if the entire amount is refunded. Explicit cancellation stops an outstanding order. A super admin can grant a restaurant’s primary owner read-only comparisons for explicitly selected restaurants. Restaurants remain isolated by default.

## Follow a paid order

1. In **Démo caisse**, open **Cuisine**. From that tab, open **Écran de retrait**. Allow pop-ups for this site.
2. Return to the till, enter a sale and confirm payment. Look for the same short number on both screens. **Ticket client** includes a second QR code for tracking just that order.
3. In the kitchen, choose **Commencer**, **Marquer prête** and **Remise au client**. Watch the number change sides on the pickup screen and disappear at collection.

[![Live kitchen with six paid sample orders, prep totals, notes and timers](docs/screenshots/kitchen.png)](docs/live-service.md)

For a separate tablet, use **Associer un écran** in **Service de caisse** or **Paramètres**. Each code works once for 90 seconds. A second device needs the same reachable HTTPS address. The default loopback address works on this computer only.

| Manager question | Open |
| :--- | :--- |
| When are customers waiting longest? | [Bilan du jour and Heures de pointe](docs/live-service.md#service-times) |
| How many sales would match today's margin at a lower price? | [Simulateur de marge](docs/live-service.md#pricing) |
| What happens to fries sold in a meal or lost during prep? | [Formule repas and Pertes alimentaires](docs/live-service.md#meals-and-waste) |
| How do my restaurants compare over the same dates? | [Mes restaurants and super admin permissions](docs/live-service.md#compare-restaurants) |

## Try the new restaurant tools

[Illustrated walkthrough with twelve screenshots](docs/restaurant-tools.md) · [French demo](http://127.0.0.1:3200/?lang=fr) · [English demo](http://127.0.0.1:3200/?lang=en)

| [At the counter](docs/restaurant-tools.md#cashier) | [In management](docs/restaurant-tools.md#test-a-meal-deal) |
| --- | --- |
| [![French check with an extra, exclusion, change and wait](docs/screenshots/counter.png)](docs/screenshots/counter.png) | [![Meal pricing with an editable demand and stock limit](docs/screenshots/deal.png)](docs/screenshots/deal.png) |
| Customers can check their order and change. The cashier confirms payment. | A 45 MAD meal can raise sales by 20 MAD and reduce gross margin by 7 MAD. Try 46 MAD to see what changes. |

- **Caisse** → Open **Service de caisse → Écran client**, tap **Tacos poulet**, accept the suggested fries and enter 50 MAD. The demo shows how a guest checks the 49 MAD order.
- **Cuisine** → [Signal a rush](docs/restaurant-tools.md#kitchen) for up to 15 minutes. Staff see an alert at the till. Wait estimates use recent orders with comparable queues and disappear when evidence is thin.
- **Vue d’ensemble** → Investigate the [change in margin](docs/restaurant-tools.md#explain-a-margin-change), open the receipts and check which dishes contributed most. **Tickets → Revoir un service** replays events in order.
- **Stock** → [Link ingredients](docs/restaurant-tools.md#stock-and-recipes) to dishes and refill them. **Paramètres** sets the logo, accent colour, receipt message and optional extras.
- **Super admin** → [État de la plateforme](docs/restaurant-tools.md#super-admin) shows the build, activity, reporting and verified backup status.

## Pilot status

The promotion planner uses the restaurant’s menu and sales history. Demand assumptions are editable. A simulation never changes a price or sends an order. The [standalone example](docs/offer/README.md) remains available for practice.

The pilot covers one site and one active till. The installable web app uses a local Node.js service and SQLite. If remote reporting disconnects, checkout can continue while the local service is running. Check the [last synchronization time](docs/interfaces.md#monitor-remotely) before reconciling remote totals.

> [!IMPORTANT]
> This build is for testing. Operator acceptance, physical device checks and production hosting remain open. Kitchen printing is optional and live billing is disabled.

## Documentation

Using the runtime archive? Open the [full documentation on GitHub](https://github.com/mraiess/RestoMargin/tree/main/docs) for screenshots and guides.

| For | Guides |
| :--- | :--- |
| Restaurant teams | [Interface guide](docs/interfaces.md) · [Kitchen and owner tools](docs/live-service.md) · [Printable pilot exercise](docs/fiche-pilote.pdf) · [Cash review](docs/operations.md#review-cash) |
| Operators | [Installation and deployment](docs/operations.md) · [Backup and restore](docs/operations.md#backup-and-restore-drill) · [Diagnostics](docs/diagnostics.md) |
| Developers | [Code map](docs/development.md) · [Setup and testing](docs/walkthrough.md) · [Contributor instructions](AGENTS.md) |
| Project planning | [Approved scope](docs/decisions.md) · [Task board](TODO.md) · [Change history](PROGRESS.md) |

Run `npm run check` for type checks, lint, automated tests, board validation and packaging. Run `npm run verify` to include Chromium scenarios and the HTTPS restore drill.
