# Mendline engine

A local planner maps a vendor CSV to six order-line fields. The model proposes column scores. Constrained search chooses a complete plan. Deterministic tools normalize values, quarantine conflicts and verify the release. No model writes a field value and no component of the engine makes network requests.

## Run from Node

From the source bundle root, use a current Node.js version. The tests use the built-in test runner. The engine and trained mapper are classic scripts and also run in a browser worker.

```js
require('./dist/mapper.js')
require('./dist/engine.js')
const engine = globalThis.MendEngine
const text = [
  'Order ID;Order Date;SKU;Qty;Unit Price;Currency',
  '00001;31/12/2026;A-002;002;€1.234,50;eur',
  '00001;2026-12-31;A-002;2;1234.50;EUR',
  '00002;04/12/2026;B-003;0;11,00;EUR'
].join('\n')
const result = engine.run(text)
if (result.verified) {
  console.log(engine.csv(engine.fields, result.clean))
  console.log(result.duplicates, result.quarantine)
} else {
  console.error(result.issues)
}
```

The first line is released with SKU A-002, quantity 2 and an amount of 1234.50 EUR. The second is linked to the first. The third is held because its quantity is zero and its date admits two distinct readings.

### Decision contract

A trusted `controlTotal` string such as `USD 773.50` can resolve an otherwise blocked pair of price choices. In v1.2 this works on 7–64 columns when the other five source assignments are settled and every extra column passes the metadata checks. A third price or an unknown extra field disables this route. On wider files, `comparison.metadataColumns` records the zero-based positions of the excluded metadata. The verifier reruns inference and checks the metadata positions and both monetary projections. See [subtotal reconciliation](SUBTOTAL.md). A failed match blocks release. All options and comparisons are batch-specific.

[Business meaning checks](BUSINESS-RULES.md) supplement the model. Scaled price labels or conflicting recognized currency codes hold a row even if the price column is pinned. Selected date and quantity labels with incompatible event markers require explicit confirmation.

- `run(text, options)` is synchronous and uses only the current inputs. `mapping` supplies confirmed zero-based column indices keyed by target name. Pins must be unique. A partial pin reruns assignment for remaining fields. `dateOrder` defaults to `hold`. The operator can confirm `DMY` or `MDY`. Only the engine accepts an explicit `auto` request for comparisons. `injectFault: true` triggers one labeled transient exception before model inference.
- A malformed file, invalid override, failed model call or failed invariant throws an error with its execution trace. A transient model error gets one immediate retry. Local inference has no upstream service or rate-limit wait.
- Insufficient columns, a low score or a near tie return `status: "blocked"` with no releasable rows. Review `issues`, `unresolved`, `scores` and `margins` before pinning a source.
- A completed verification returns `status: "ready"` and `verified: true`. The clean set can be empty if all records require review. `sourceLines` aligns with `clean`. Logical record numbering starts at 2 after the header. Quoted line breaks stay inside their record.
- `changes` covers edits to released cells only. `quarantine` and `duplicates` preserve source records. `trace` records measured tool durations in milliseconds, status and summaries. These timings exclude browser rendering and worker message transfer.
- `verify(report)` rechecks the release against its included inputs. It returns true or throws. It checks internal consistency and does not authenticate externally supplied reports. Regenerate any release from the original file and trusted settings.

## How the planner abstains

For each source column, a dynamic program can skip the column or assign it to exactly one unused target. A six-bit mask describes the assigned targets. Each state retains the path with highest summed score. User pins occupy their targets and columns at initialization.

For every unpinned chosen edge, a second search excludes it. The loss in total score against the strongest competing complete assignment is the **margin**. This captures column swaps and can exceed 1. A score below 0.70 or a margin below 0.18 blocks the plan. A null margin means the edge was pinned or had no complete alternative. These are operating thresholds, not measured guarantees of correctness. The model's training distribution is synthetic.

For C columns and F targets, the planner runs at most F + 1 searches of order C × F × 2^F state transitions, with F fixed at six. Parsing, grouping and verification use memory proportional to input and output. The release is an in-memory batch.

## Data contract

| Area | Behavior |
|---|---|
| Intake | UTF-8 text, optional BOM, non-empty header names up to 256 UTF-16 code units, comma, semicolon, tab or pipe. Double quotes escape embedded quotes by doubling. A tied delimiter count in the header blocks intake. |
| Limits | 5 MiB UTF-8, 25,000 data records, 64 columns, 8,192 UTF-16 code units per cell. Extra fields or missing cells hold a row. Invalid quote structure aborts the file. |
| Identity | Trim case-sensitive order ID and SKU, each 1–128 code units. Reject control, directional and selected invisible characters, and spreadsheet formula prefixes. Keep leading zeros as text. |
| Dates | Four-digit year first or last, numeric month and day, consistent slash, dash or dot separators. Year 1000–9999. By default each year-last date must resolve independently. Two distinct valid readings cause a hold. An explicit DMY or MDY policy holds conflicting year-last dates. Year-first dates retain year-month-day order. |
| Quantity | Require 1–999,999,999. Strip leading zeros and optional decimal zero suffix of one or two places. |
| Money | Normalize lexically to a nonnegative decimal with up to 12 integer digits and exactly two displayed decimal places. Reject unsupported codes, mismatched symbols or codes, ambiguous single grouping separators such as 1,234, and excessive precision. JPY, KRW and VND require whole amounts. See `MendEngine.currencies` for the exact allowlist. |
| Duplicates | The order ID and SKU pair must identify one business line. Collapse exact normalized matches onto the earliest record. Hold every row of a conflicting group, including a malformed sibling if both key positions remain identifiable. Other columns do not participate in the equality test. |
| Release | Independently check output shape, calendar round-trip, amounts, key uniqueness, disjoint source accounting, duplicate provenance, absence of held keys and edit history. Replay uses the same source projection rules as normalization. |
| Export | Write comma-delimited CSV with CRLF, escaped quotes and an apostrophe prefix on potential spreadsheet formulas. Import identifying columns as text in spreadsheet software to preserve leading zeros. |

Version 1.2 defaults to `{dateOrder: 'hold'}` for raw imports. The built-in Harbor demonstration supplies an explicit DMY policy for its known fixture. This setting quarantines every year-last date with two distinct valid readings, even if other rows strongly suggest one convention. For example, a file containing 31/12/2026 and 04/12/2026 releases only the first date in hold mode. Year-first dates, unambiguous dates in either order and dates like 04/04/2026 still pass calendar validation. The report retains the inferred convention in `dateEvidence.detected` and records the selected policy in `dateOrder`.

The browser and CLI offer hold, DMY and MDY. For an engine-only comparison, `{dateOrder: 'auto'}` uses consistent evidence from other valid records with unique keys. With conflicting signals or insufficient evidence, ambiguous dates stay on hold. Subtotal selection still requires an explicit convention for ambiguous dates.

Automatic inference assumes a common date convention within a feed. Unseen mixtures of ambiguous dates can still be misread. Validate that assumption with the vendor. Repeated legitimate order lines with the same order ID and SKU need an additional line identifier before this contract can be used safely. Unmapped columns remain in the in-memory source and are omitted from the clean output. Reports can contain sensitive values.

## Reproduce the checks

Run `node --test tests/engine.test.cjs` from the bundle root. The tests use generated fixtures and no network. They compare assignment with exhaustive search, corrupt verified reports, inject model failures and exercise the intake limits. The final test creates 25,000 distinct valid order lines in 1,152,832 bytes and asserts four changed cells per record. This boundary case tests accounting and capacity on a particular synthetic batch. It cannot establish accuracy on live vendor data or a latency guarantee.
