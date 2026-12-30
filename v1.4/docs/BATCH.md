# Check independent order files together

Run a read-only preflight before staging. Node.js 24 is sufficient. No database, network access, ERP credentials or package installation is needed.

```sh
node cli/batch.cjs --jobs 2 samples/pilot-approved.csv samples/birch_prices.csv samples/harbor_orders.csv
```

This example deliberately exits 3. The four canonical rows pass. Both candidate price columns on the ten-row Birch file look credible, so its mapping is blocked. Harbor has 42 held rows and one duplicate. All 120 Harbor rows stay in review. The report counts 134 parsed records, including four from a fully passing feed.

## Decision contract

- Use the process exit code and top-level JSON status together. Exit 0 means all inputs passed this preflight. Exit 3 requests review. Exit 1 means processing failed. Exit 2 signals invalid arguments. A crash, timeout, missing report or incomplete response must stop the batch.
- Each file runs with the default hold policy for ambiguous dates. The worker never carries mappings or supplier policies from one job to the next. An unresolved plan blocks the feed. One held or duplicate line places the entire feed in review. Input and parsing errors count as errors. Other workers may finish to provide diagnostics.
- Per-file positions start at one and follow argument order. Per-file status describes a single engine run. The separate repeated flag marks **every** occurrence of byte-identical content in this invocation. Even when those feeds would separately pass, repeated inputs prevent a batch pass and receive no output digest.
- Parsed rows are the sum of blocked, candidate, held and duplicate rows. Rows on failed inputs are unknown and excluded. Passing rows are a subset of candidates from complete, individually passing, non-repeated inputs. Counts preserve file multiplicity. A failed batch never authorizes partial release.
- JSON includes SHA-256 digests of readable source bytes and canonical CSVs for individual non-repeated passes. No raw cells or file paths are included. Treat hashes and statistical summaries as private. No files are written. The utility cannot commit orders, prove supplier intent or validate a contract price. Use [independent reference checks](GUARD.md) where approval evidence exists.

## Boundaries and failure handling

Feed 1–256 stable local regular files per invocation. Keep each supplier batch together. Use disjoint sets of orders. Repeated-file detection cannot detect overlapping keys across different files, and the pool has no history across runs. Never split one file into chunks to bypass the per-file limits of 5 MiB, 25,000 rows and 64 columns.

The pool runs one complete engine job per worker, with one to four workers and a default of two where available. Each worker pulls its next path after returning its previous summary. Only bounded summaries cross worker boundaries. Each job has a 30-second watchdog including startup for its first job. A worker failure or missed deadline cancels the pool and discards any partial report. Each worker requests a 256 MiB V8 old-generation limit. This is a heap setting, not a cap on process memory. Workers share machine resources and do not isolate tenants.

## Reproduce local throughput

```sh
node benchmark/parallel.cjs
node --test tests/batch.test.cjs
```

The benchmark generates twelve independent single-price feeds of 2,500 synthetic lines each. An independent formatter constructs expected output directly from the generator's values. The benchmark checks all input and canonical output digests, status and counts after every run. With worker count removed, ordered reports must match exactly.

One warm-up in each mode precedes four measured pairs with alternating execution order. Each timed run includes startup, local disk reads, inference, verification, hashing and shutdown. Fixture generation, comparison to expected results and any ERP staging are outside the measured interval.

| Workers | Median for 30,000 rows | Rows per second |
| --- | ---: | ---: |
| 1 | 1,483.857 ms | 20,218 |
| 2 | 744.160 ms | 40,314 |

The [recorded run](../proof/parallel.json) on one Linux host gave 1.99× throughput. Results can vary substantially with CPU, disk cache, input complexity and other processes. Small jobs may be slower in parallel. The benchmark uses independent files with clear schemas. It measures neither concurrent customer capacity nor time saved by a reviewer.
