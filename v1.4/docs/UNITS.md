# Check the basis before trusting a number

Mendline 1.4 expects ordered individual items, a major-currency price for one item and the date the order was placed. A numeric match cannot establish these meanings. A supplier quantity of two cartons and an approved quantity of two pieces could produce identical numbers throughout a subtotal check.

## Replay the two regressions

From the extracted directory, run these commands separately using Node.js 24. All input files below are synthetic. The first three commands intentionally return exit code 3 and write no orders. The fourth checks a clean control and returns 0. The last runs the focused tests.

```sh
node cli/mendline.cjs samples/price-per-100.csv --strict
node cli/mendline.cjs samples/price-per-100.csv --map unit_price=5
node cli/guard.cjs samples/guard-cartons.csv samples/guard-reference.csv --subtotal "USD 773.50"
node cli/guard.cjs samples/guard-clean.csv samples/guard-reference.csv --subtotal "USD 773.50"
node --test tests/units.test.cjs
```

| Synthetic input | Problem with v1.3 | v1.4 action |
| --- | --- | --- |
| Unit price per 100 = 1250 USD | The ordinary strict command emitted 1250.00 as the unit price. If this is a price for exactly 100 items, it implies 12.50 per item. | Hold the full feed at assignment, including after a price pin. |
| Quantity (cartons) | The line guard matched 10/10 lines against the same numeric values, despite a possible difference in the unit. | Hold the source before consulting approval lines. |
| Corrected order | Both prices can be interpreted, but only column 5 matches 773.50 USD. | Check every line against approval, then allow export. |

## How to handle a hold

1. Verify the unit, pack size, effective date and price basis with an accountable supplier contact. One supplier's carton may contain a different number of items for every SKU.
2. Correct the quantity, amounts and labels in the upstream source. Do not strip the qualifier or apply a guessed conversion. If a conversion creates a fractional minor unit, resolve the rounding rule with the supplier before import.
3. Obtain the independent approval in the same individual-item convention. Recheck the entire file against that approval and a trusted subtotal when using the two-price guard. The ordinary Workspace does not require this second file.

## Enforcement and limits

The rule runs after the model proposes an assignment and again in the release verifier. Recognized packaging, weight, non-item denominators, numeric scale factors, conflicting transaction events and unknown bracketed unit annotations block release. An order cancellation date cannot silently become the order date. Selected labels are checked even after a manual pin. Subtotal comparisons also check the competing price columns.

For recognized unit-of-measure fields such as UOM, Unit of Measure and ĐVT, the check reads **every** row. Empty declarations, packaging, incompatible or unfamiliar values stop the whole file. Explicit individual-item codes such as EA and PCS pass this check. A separate recognized price basis can describe a factor of exactly one. The mapper may still require review, and the two-price path keeps narrower metadata and header rules. Ancillary columns such as Pack size alone do not establish the unit used for a quantity.

In the browser or CLI, read the hold message to find the one-based source column. For programmatic integrations, inspect the status before export. A basis hold returns a blocked report with an explanatory unitIssue and no clean rows. No orders are posted to an ERP.

The checks use explicit patterns and limited multilingual terminology. They cannot detect every abbreviation, an unrecognized auxiliary field, an omitted or incorrect declaration, or the same unit error in both sources. A bare numeric header still relies on the supplier contract. The rules may hold unusual but valid labels. They never infer pack sizes or authorize an automatic unit conversion.
