# Mendline for batch imports

Run the same trained classifier, constrained planner, normalization tools and release verifier as the browser. All computation stays on the machine. Requires Node.js 20 or later. No installation, credentials or network access needed. Run commands from the project root.

## Reproduce the sample

```sh
node cli/mendline.cjs cli/vendor-sample.csv --date-order DMY --retry-test --out receipt
node --test cli/mendline.test.cjs
```

The six synthetic records include a European price, a repeated order line and a zero quantity. The sample uses a known day-first convention. With the explicit DMY flag, expect four clean rows, one duplicate and one held row. Without that flag, the default hold policy also quarantines 01/12/2026, giving three clean rows, one duplicate and two held rows. The retry test deliberately fails the first model call. The second call must complete actual inference, and its CSV outputs must match those of an uninterrupted run. The sample log in `example-output.txt` was captured during testing. Latencies vary by run.

## Use it in a pipeline

```sh
node cli/mendline.cjs cli/vendor-sample.csv --strict --json --out review
```

This example returns **4**. The invalid quantity and ambiguous date prevent release. Keep the report and inspect the quarantine. Only pass a file to the next stage after the process exits successfully, the manifest parses, its status is `ready`, `verified` is true, and its input and output hashes match the intended files. The program never writes to an order system itself.

| Exit | Meaning | Output |
| --- | --- | --- |
| 0 | Verified run | Accepted subset and manifest. Non-strict mode can still have held rows or zero clean rows. |
| 1 | Input, execution or filesystem error | No committed run. Check the error and use a new directory. |
| 2 | Command syntax error | Use `--help`. |
| 3 | Missing fields or uncertain mapping | No files. Inspect header positions and confirm a source if justified. |
| 4 | Strict mode detected held rows | Review files and manifest. No clean CSV. |

`--json` emits one JSON object on stdout. Otherwise success goes to stdout and failures to stderr. Give `--out` a **new** directory with an existing parent. By default `orders.csv` produces a sibling named `orders.mendline`. Reusing an existing path is rejected.

### Explicit vendor policies

```sh
node cli/mendline.cjs cli/vendor-sample.csv --map quantity=4 --map unit_price=5 --date-order DMY --out pinned
```

- Columns start at 1. Use a different column for each field. Pinning bypasses the uncertainty gate for that field and keeps the underlying model score visible. Row checks remain active. Only pin columns after checking vendor documentation or records.
- `--date-order DMY` or `--date-order MDY` specifies the source convention. It applies to year-last dates. The engine holds dates incompatible with the selected policy. In v1.2 the default is `--date-order hold`. This quarantines each date with two distinct valid readings, even if other rows strongly suggest a convention. The CLI rejects `--date-order auto`.
- Input must be a regular UTF-8 file, at most 5 MiB, with a header and up to 25,000 data records and 64 columns. The parser accepts comma, tab, semicolon and pipe delimiters. The CLI loads the file into memory.

To reproduce the built-in Harbor demonstration, use its known day-first convention. This gives 113 clean, five held and two duplicate records. Importing the same file without a date policy gives 77 clean, 42 held and one duplicate.

```sh
node cli/mendline.cjs samples/harbor_orders.csv --date-order DMY --retry-test --out harbor
```

### Output contract

- `clean.csv` contains the six canonical fields. Excluded in strict mode when any record needs review. Non-strict mode may produce a header-only file.
- `quarantine.csv`, when needed, contains a record number, reasons and the original parsed cells as one JSON array. Parse the CSV before decoding the JSON. This preserves variable row widths and isolates untrusted cell values. Keep this file private.
- `duplicates.csv`, when needed, links each duplicate to the retained source record. Exact matches use the six normalized order fields. Differences in ignored columns cannot prevent deduplication.
- `manifest.json` records SHA-256 hashes of original input bytes, code and CSV outputs, selected and pinned columns, policy settings, confidence, margins, date evidence, stage timings and counts. `acceptedSourceRecords` follows the same order as the accepted rows. Source numbers count logical records including the header, so the first data record is 2. Timings vary. Hashes support comparison across runs and provide no signature or proof of authorship.

Output directories and files request owner-only permissions where the operating system supports them. Choose a trusted parent directory. The manifest is written last. If a process is interrupted, discard any output that lacks a completed, verified manifest and a successful exit. Treat headers, manifest, review data and all logs as private operational data.

## A batch-specific supplier subtotal

When exactly two plausible prices compete, use an independently confirmed item subtotal for this batch.

```sh
node cli/mendline.cjs samples/birch_prices.csv --subtotal "USD 773.50" --strict --out matched
```

A 7–64 column feed must have five settled non-price fields, exactly two qualifying unit prices and only recognized non-monetary metadata beyond them. Both alternatives must pass on the same rows, without duplicates, mixed currency or unknown dates. No match or a tie blocks the release with exit code 3. A previous subtotal cannot be replayed for a new file. See [the decision contract](../docs/SUBTOTAL.md).
