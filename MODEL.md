# Schema-7 v1

Mendline estimates which order field each incoming column represents. This small multiclass logistic regression runs entirely in the browser or Node. It needs no API, remote model or training on the current import. The output is evidence for the planner. A high score alone cannot establish that the chosen mapping reflects the vendor's intent.

## Inference

Load mapper.js as a classic script or require it in CommonJS. Pass an array of column names and an array of row arrays to MendMapper.infer(headers, rows). The return value has four properties.

- **scores** maps order_id, ordered_at, sku, quantity, unit_price and currency to arrays indexed by source column.
- **other** is the seventh score per source column. It represents unrelated fields such as discount or shipping date.
- **profiles** contains numeric evidence for each column. It excludes raw cell text.
- **model** identifies the version.

A column's seven scores sum to one. They are softmax scores, not calibrated probabilities. Two columns can independently look like the unit price. The application must resolve competing assignments and validate rows separately.

The model has 38 inputs and 266 fitted coefficients. Its inputs combine a bias, exact matches and Dice similarities against seven alias banks, a decoy modifier signal, and 15 value statistics including date patterns, decimal structure, distinctness and missingness. Header matching normalizes case, accents, delimiters and camel case. Value statistics examine the first 128 records and at most 128 UTF-16 units per value. For fixed vocabulary and these bounds, classifier work grows linearly with column count.

## Reproduce

Run these commands from the directory containing this file with Node 24. No package installation is needed.

~~~sh
node train.cjs
node --test mapper.test.cjs
node evaluate.cjs
~~~

The trainer builds 6,730 synthetic columns using a fixed seed. It introduces omissions, spelling errors, unrelated fields with matching data types, and misleading near-match names. It fits all classes jointly using cross-entropy, L2 regularization and Adam for 52 epochs. It compares the six-decimal embedded weights with the regenerated values. To replace them intentionally, use the --write flag. The original alias lists, value generators and trainer are included in the source. No customer records, external datasets or pretrained weights were used.

## Evaluation and limits

The fixed synthetic challenge contains eight feeds of 19 rows each. Every feed has six target fields and four distractors. The evaluator rejects any test header whose normalized form is in the alias bank or the generated training vocabulary. The test uses the same author and domain as training, so it does not measure performance on real suppliers.

| Diagnostic | Observed |
| --- | ---: |
| Correct top choice, including unrelated fields | 69 / 80 |
| Correct among target suggestions scoring at least 0.70 | 35 / 38 |
| Target fields correctly recovered at that cutoff | 35 / 48 |
| Distractors excluded at that cutoff | 30 / 32 |

The cutoff is a diagnostic for individual columns. This test does not apply the planner's cross-column checks. Run the evaluator to see all errors. For example, the model mistook “Style Identifier” for an order ID and “Date promised” for an order date. Supplier-specific jargon, opaque keys, columns that change type after row 128 and unfamiliar scripts all deserve manual inspection. The decoy feature can also down-rank genuine supplier item codes. Inspect mappings before relying on any new feed and preserve the original source.
