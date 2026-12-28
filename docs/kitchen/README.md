# Standalone kitchen concept

For paid orders from the cashier, use [the integrated kitchen and pickup screens](../live-service.md). The earlier concept below runs on its own port.

This is an interactive design proposal for RestoMargin. It uses six fictional orders and runs independently of the restaurant website. No ticket, stock movement, account or payment in the pilot can be changed here.

From a source checkout with dependencies installed, run `node docs/kitchen/preview.mjs`. Open [the kitchen board](http://127.0.0.1:3210/) and use **Pickup display** to open [the customer view](http://127.0.0.1:3210/pickup) in another tab of the same browser profile. Put the tabs side by side. Both views have French and English controls.

![Kitchen board showing six orders and the combined quantities to prepare](board.png)

## Try a lunch rush

1. Tap **Fries** in the top row. Four portions are needed across orders 348, 349 and 350. Tap the filter again to show all orders.
2. Check off the two portions on 350. Two remain across the other tickets. The instruction to leave out onions stays on 350.
3. Select **Mark ready** on 348. Watch the number move to the customer pickup area. **Picked up** removes it. The back arrow undoes one action.
4. Select **Simulate sale** to add the next paid order. On a phone, use the three tabs to switch stages. The circular arrow resets the demo.

![French pickup display with ready numbers and numbers still being prepared](pickup.png)

## Design boundaries

The existing unpaid queue still clears on payment. The proposed kitchen queue starts from paid orders and keeps the same short number until handoff. The red timer at ten minutes is an example for review. Once ready, the timer measures the wait for collection. Checking a dish is optional. The cook confirms the whole ticket with **Mark ready**.

The preview uses local browser storage and tab events. Reloading after an hour without changes starts a fresh sample. This demonstrates the handoff on one computer. A separate phone or TV would need a restaurant-scoped connection with its own permissions. Only synthetic data belongs here. The customer view hides order contents in the interface and shares the same demo origin.

Run `node docs/kitchen/check.mjs` with Chromium installed to test the two-tab workflow, undo, quantities, reload, accessibility and viewport widths. This preview is excluded from the pilot archives.

## Next experiments

- **Rush replay for the manager.** Join payment, ready and collection times by order number. Compare time to cook with time waiting at the counter in each half-hour. An order that took four minutes to cook and six to collect suggests investigating pickup first.
- **Combo margin calculator.** Use current menu prices and recorded costs to compare the margin on a bundle with selling the same dishes separately. Show how many extra bundles would offset a discount before the manager changes a price.
