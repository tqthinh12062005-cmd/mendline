# What would the other price have cost?

[Try the ten-line case](https://mendline-orders.pairedravioli32.chatgpt.site/#prices). A distributor receives one row per order and SKU. Both price columns look like plausible transaction prices. The classifier gives both a score above 0.99. The global plan margin is about 0.006845, below 0.18. Choosing the higher score would be a guess.

## Independent evidence

The supplier subtotal in this synthetic example is USD 773.50. There are 65 units on ten lines. The two interpretations produce USD 773.50 and USD 975.00. The USD 201.50 difference describes those two hypothetical imports. This example measures neither savings nor actual losses.

| Source | Hypothesis | Outcome when compared to USD 773.50 |
| --- | ---: | --- |
| Column 5 | 65 × 11.90 = 773.50 | Matches |
| Column 6 | 65 × 15.00 = 975.00 | Does not match |

The supplier subtotal must come from a trusted, independent document or system for the exact batch. It excludes freight, taxes and discounts. A copied projection or a control supplied by the same faulty export can confirm a wrong interpretation. Two candidate totals can also coincide. Treat this as a reconciliation rule with narrow preconditions.

## Reproduce both outcomes

In the browser change the amount to 773.51 and click **Verify subtotal**. Export stays blocked. Enter 773.50 and verify again. Inspect the trace, open a row and export the audit. Try 975.00 on a fresh comparison to see that the lower-scoring candidate can win.

In the project root with Node.js 24, use fresh directory names. A blocked comparison exits with code 3 and writes nothing. A match writes a strict release and its manifest.

```sh
node cli/mendline.cjs samples/birch_prices.csv --subtotal "USD 773.51" --strict --out check_miss
node cli/mendline.cjs samples/birch_prices.csv --subtotal "USD 773.50" --strict --out check_hit
node --test tests/control.test.cjs tests/wide.test.cjs
```

The [manifest](../proof/birch-subtotal.json) contains the exact totals and both model scores. The comparison object uses zero-based indexes. The CLI plan and user interface display one-based column numbers. The CLI excerpts used in the extended walkthrough are in [the mismatch log](../proof/run-773.51.txt) and [the successful log](../proof/run-773.50.txt).

## Extra columns in version 1.2

The same ten orders can carry a warehouse or region without displacing either price. Add a column named **Warehouse** to the sample with **A1** on every line. The subtotal check still selects column 5 at USD 773.50 and column 6 at USD 975.00. A subtotal of USD 773.51 still blocks the clean export. On this wider example, `comparison.metadataColumns` contains `[7]`, the zero-based position of the eighth column. The extra field remains in the source and does not appear in the six-field clean export.

The comparison accepts 7–64 columns. Extra columns must have recognized non-financial names such as Warehouse, Region, Location, Customer ID or Note. They can be interleaved with order columns. A high mapping score for a required field or an unknown heading prevents automatic exclusion. Even when the header qualifies, the engine inspects every extra cell for conflicting evidence such as currency symbols, recognized currency codes, decimal amounts, percentages or unsafe spreadsheet prefixes. This includes rows beyond the classifier’s 128-row sample.

Exactly two explicit unit-price sources must remain. A third plausible price, an unknown modifier, a conflicting monetary unit or an unrecognized extra column disables subtotal selection. The verifier repeats inference and checks both projections and the metadata indexes. An operator should review the source when comparison is unavailable. Names and cell patterns cannot reveal every semantic error. For example, an integer under a warehouse heading could actually represent an amount.

## Release conditions

1. Only the price assignment may be unresolved. Five non-price fields must already be settled. Both price candidates must meet the 0.70 model score threshold and the competing plan must be within the 0.18 ambiguity margin. A price pin and a subtotal cannot be combined.
2. Each alternative uses the same five non-price sources. Both candidates must verify every original line. Any repeated key, held line, mixed currency or ambiguous date without an explicit convention disables matching. Recognized scaled units and incompatible currency symbols block the affected records even when their source is pinned.
3. The reconciler multiplies integer quantities by prices in hundredths, using BigInt throughout. It converts back to decimal strings before serialization. A subtotal requires an exact code and two fractional digits. JPY, KRW and VND have zero fractional parts.
4. Exactly one computed subtotal must match. The planner constrains just that price and reruns assignment. Every other field must remain stable. The final verifier checks source accounting, recomputes both projections and tests the comparison evidence. The initial blocked assignment remains visible in the trace.
5. A control applies only to this batch. The saved-policy runner refuses a subtotal-derived baseline. A new manual mapping is a separate operator decision. It can bypass model thresholds. Do it only with a verified supplier definition.

A subtotal cannot establish that an order is genuine, detect offsetting errors with the same aggregate or validate an underlying supplier contract. The comparison is deterministic. It does not authorize any external write. Audit reports include original data and are sensitive. They check internal consistency and cannot establish who supplied the data.
