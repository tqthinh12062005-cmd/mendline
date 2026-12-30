# Reconcile every order line before release

A correct subtotal can conceal two incorrect prices. The optional guard checks every proposed line against a separate approved export. Run it when two unit-price columns compete and the operator has both a trusted subtotal and an independently approved line file. The subtotal-only workflow remains available, with its [original limits](SUBTOTAL.md).

## Reproduce the failure

From the project root, use Node.js 24 with the included synthetic CSVs.

```sh
node cli/guard.cjs samples/guard-tampered.csv samples/guard-reference.csv --subtotal "USD 773.50"
```

Expect exit 3 and a blocked batch. Ten lines match the supplier subtotal, yet only eight match their individual approvals. The two differences cancel exactly.

| Order | Quantity | Approved price | Proposed price | Line difference |
| --- | ---: | ---: | ---: | ---: |
| BR-100 | 2 | 11.90 | 11.93 | +0.06 USD |
| BR-101 | 3 | 11.90 | 11.88 | −0.06 USD |

The reference cannot change the chosen column or silently replace prices. The operator must resolve discrepancies upstream and run both checks again.

```sh
node cli/guard.cjs samples/guard-clean.csv samples/guard-reference.csv --subtotal "USD 773.50" --out approved-batch
node --test tests/guard.test.cjs
```

Expect exit 0 with ten matched lines and a new directory containing `clean.csv` and `manifest.json`. Omit `--out` for a read-only check. The CLI reports aggregate counts. It uses exit 1 for usage, file or storage errors and exit 3 when verification fails. A blocked batch creates no output. Only process successful runs with a complete manifest and matching file digest. Existing output directories are never reused.

## Contract

1. Provide two different UTF-8 files up to 5 MiB and 25,000 data rows each. Keep source orders, references and output files private. Supply the pre-tax subtotal for the same batch, including its three-letter currency and exactly two fractional digits. Do not include shipping or discounts.
2. The [subtotal workflow](SUBTOTAL.md) must find a unique, fully verified candidate. It holds ambiguous dates, requires the other five field assignments to stay fixed and rejects duplicate source keys. Approval data never enters the model or mapping process.
3. Provide a comma-delimited approval file with exactly this header and canonical values. Each order ID and SKU pair must occur once. Line order can differ.

```csv
order_id,ordered_at,sku,quantity,unit_price,currency
BR-100,2026-12-19,MUG-809,2,11.90,USD
```

4. IDs are case-sensitive, up to 128 characters each, with no outer spaces, control characters or spreadsheet formula prefixes. Dates use YYYY-MM-DD. Quantity is a positive integer with at most nine digits. The unit price is nonnegative with at most twelve integer digits and exactly two fractional digits. Leading zero padding is invalid. The currency must be an uppercase code supported by the engine. VND, JPY and KRW require .00.
5. Check the complete key set and all six fields. A single extra, missing, repeated or changed line blocks the entire export. Monetary deltas use integer hundredths and include quantity. They are omitted if the quantity or currency differs. The comparison uses a key index with linear additional memory in the batch size.

## Browser integration

Load `dist/mapper.js`, `dist/engine.js` and `dist/guard.js` in that order. The shared implementation runs synchronously. Use a dedicated worker for large batches when appropriate.

```js
const {clean, tampered, reference, subtotal} = MendGuard.sample;
const stop = MendGuard.run(tampered, reference, subtotal);
const pass = MendGuard.run(clean, reference, subtotal);
if (pass.status === 'ready') console.log(MendGuard.csv(pass));
```

The browser report contains at most 32 issue details with identifiers and differing values. Render them as text and protect them like the original orders. Counts cover all rows. A blocked report has no clean rows. Serialize only a successful report from the same execution context. A copied report cannot authorize export.

## Trust boundary

The supplied examples are synthetic. A real approval must come from a separately controlled source, such as a previously approved purchase-order export. Generating the reference from the file under test defeats this check. A faulty reference can reject valid data or agree with wrong data. The manifest fingerprints the files but cannot authenticate their origin. There is no connection to an ERP or automatic posting. The separate [shadow comparison](PILOT.md) measures proposed output without writing orders. Use this guard when approval should control whether the CLI writes a file.
