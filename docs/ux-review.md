# Interface review · 28 December 2026

These were the starting proposals for the pilot. The [current interface guide](interfaces.md) illustrates the updated checkout, correction review, reporting and onboarding flows. The review used synthetic accounts in Chromium, with a 1366 × 768 desktop and a 390 × 844 mobile viewport.

## 1. Keep cash and change in view

**Observed.** In **Démo caisse**, select **Tacos poulet** twice, **Frites maison** once and **À emporter**. Set the tender to 100 MAD and return to the top of the page. At 1366 × 768, change started at y = 786 and **Encaisser** at y = 823. Both required scrolling. Selecting 50 MAD instead disabled payment and displayed a dash.

**Proposal.** Let the ticket lines scroll independently. Keep total, tender, change and the payment button together at the bottom of the ticket. On mobile, use **Voir le ticket** to open a full-height ticket with a clear way back. Keep stock quantities, notes, discounts and retry states available in an implementation.

| Tender for an 84 MAD order | Feedback | Payment |
|---|---|---|
| Empty | À recevoir 84,00 MAD | Disabled |
| 50 MAD | Il manque 34,00 MAD | Disabled |
| 84 MAD | À rendre 0,00 MAD | Enabled |
| 100 MAD | À rendre 16,00 MAD | Enabled |

**Check next.** Repeat with a long basket, an open discount form, a phone keyboard and a lost payment response. A retry must still use the original ticket. Compare scrolls and amount errors in the operator trial.

Sources include [ticket layout](../web/till.html#L99-L126), [tender logic](../web/app.mjs#L251-L271) and [mobile shortcut](../web/style.css#L109-L117).

## 2. Review a correction before submitting

**Observed.** The last-ticket shortcut fills the reference. Refund, cancellation and drawer logging share one form. A valid action button submits immediately. Cancelling alone does not return cash.

**Proposal.** Move drawer logging to **Service de caisse**. Keep copy and recent tickets. For an exact reference, preview the time, items, amount already refunded and remaining refundable amount within the signed-in restaurant. Show only the selected ticket and exclude costs and daily totals. Make the final choice explicit with **Rembourser 5,00 MAD** or **Annuler sans rembourser**. Preserve the existing reason and retry safeguards.

Sources include [the correction form](../web/site.html#L290-L307) and [submission logic](../web/operations.mjs#L29-L68).

## 3. Put today’s exceptions first for the owner

**Observed.** The overview starts at seven days. In the desktop demo the stock list began at y = 788, beneath the initial screen.

**Proposal.** Add **Aujourd’hui** using Casablanca time. Above the charts show a short **À traiter** row only when action is needed. Link each stockout to its product and each unreviewed difference to the corresponding service. Keep these details in management only.

Sources include [period controls](../web/site.html#L118-L124) and [overview lists](../web/site.mjs#L315-L324).

## 4. Show the next setup step for each restaurant

**Observed.** Platform rows already show access status, plan and cashier count. The owner can add a cashier from the overview.

**Proposal.** Flag active restaurants with zero cashiers as **Caissier à ajouter**. Give owners a short setup checklist for the first product, first cashier and first completed sale. Hide completed setup guidance. Keep financial data out of the platform directory.

See [platform rows](../web/site.mjs#L101-L131) and [owner shortcuts](../web/site.mjs#L315-L322).
