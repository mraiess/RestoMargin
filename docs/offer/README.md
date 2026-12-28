# Would the lunch deal earn more?

[Run the local experiment](#reproduce-the-example) · [Current owner tools](../live-service.md) · [Return to RestoMargin](../../README.md)

A profitable meal can still lower the restaurant’s total margin. Try **Tester à 46 MAD**, reset, then try **Prévoir 18 portions**. Change the middle slider to see what happens if fewer customers want fries at the new price.

![French lunch simulation showing sales up by 20 MAD and gross margin down by 7 MAD](offer.png)

## What the numbers mean

The fictional lunch has 40 taco orders at 35 MAD each. A taco costs 14.50 MAD. Ten customers normally buy fries for an extra 14 MAD. Each portion costs 4.50 MAD. This gives 1,540 MAD in sales and 915 MAD in gross margin without a meal deal.

All 40 customers still buy tacos in the simulation. The ten usual fries buyers receive the discount first. Another twelve customers would like fries. With sixteen portions available, only six more can get them. The remaining customers buy the taco alone. Demand stays fixed when the price changes, so test lower interest as well.

| Meal price | Portions available | Extra fries sold | Change in sales | Change in gross margin |
| ---: | ---: | ---: | ---: | ---: |
| 45 MAD | 16 | 6 | +20 MAD | −7 MAD |
| 46 MAD | 16 | 6 | +36 MAD | +9 MAD |
| 45 MAD | 18 | 8 | +40 MAD | +4 MAD |

At 45 MAD, the ten usual buyers save 40 MAD in total. Six extra portions add 33 MAD of margin. The difference is a loss of 7 MAD relative to the original lunch. With 16 meals sold, the minimum price that preserves gross margin is 45.44 MAD, rounded up to the nearest centime. Higher prices may reduce demand. Preparation time, waste and operating expenses are outside this model.

## How the website uses the experiment

The [integrated planner](../restaurant-tools.md#test-a-meal-deal) reads two menu items and historical full-price baskets. The manager can edit expected demand and available portions before deciding whether to change the menu. Compare the assumptions with actual lunch service.

The [counter screen](../restaurant-tools.md#cashier), [kitchen estimates](../restaurant-tools.md#kitchen) and [margin explanations](../restaurant-tools.md#explain-a-margin-change) are in the main website. The standalone exercise on this page still uses only fictional data.

## Reproduce the example

From the repository root with dependencies installed, start the isolated preview with `node docs/offer/preview.mjs`. It listens only on 127.0.0.1 port 3220. The main application remains on port 3200. The preview uses existing local artwork, Manrope and Lucide.

Run `node docs/offer/check.mjs` for the 9,610 price, quantity and stock combinations plus the French and English controls, keyboard changes, mobile summary, sampled accessibility checks and five browser widths. The preview is outside the runtime archives.
