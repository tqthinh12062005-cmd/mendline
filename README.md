# Mendline 1.3 · Two wrong prices, one exact subtotal

[**Run the live release check**](https://mendline-orders.pairedravioli32.chatgpt.site/release.html) · [**Get the complete v1.3 source ZIP**](https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-Source.zip) · [**Watch the 2:32 demo**](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#video) · [Inspect results](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#proof)

Two errors of +6 and −6 cents leave USD 773.50 unchanged. Select **Corrected order** after the first check. An independently approved line file changes the outcome from a blocked batch with 8/10 matches to 10/10 and a downloadable CSV.

**Which files to use.** The linked ZIP contains the complete December v1.3 application, CLI, trainer, 171 tests, evidence and video in their runnable directory structure. Use it for the current implementation. This repository's older flat files and GitHub's automatically generated archives retain the original prototype.

ZIP SHA-256: `c2cdbb3cb91c1cef5acc197de11f5fa3ab6ade74638ed58a65139065a9387ccf`

After extraction, open `dist/release.html` offline or run these checks from the extracted directory with Node.js 24. The first command should stop with exit code 3. The second should pass. The release check is optional and requires a trusted subtotal and independently approved lines.

```sh
node cli/guard.cjs samples/guard-tampered.csv samples/guard-reference.csv --subtotal "USD 773.50"
node cli/guard.cjs samples/guard-clean.csv samples/guard-reference.csv --subtotal "USD 773.50"
node benchmark/retail.cjs
node benchmark/challenge.cjs
node benchmark/parallel.cjs
node --test tests/*.cjs cli/*.test.cjs policies/*.test.cjs mapper/*.test.cjs
```

The entrant shaped the product direction and coordinated deployment and demonstration. OpenAI Codex contributed to the concept and generated the software, synthetic fixtures, training pipeline, tests, documentation, demonstration and submission materials. Narration by OpenAI Sound. See CREDITS.md inside the release for tools, fonts and licensing.

Historical evaluation only: 26 lines from D. Chen (2015), [Online Retail, UCI](https://doi.org/10.24432/C5BW33), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted by selecting five invoices, removing identifying and descriptive fields, reordering fields, normalizing dates and prices, and adding GBP. All other test feeds are synthetic. No ERP writes, customer deployments or measured savings are claimed.

---

## Original v1.0 reference (historical)

# Mendline

[**Try the working app**](https://mendline-orders.pairedravioli32.chatgpt.site/) · [**Watch the 76-second demo**](https://youtu.be/UoWja2XZfSM) · [**Run the benchmark**](https://mendline-orders.pairedravioli32.chatgpt.site/#benchmark) · [**Inspect the model**](MODEL.md)

[![Mendline routes 120 synthetic order lines into 113 ready, five held and two duplicates. Click to open the app.](Mendline-Cover.png)](https://mendline-orders.pairedravioli32.chatgpt.site/)

**Can we trust this import?** Mendline is a local AI agent for supplier order files. It infers a mapping, tests the best competing interpretation, transforms permitted values, reconciles repeated keys and checks each released row against its source. A weak plan blocks the feed. A bad line goes to review.

## Run it

Open **index.html** directly in a recent browser. The offline path uses the same engine on the main thread. No install, network, API key or account is needed. For background processing, serve **the project directory** with any static HTTP server. For example, run the following from the extracted directory and open http://127.0.0.1:8080/.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

All project files sit together at the repository root. The hosted source ZIP uses subfolders. Both editions run the same model and order checks. Only the optional video and hosted download need an internet connection.

### A two-minute inspection

1. **Harbor** loads on open. Inspect HB-8041 to see the original and corrected date, quantity, price and currency. Of 120 rows, 113 pass, 5 are held and 2 link to originals. The 432 edits describe released cells only. Lines 82 and 96 share a key but disagree on quantity.
2. Use **Test retry** to inject a single failure. The trace shows the retry and the tool calls. The first attempt deliberately fails before scoring.
3. In **Import CSV**, choose **Competing prices**. Even two high scores can be unsafe. The best alternate plan is about 0.007 behind the winner. The minimum gap is 0.18. The demo supplier rule designates column 5, Unit price. Select that numbered source in Field mapping and apply. Ten lines now pass. Export both files. The browser proof in this bundle was captured from this flow.
4. Choose **Ambiguous dates**. All eight lines are held. Confirm day-first in Field mapping to see eight releases. If you do not know the policy, leave them on hold.
5. Open **Benchmarks**. Run the 100-feed suite, inspect its separate date failures and download the evidence. No uploaded file is involved.
6. Load [Cents or dollars?](https://mendline-orders.pairedravioli32.chatgpt.site/#cents). An amount of 1250 has a valid numeric type but represents 12.50 USD if the heading declares cents. The agent holds both records instead of releasing them at 100 times the intended price. [See the 16 additional checks and limits](BUSINESS-RULES.md).

### Batch integration and checks

Use Node.js 24. The program and tests have no npm dependencies. Output paths must be new. These commands assume a POSIX shell.

```sh
node mendline.cjs harbor_orders.csv --retry-test --out harbor
node mendline.cjs birch_prices.csv --map unit_price=5 --strict --out birch
node --test *.test.cjs
node benchmark.cjs --details
node evaluate.cjs
node train.cjs
```

Try `node mendline.cjs harbor_orders.csv --strict --out hold` separately. Expected exit 4 with no clean.csv. A blocked plan returns 3. An ambiguous date can be held even with an anchor by choosing `--date-order hold`.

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
| How does a decision work? | [Engine reference](ENGINE.md), [model card](MODEL.md) |
| Can I reproduce the scores? | [Paired benchmark and negative control](BENCHMARK.md), [result JSON](benchmark.json) |
| What crossed the boundary? | [Browser audit](birch-audit.json), [downloaded CSV](birch-clean.csv), [strict CLI manifest](harbor-strict.json) |
| Can I run it unattended? | [CLI](CLI.md), [supplier policy replay](REPLAY.md) |
| Who would use this? | [Pilot design](PILOT.md) |
| What was used to build it? | [Credits and disclosure](CREDITS.md) |

The trainer, CLI and browser share mapper.js. Reproduce the weights with `node train.cjs`. Review any intentional model update and regenerate the evidence before deployment.

## Reproduction note

The browser audit and strict manifest record runs of the original demonstration. Elapsed times, code fingerprints and worker mode can differ across builds. Run the tests to verify source rows and decisions. Generate a fresh local baseline before using policy replay.
