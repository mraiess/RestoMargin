# Product decisions and pilot scope

[Back to RestoMargin](../README.md) · [Task board](../TODO.md)

## Confirmed decisions from Mohamed

| ID | Choice | Product requirement |
|---|---|---|
| Q1 | A | Serve snacks and fast food first. |
| Q2 | D | Deliver desktop, web and mobile experiences. Installable web clients approved for the first pilot. |
| Q3 | B | Keep the caisse usable offline and synchronize automatically when reconnected. |
| Q4 | Optional · 2026-12-25 | Thermal kitchen printing is optional. Checkout and the pilot can proceed without a printer. Model and connection remain open. |
| Q5 | Yes | Owner can monitor remotely in real time when connected. Show last synchronization during outages. |
| Q6 | See below | Apply the cashier permissions exactly as recorded. |
| Q7 | A | Basic purchase cost and selling price. Gross margin is sales less purchase cost. Other operating expenses remain separate. |
| Q8 | A | Block a sale when tracked stock is insufficient. No negative-stock override. |
| Q9 | E | Multiple subscription tiers. Pilot quotas are configurable. Commercial entitlements and prices remain open. |
| Q10 | Founder goal | Cover the operator's daily needs and surface useful details they might never think to request. Validate with a pilot. |

### Platform access · 2026-12-25

The founder requires exclusive restaurant creation by the platform super admin. Public registration is closed. The shared login routes the super admin to **Gestion des restaurants**, the owner to restaurant management and the cashier to checkout. The super admin can manage each restaurant, set plan limits, suspend and restore restaurant access. **Gérer** records an audited visit under a dedicated platform identity. **Plateforme** returns to the restaurant list. Restaurant administrators manage only their own team.

### Q16 · Employee access · 2026-12-25

The administrator chooses the role when creating an employee account. Employees assigned to the caisse go directly to checkout after signing in. The two existing permission sets are **Caissier** and **Administrateur**. An administrator has the same restaurant management access as the owner, including revenue, costs and team administration. The primary owner and the current session’s account cannot be suspended from Équipe. Suspending another employee revokes their sessions. Only the super admin can register a new restaurant and its primary owner. Employees use **Connexion**, never a public role selector. The pilot retains these roles and excludes workforce scheduling, payroll and performance tracking.

### Q6 · Cashier permissions

| Action | Cashier |
|---|---|
| Cancel order | Allowed |
| Refund | Allowed |
| Apply discount | Allowed |
| Open cash drawer | Allowed |
| Edit product price | Denied |
| Consult daily revenue | Denied |

On 2026-12-25 the founder requested easy copying and reuse of ticket references for cancellation or refund. Keep sale totals visible on the ticket. Protect daily revenue and costs in server responses, exports, local caches and reports. Record sensitive actions with operator, time, reason and ticket reference where applicable. Additional approval thresholds are suggestions pending a decision.

### Approved pilot · 2026-12-25

Mohamed approved the following scope for the first pilot. This supersedes earlier open choices for this pilot only.

- Q12–14 and Q19 · Cashier enters dine-in or takeaway, paid before preparation. Include extras, exclusions and notes.
- Q15 and Q17 · Blind cashier count. An administrator reviews differences. Till expenses require an amount and a reason.
- Q11, Q16 and Q20–23 · Simple product costing, existing roles, anonymous orders, one restaurant site, French, MAD and no supplier module.
- Q18 · One optional kitchen slip. No printer is required for the pilot.
- Q2, Q9 and Q24 · Installable web clients. Configurable plans with no live billing. No support access to restaurant records. No commercial prices approved.

## Working assumptions and boundaries

- Use MAD integer centimes in the demo and count sellable product units. This implements Q7 and Q8 together. Tracking shared chicken across several dishes would require ingredient quantities. No recipe mode has been approved.
- Prototype one till first. Two disconnected tills cannot both guarantee exclusive use of the last unit without coordination or separate stock allocations. Resolve Q25 before committing to offline multi-till architecture.
- Use French, Africa/Casablanca and a single site for this pilot. The installable browser clients share the Node and SQLite service. Hardware and production hosting remain separate decisions.
- The original brief is a historical idea list. The confirmed decisions here govern pilot scope. In particular, ignore the older negative-stock override, mandatory advanced recipe work and upfront interview. Keep unapproved modules out of the active build.
- Candidate pilot measure for Q10 is the time needed to reconcile a shift and explain discrepancies. Measure the current process before setting a target or claiming savings.

## Original interview options · Q11–Q25

See the approved pilot above for current answers. Q25 and expansion beyond that scope remain open.

| ID | Decision area | Options |
|---|---|---|
| Q11 | Expand beyond basic costs? | A simple only, B ingredient recipes, C both modes. Keep Q7 for now. |
| Q12 | Who enters orders? | A cashier, B add mobile waiters, C add table QR, D add online store, E by plan |
| Q13 | Payment time | A before prep, B after, C by order type, D owner setting |
| Q14 | Channels, select several | A dine-in, B takeaway, C internal delivery, D external delivery, E scheduled, F telephone, G pickup |
| Q15 | Drawer closure | A expected shown, B blind, C manager only, D count then manager review of differences |
| Q16 | Further staff scope | A existing roles only, B add shifts, C add attendance and pay, D add performance |
| Q17 | Till expenses | A unrestricted, B reason and amount, C optional receipt as well, D manager approval |
| Q18 | Thermal routing if enabled | A one slip, B by station, C configurable |
| Q19 | Customization | Extras, exclusions, sauces, portions, combos, notes and offers. Choose supported rules. |
| Q20 | Customers | A anonymous, B contact details, C history and loyalty, D debt and promotions too |
| Q21 | Multiple branches | Shared account, comparisons, stock transfers, local managers, pricing and consolidated reporting |
| Q22 | Localization | French, Arabic RTL, English, Spanish, MAD or other currency, themes |
| Q23 | Suppliers | Balances, payments, reminders, comparisons, invoices and cost alerts |
| Q24 | Plans | Prior examples of 99, 199 and 349 MAD monthly are unapproved. Decide features and limits. |
| Q25 | Two offline tills, one unit | A reconcile later conflicts with Q8, B local network coordination, C one active till, D preallocated quantities |

## Delivery sequence

1. Prove the basic stock, cash and role rules with repeatable tests.
2. Add durable records and a usable cashier checkout. Keep orders, payment, printing and stock effects separately traceable. Retry a sale without duplicating payment.
3. Demonstrate outage recovery and remote owner reporting. Verify thermal output on the chosen device only if printing is enabled.
4. Deliver each client, then pilot with real operators after access, isolation, restore, receipt and local requirements have been reviewed. Validate pricing before activating subscriptions.
