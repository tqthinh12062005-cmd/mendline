# Testing business meaning in addition to column type

An order file can contain a perfectly valid integer in the wrong unit. A supplier exporting 1250 cents would produce a 100-fold overstatement if the number were treated as 1250.00 USD. Another supplier might label a price in EUR while the record says USD. A quantity can also describe a backorder, cancellation or pack size.

The supplemental suite tests the assumptions that the target quantity represents units ordered, the date represents order placement, and prices are in major units of the declared transaction currency. Run it from the project root with Node.js 24.

```sh
node --test semantics.test.cjs
```

## Findings and changes

The initial build failed ten of sixteen purpose-built test cases, including alternate confirmation paths. These examples were selected to probe known and suspected weaknesses. They cannot be used to infer a percentage of errors for customer feeds.

- A header indicating a recognized scale such as cents, minor units or Vietnamese thousands holds the selected rows. The supplier must deliver amounts in major currency units and label them accordingly. Choosing a column is not permission to infer a conversion.
- A supported currency code in the selected price header must agree with the transaction currency. Multiple distinct supported codes in that header also hold the row. No foreign exchange conversion takes place.
- Some selected date and quantity headers can indicate a different business event. For example, a promised date is distinct from an order date. Recognized qualifiers require explicit field confirmation. The operator must check the supplier's definitions before confirming.

All sixteen regression tests passed with these checks. The controls included a matching currency code, a canonical price alongside a line total, a repeated key with differing quantities, tied delimiters, and a Vietnamese whole-unit VND amount.

The checks use a finite list of labels and supported currency codes. They can cause false holds and cannot detect an unlabeled unit change or guarantee correct semantics. Invoice dates may differ from order dates. A new supplier always requires review.
