![RestoMargin — Du comptoir à la marge](docs/banner.svg)

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> ·
  <a href="docs/interfaces.md"><strong>Interface tour</strong></a> ·
  <a href="docs/fiche-pilote.pdf"><strong>French pilot sheets</strong></a> ·
  <a href="docs/README.md"><strong>Documentation</strong></a>
</p>

**RestoMargin** is a French-language point of sale for fast-food restaurants in Morocco. Cashiers take orders and give change in MAD. Owners can follow each ticket through stock movements, cash reconciliation and gross margin.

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

Open **[127.0.0.1:3200](http://127.0.0.1:3200/)** and choose **Démo caisse** or **Démo gestion**. Each demo opens a separate temporary restaurant. Use sample data only.

### Try a sale in Démo caisse

1. Choose **À emporter**. Tap **Tacos poulet** twice and **Frites maison** once.
2. Enter **100 MAD** in **Espèces reçues**. Check the change before selecting **Encaisser**.
3. Select **Copier la référence** to keep the ticket number. For an immediate correction, **Annulation ou remboursement** opens the form with the reference filled in.

| Order | Total | Cash received | Change |
| :--- | ---: | ---: | ---: |
| 2 × 35 MAD + 1 × 14 MAD | **84 MAD** | 100 MAD | **16 MAD** |

[See mobile checkout](docs/interfaces.md#on-a-phone) · [Refund a ticket](docs/interfaces.md#refunds) · [Close a shift](docs/interfaces.md#closing)

## Set up a restaurant

Only the **super admin** can create a restaurant. On a fresh installation, [create the platform account](docs/operations.md#platform-administration) first. Everyone uses the same sign-in page. The assigned role determines the opening screen.

| Role | First screen | What to do there |
| :--- | :--- | :--- |
| Super admin | [Gestion des restaurants](docs/interfaces.md#platform) | Create the restaurant and its owner, set plan limits or suspend access. |
| Owner or administrator | [Vue d’ensemble](docs/interfaces.md#management) | Set prices and costs, add cashiers under **Équipe** and review cash differences. |
| Cashier | [Caisse](docs/interfaces.md#checkout) | Sell, discount, refund and count the drawer. Daily revenue and product costs stay private. |

To trace a sale from checkout to the owner dashboard, use two accounts at the **same restaurant**. The [sample shift walkthrough](docs/walkthrough.md#restaurant-website) includes expected stock and margin figures.

## Pilot status

The pilot covers one site and one active till. The installable web app uses a local Node.js service and SQLite. If remote reporting disconnects, checkout can continue while the local service is running. Check the [last synchronization time](docs/interfaces.md#monitor-remotely) before reconciling remote totals.

> [!IMPORTANT]
> This build is for testing. Operator acceptance, physical device checks and production hosting remain open. Kitchen printing is optional and live billing is disabled.

## Documentation

Using the runtime archive? Open the [full documentation on GitHub](https://github.com/mraiess/RestoMargin/tree/main/docs) for screenshots and guides.

| For | Guides |
| :--- | :--- |
| Restaurant teams | [17 illustrated views](docs/interfaces.md) · [Printable pilot exercise](docs/fiche-pilote.pdf) · [Cash review](docs/operations.md#review-cash) |
| Operators | [Installation and deployment](docs/operations.md) · [Backup and restore](docs/operations.md#backup-and-restore-drill) · [Diagnostics](docs/diagnostics.md) |
| Developers | [Code map](docs/development.md) · [Setup and testing](docs/walkthrough.md) · [Contributor instructions](AGENTS.md) |
| Project planning | [Approved scope](docs/decisions.md) · [Task board](TODO.md) · [Change history](PROGRESS.md) |

Run `npm run check` for type checks, lint, automated tests, board validation and packaging. Run `npm run verify` to include Chromium scenarios and the HTTPS restore drill.
