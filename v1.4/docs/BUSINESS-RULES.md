# Testing business meaning in addition to column type

An order file can contain a perfectly valid integer in the wrong unit. A supplier exporting 1250 cents would produce a 100-fold overstatement if the number were treated as 1250.00 USD. Another supplier might label a price in EUR while the record says USD. A quantity can also describe a backorder, cancellation or pack size.

The supplemental suite tests the assumptions that the target quantity represents units ordered, the date represents order placement, and prices are in major units of the declared transaction currency. Run it from the project root with Node.js 24.

```sh
node --test tests/semantics.test.cjs
```

## Findings and changes

The initial build failed ten of sixteen purpose-built test cases, including alternate confirmation paths. These examples were selected to probe known and suspected weaknesses. They cannot be used to infer a percentage of errors for customer feeds.

- A header indicating a recognized scale such as cents, minor units or Vietnamese thousands holds the selected rows. The supplier must deliver amounts in major currency units and label them accordingly. Choosing a column is not permission to infer a conversion.
- A supported currency code in the selected price header must agree with the transaction currency. Multiple distinct supported codes in that header also hold the row. No foreign exchange conversion takes place.
- Some selected date and quantity headers can indicate a different business event. For example, a promised date is distinct from an order date. Recognized qualifiers require explicit field confirmation. The operator must check the supplier's definitions before confirming.

All sixteen regression tests passed with these checks. The controls included a matching currency code, a canonical price alongside a line total, a repeated key with differing quantities, tied delimiters, and a Vietnamese whole-unit VND amount.

The checks use a finite list of labels and supported currency codes. They can cause false holds and cannot detect an unlabeled unit change or guarantee correct semantics. Invoice dates may differ from order dates. A new supplier always requires review.

## Version 1.1

The second suite, tests/supplier-contract.test.cjs, adds 25 targeted adverse cases and nine positive controls. It covers currency symbols in the selected price header, compound labels such as unitPriceInUSDCents, scaled quantities and alternative business events including shipping and receiving. A dollar or yen symbol alone can describe multiple currencies. The explicit row code must be compatible. For ordinary mapping, contract checks apply to the selected price and quantity fields. The subtotal route also examines unselected columns.

Automatic date inference counts unambiguous dates only on otherwise valid records with a unique order ID and SKU. Repeated keys and invalid rows cannot settle the meaning of an ambiguous date on another line. A contrary signal on a full-width row can still veto a convention. The control suite exercises these cases and [subtotal matching](SUBTOTAL.md).

## Version 1.2

The default import policy keeps dates with two distinct possible readings on hold, even when the surrounding rows suggest one answer. The operator can choose DMY or MDY after checking a supplier contract. The software still records the detected order for investigation. The explicit engine-only automatic mode provides a comparison with the earlier behavior.

In the [synthetic date experiment](../benchmark/README.md), automatic inference misread 10 of 120 dates when one line per file silently changed convention. Holding ambiguous dates caught those ten. On a separate consistent control it also held 110 valid dates. Prefer ISO year-first dates upstream or an explicit policy for a trusted supplier.

[Subtotal matching](SUBTOTAL.md) now handles a wider order file with recognized metadata. A warehouse or region may accompany two competing unit prices. An additional price, an unrecognized heading or monetary evidence in a metadata column blocks automatic selection. Run `node --test tests/wide.test.cjs` for the 64-column boundary, reordered inputs and checks beyond the 128-row model sample.
