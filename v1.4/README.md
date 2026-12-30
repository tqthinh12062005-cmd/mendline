# Mendline 1.4

[Open the live build](https://mendline-orders.pairedravioli32.chatgpt.site/release.html) · [Watch the 160-second walkthrough](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#video) · [Reproduce the evaluation](https://mendline-orders.pairedravioli32.chatgpt.site/#benchmark)

**Can we trust this import?** Mendline is a local AI agent for supplier order files. It infers a mapping, tests the best competing interpretation, transforms permitted values, reconciles repeated keys and checks each released row against its source. A weak plan blocks the feed. A bad line goes to review.

## Three ways an order can go wrong

1. [Price per 100](https://mendline-orders.pairedravioli32.chatgpt.site/release.html#scale) and [cartons](https://mendline-orders.pairedravioli32.chatgpt.site/release.html#cartons) both block the export. Confirm the supplier's basis and convert upstream. A manual column selection cannot waive these [unit checks](docs/UNITS.md). A missing or misleading label can still pass.
2. [Check several files](https://mendline-orders.pairedravioli32.chatgpt.site/operations.html#batch). An order changes from 3 to 8 units in a second file. Switch to the exact duplicate and then to the clean batch. Only the clean batch exports four rows. [Reconciliation](docs/RECONCILE.md) checks 2–16 single-price files that share one supplier namespace, up to 50,000 rows in a batch. It does not remember previous imports.
3. [Compare with an approval](https://mendline-orders.pairedravioli32.chatgpt.site/operations.html#pilot) without writing any orders. Inspect a synthetic discrepancy, then run a private comparison with your own approval. Enter measured review times to save an aggregate receipt. This exercise has no customer results.

## A correct total hiding two wrong prices

[Open the release check](https://mendline-orders.pairedravioli32.chatgpt.site/release.html) or open **dist/release.html** offline. The two altered lines add and subtract six cents. Both the altered and correct files match USD 773.50. An independently specified approval stops the first batch at 8 of 10 matches. Choose **Corrected order** to match 10 and enable a verified download. Supply two files and a trusted subtotal to run your own check.

The release check requires two candidate prices and approved lines. The original Workspace, subtotal-only workflow and general CLI do not silently acquire these assurances. These checks cannot detect an error shared by both sources. Hosted release checks normally run in a fresh worker with a 15-second timeout. The offline file mode runs on the main thread.

Run the following with Node.js 24 from the extracted directory. The first command deliberately exits 3. Neither command writes an order file unless a fresh output directory is explicitly requested.

~~~sh
node cli/guard.cjs samples/guard-tampered.csv samples/guard-reference.csv --subtotal "USD 773.50"
node cli/guard.cjs samples/guard-clean.csv samples/guard-reference.csv --subtotal "USD 773.50"
node benchmark/retail.cjs
node benchmark/challenge.cjs
node benchmark/parallel.cjs
~~~

- [Approval contract](docs/GUARD.md) and [release decisions and buyer pilot](docs/REVIEW.md).
- [Five public invoices](docs/RETAIL.md). 26 lines preserved on an adapted historic UK retail sample. Chen (2015), Online Retail, UCI, CC BY 4.0. No customer trial.
- [Fixed challenge](docs/CHALLENGE.md). In the original suite, one layout explains all 58 extra correct rows over the dictionary. On the new suite, a stronger fuzzy matcher recovers 108/240 while the model recovers 168/240. Six usable layouts still went to review.
- [Parallel preflight](docs/BATCH.md). Two workers took a median of 744 ms for 12 files and 30,000 lines on one host. Single-worker median was 1,484 ms. The comparison includes setup, checking and file reads. It does not include ERP writes.
- [Video chapters](https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-v1.4-Demo.mp4). Line approval at 0:00, import and retry at 0:28, unit checks at 1:44, cross-file reconciliation at 1:58, historical sales at 2:13 and a simulated pilot at 2:23. English captions in dist.
- [Replay 105 additional historical lines](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#history14). Run `node benchmark/external.cjs`. Eight earlier UK invoices retain all 96 lines. Six of nine Iowa sale amounts select retail and three match neither candidate. These are distinct tasks and cannot be pooled into an accuracy rate.

Adapted historical data for evaluation only, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). D. Chen (2012), [Online Retail II, UCI](https://doi.org/10.24432/C5CG6D) and Iowa Department of Revenue, [Iowa Liquor Sales](https://data.iowa.gov/catalog/dataset/1249), 2012–15 and 2017. Customer and location fields were excluded. Dates and prices were standardized, fields reordered, currency added and two US price headings adapted. The extracts and their transaction facts retain that license. See [source views, annual catalogs and limitations](docs/EXTERNAL.md).

## Reproduce the price decision

[Run seven live checks](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#replay) or open **dist/inspect.html** offline, choose **Run 7 checks**, expand the trace and download the input, decisions and verified rows in JSON. The controls run real inference on the bundled synthetic fixtures.

Version 1.2 holds dates with two distinct readings by default. The competing-price path supports 7–64 columns with recognized metadata. The last replay runs a read-only comparison against independently specified approved orders. The seven original replay cases are synthetic. The separately documented historical test is the exception.

Run `node cli/pilot.cjs samples/pilot-input.csv samples/pilot-approved.csv` to see one wrong price, one held date, two exact matches and one duplicate. The deliberate mismatch returns **stop** with exit code 3. No ERP connection or order writes are involved. See [the reference contract](docs/PILOT.md) and [aggregate result](proof/pilot.json).

For a separate check across the filesystem boundary, run `node judge-run.cjs` from this folder with Node.js 24. The script starts the CLI four times with the same input in a temporary directory. It verifies a rejected subtotal leaves no order files, both valid projections reproduce all ten expected rows, manifests match the files and a simulated model failure produces identical CSV bytes after one retry. It removes the temporary directory on exit. No external dependencies or accounts are needed.

## Try the price decision first

[Compare two candidate imports](https://mendline-orders.pairedravioli32.chatgpt.site/#prices). A 0.006845 score gap hides USD 201.50 between two order totals. Try **773.51** and then **773.50** with **Verify subtotal**. Only the latter matches a single projection. The decision is limited to this batch. [Inspect the algorithm and both CLI outcomes](docs/SUBTOTAL.md).

Version 1.1 introduced exact subtotal matching, currency symbol and quantity checks, filtering of date evidence, and a dictionary baseline. This archive is the current source. The GitHub v1.0 release is a historical snapshot. Its 76-second video is the middle of the new walkthrough. All versions were prepared during December 2026.

## Run it

Open **dist/index.html** directly in a recent browser. The offline path uses the same engine on the main thread. No install, network, API key or account is needed. For background processing, serve **dist/** with any static HTTP server. For example, run the following from the extracted directory and open http://127.0.0.1:8080/.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

A hosted copy serves the same files. Its Source action offers an archive of the project. In a source checkout the folder itself contains that code. The GitHub checkout streams the video from the deployment when you choose to play it. For offline playback, use the full ZIP with a local video in dist. The checksum file in each edition covers that edition only. The Source button links to the hosted ZIP. Private submission notes are distributed separately.

### A two-minute inspection

1. **Harbor** loads on open with an explicit DMY contract for this example only. Inspect HB-8041 to see the original and corrected date, quantity, price and currency. Of 120 rows, 113 pass, 5 are held and 2 link to originals. The 432 edits describe released cells only. Lines 82 and 96 share a key but disagree on quantity.
2. Use **Test retry** to inject a single failure. The trace shows the retry and the tool calls. The first attempt deliberately fails before scoring.
3. In **Import CSV**, choose **Competing prices**. Even two high scores can be unsafe. The best alternate plan is about 0.007 behind the winner. The minimum gap is 0.18. The demo supplier rule designates column 5, Unit price. Select that numbered source in Field mapping and apply. Ten lines now pass. Export both files. The original v1.0 browser proof in this bundle was captured from this flow. The tests replay and verify its clean output against the current engine.
4. Choose **Ambiguous dates**. All eight lines are held. Confirm day-first in Field mapping to see eight releases. If you do not know the policy, leave them on hold.
5. Open **Benchmarks**. Run the 100-feed suite, inspect its separate date failures and download the evidence. No uploaded file is involved.
6. Load [Cents or dollars?](https://mendline-orders.pairedravioli32.chatgpt.site/#cents). An amount of 1250 has a valid numeric type but represents 12.50 USD if the heading declares cents. The agent holds both records instead of releasing them at 100 times the intended price. [See the 16 additional checks and limits](docs/BUSINESS-RULES.md).

### Batch integration and checks

Use Node.js 24. The program and tests have no npm dependencies. Output paths must be new. These commands assume a POSIX shell.

```sh
node cli/mendline.cjs samples/harbor_orders.csv --date-order DMY --retry-test --out harbor
node cli/mendline.cjs samples/birch_prices.csv --map unit_price=5 --strict --out birch
node --test tests/*.cjs cli/*.test.cjs policies/*.test.cjs mapper/*.test.cjs
node benchmark/run.cjs --details
node benchmark/latency.cjs .
node mapper/evaluate.cjs
node mapper/train.cjs
```

Try `node cli/mendline.cjs samples/harbor_orders.csv --strict --out hold` separately. Expected exit 4 with no clean.csv. A blocked plan returns 3. With no explicit convention the default is hold. Harbor then has 77 ready, 42 held and one duplicate. New uploads never inherit the built-in sample policy.

## What is autonomous

One task-specific agent uses a learned scorer, a planner and deterministic tools. Intake identifies the file dialect. Schema-7 estimates seven labels per column. The planner selects distinct columns, excludes each chosen edge in turn and recomputes the best global assignment. It decides whether to proceed or surface an unresolved field. The normalizer and reconciler group by order ID and SKU. The verifier checks the source partition, output constraints and consistency of every release. A user pin changes the search space, then the entire run is recomputed from original cells. The named stages are software components of one agent. There is no LLM, remote inference endpoint, generated repair code or external transaction.

### State, limits and operations

- Browser state consists of the current report, the source text, options and up to 30 run summaries in tab memory. Replacing a run cancels its worker. A 15-second watchdog applies to the worker path only. A worker startup failure can fall back to local main-thread execution. Model inference retries a transient failure once.
- The CLI writes audit records and uses new directories. The policy replay tool uses a trusted baseline and rechecks the previous input, model, ordered headers, assignments and column profiles before applying operator-confirmed choices to a later batch in strict mode.
- The contract requires at most 5 MiB, 25,000 rows and 64 columns, and one logical order line per order ID and SKU. A batch is held in memory. Independent feeds can run in separate workers or jobs. Never split a feed across workers without reconciling duplicate keys globally. Thread count, tenancy, queue capacity and retention are deployment responsibilities.
- A valid structure is no guarantee of business meaning. Silent date switches, novel names, mixed locales, swapped lookalike fields and changes after the first 128 rows can fool inference. Check new suppliers. Keep inputs and audit outputs private. No ERP writes, billing system, multi-tenant access controls or production customer trials are claimed.

## Evidence

| Question | Where to look |
| --- | --- |
| How does a decision work? | [Engine reference](docs/ENGINE.md), [model card](mapper/MODEL.md) |
| Can I reproduce the scores? | [Paired benchmark and negative control](benchmark/README.md), [result JSON](proof/benchmark.json) |
| What crossed the boundary? | [Browser audit](proof/birch-audit.json), [downloaded CSV](proof/birch-clean.csv), [strict CLI manifest](proof/harbor-strict.json) |
| Can I run it unattended? | [CLI](cli/README.md), [supplier policy replay](policies/README.md) |
| Who would use this? | [Pilot design](docs/PILOT.md) |
| What was used to build it? | [Credits and disclosure](CREDITS.md) |

## Measured limits

The 100 synthetic feeds yield 580 of 690 correct eligible lines with the model, 522 with its normalized dictionary and 174 with canonical names under the default hold policy. On a separate hidden date switch, inference gets 10 of 120 dates wrong. The default holds those ten and releases 110 correctly. In an earlier release on one Linux host, eleven measured 25,000-line batches after two warm-ups took a median of 556 ms, spanning 459–819 ms. The [raw timings](proof/latency.json) cover the in-memory engine on a single-price fixture. They exclude file I/O and rendering. The subtotal path performs more verification work.

The training copy in mapper/mapper.js and runtime copy in dist/mapper.js must be identical. If you retrain with --write, copy the new model to dist after review and regenerate the evidence. The parity tests intentionally catch changes.
