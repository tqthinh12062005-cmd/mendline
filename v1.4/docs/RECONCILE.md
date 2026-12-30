# Check one batch across complete supplier files

One valid file can repeat part of another. Use this check before staging files that share a supplier, order ID namespace, SKU conventions and unit definitions. No ERP connection is required.

## Reproduce the three synthetic cases

Run with Node.js 24 from the extracted package. The first two commands deliberately return exit 3. The third returns exit 0.

```sh
node cli/reconcile.cjs samples/reconcile-base.csv samples/reconcile-conflict.csv
node cli/reconcile.cjs samples/reconcile-base.csv samples/reconcile-duplicate.csv
node cli/reconcile.cjs samples/reconcile-base.csv samples/reconcile-clean.csv
node --test tests/reconcile.test.cjs
```

Both example feeds have two individually valid lines. The second feed uses a different column order, semicolon delimiters and decimal commas. A byte comparison of these files would miss the overlap.

| Second feed | Line identified by BR-101 and MUG-810 | Distinct keys | Decision |
| --- | --- | ---: | --- |
| conflict | Quantity 3 in file 1 becomes 8 in file 2 | 3 | Hold every row |
| duplicate | 03 units at 11,90 usd normalize to 3 units at 11.90 USD | 3 | Hold every row |
| clean | No repeated key | 4 | Permit all four rows |

The automated suite also constructs two 25,000-row synthetic feeds. It requires all 50,000 distinct lines to pass, the whole batch to stop on a conflicting final line, and a third file with one extra line to exceed the batch limit.

A complete read-only scan is the default. To export, run the following with a new directory name.

```sh
node cli/reconcile.cjs samples/reconcile-base.csv samples/reconcile-clean.csv --out checked-orders
```

On success the directory contains clean.csv and manifest.json. Each source has a SHA-256 digest in argument order. Verify the manifest and output digest before consuming the result, and keep source files immutable for the duration of a run. An interrupted write may leave an incomplete directory. Existing directories are never reused. Exit 1 indicates a usage, read or storage error. Exit 3 means review is required. In either case, do not ingest a partial result.

## Decision process

1. Supply 2 to 16 complete UTF-8 files. Each must fit within 5 MiB, 25,000 data rows and 64 columns. The batch limits are 20 MiB of input and 50,000 data rows.
2. Each file goes through the local model, planner, normalization and verification with ambiguous dates held. Any unresolved mapping, held record or duplicate within a file stops the run. Resolve those problems upstream before interpreting cross-file counts. A file with two competing prices needs separate resolution.
3. Index canonical lines by the ordered pair of order ID and SKU. Identifiers are trimmed and case-sensitive. Different SKUs in an order are valid. Compare order date, quantity, price and currency exactly. An identical repeated key is a duplicate. Any disagreement on that key takes precedence and classifies the whole group as a conflict. No winner is selected.
4. An overlap withholds even unrelated lines. Review the source records. Correct or remove overlapping exports at the source and repeat the full batch. A successful merge preserves the original file and record order.

`checked` counts files fully verified. On an early stop, `input` counts parsed rows up to that stop and cross-file counts are unavailable. After a full scan, `unique` counts distinct keys, including disputed ones. `duplicates` and `conflicts` count affected keys once each. At most 32 example pairs appear in input order. File positions and record numbers start at 1 and the header is record 1. Quoted records may span physical lines. CLI output omits names, identifiers and raw values.

## Browser integration

Load dist/mapper.js, dist/engine.js and dist/reconcile.js in that order. For large inputs run in a dedicated worker and return the serialized CSV only after a successful check.

```js
const {base, clean, conflict} = MendReconcile.sample;
const held = MendReconcile.run([base, conflict]);
const ready = MendReconcile.run([base, clean]);
if (ready.status === 'ready') console.log(MendReconcile.csv(ready));
```

The in-memory report includes identifiers and normalized values for review. Render these as text and protect them like customer records. Export requires an original successful result in the same execution context. Copied reports cannot authorize release.

## Scope and limits

This check covers the supplied files in a single run. It does not track previous imports or authenticate source files. Distinct suppliers can reuse identifiers, and row identity must follow the one-line-per-order-and-SKU contract. Matching keys cannot reveal a physical unit that neither file identifies. Independent approval and subtotal matching remain separate controls in [the release check](GUARD.md). Use a controlled upstream process for currency, unit, supplier and approval policies. The [parallel batch preflight](BATCH.md) still checks independent files only. Its timing measurements do not describe this sequential operation. The additional lookup work and memory grow linearly with the number of rows in the usual case.
