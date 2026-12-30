# Pilot design for a distributor

An order operations team receives recurring files from several suppliers. A renamed price column, a decimal convention change or a duplicate line can require manual review before the ERP import. Mendline can sit between the inbound folder and staging, using the command-line gate. No production deployment at a customer is claimed.

## Reproduce an intentional failure

From the repository root, run with Node.js 20 or later. No installation or credentials are needed.

```sh
node --test cli/pilot.test.cjs
node cli/pilot.cjs samples/pilot-input.csv samples/pilot-approved.csv
```

**Expected result — `stop`, exit 3.** Both files are synthetic. Of five input lines, one repeats a prior line and one has an ambiguous date. Three proposals pass internal verification. Two match the four reviewed lines exactly. The third, PX-102, has a well-formed price of 9.60 where the example approval specifies 6.90. Internal checks cannot recover a business fact absent from the file. The held PX-103 date and the wrong price leave two approved lines without an exact match.

## Try a new supplier offline

1. Freeze one source batch and an independently reviewed list of all lines eligible for import. Use separate, authorized local copies. Resolve any reviewer disagreement before running the comparison. Generating the reference from Mendline's own output would invalidate the test.
2. Use regular UTF-8 files up to 5 MiB and 25,000 data records each. The reference is comma-separated, with this exact first line and no extra columns.

```csv
order_id,ordered_at,sku,quantity,unit_price,currency
```

3. Keep one row per case-sensitive (order_id, sku) pair. Exclude lines the reviewer rejected. Use the header alone if none qualify. Use safe, trimmed identifiers up to 128 characters, real YYYY-MM-DD dates, positive integer quantities up to nine digits and exact prices with up to twelve digits before the point and two after. Omit leading zeroes except the zero before a fraction. Use supported uppercase currency codes. JPY, KRW and VND require .00.
4. Run `node cli/pilot.cjs supplier.csv approved.csv`. The engine processes the supplier file alone with automatic mapping and a fixed hold on dates with two distinct interpretations. No neighboring date, manual override, subtotal or reference value resolves ambiguity in this evaluation.
5. Investigate any discrepancy against the original documents. Keep ERP writes disabled. After a change, evaluate fresh batches before drawing conclusions.

The only output is aggregate JSON on stdout. The command writes no files and makes no network calls. File paths may remain in shell history and small counts may be sensitive. Keep both local. Separate files alone cannot establish independent review or verify that the batch and approvals belong together.

| Exit | Status | Interpretation |
| --- | --- | --- |
| 0 | `matched` | Every approved row matched exactly and there were no holds or extra proposals. Identical duplicates may have been collapsed. |
| 1 | `error` | Invalid arguments, input, reference or execution. No comparison is valid. |
| 2 | `review` | No incorrect proposals, but rows were held or approvals were missing from the proposals. |
| 3 | `stop` | At least one proposal disagreed with the reference. |
| 4 | `blocked` | Mapping unresolved. All input rows count as blocked and none were proposed. |

The report counts hypothetical releases. No order is sent. `incorrectReleases` combines unexpected keys and changed rows. `missedEligible` combines missing keys and changed rows. A changed row contributes to both totals because a wrong proposal displaced a correct approval. `differentFields` counts each differing field on shared keys. These counts can overlap. For a nonempty reference, coverage is `exactMatches / approved`. A match only describes this batch under the reviewed key policy. The tool cannot measure operator time, establish commercial value or detect errors shared by both files.

## What to measure

Run in shadow mode against a small set of previously reviewed supplier batches. Keep them on the operator's infrastructure. Two reviewers should settle the intended date convention, identity key, currency, unit price and expected disposition before the model sees each new file. Hold out whole suppliers and later delivery dates.

| Metric | Definition |
| --- | --- |
| Wrong release | A released line whose key, date, price, currency or quantity differs from the reviewed source, or which should have been held |
| Coverage | Correctly accepted eligible lines divided by all eligible lines |
| Review cost | Observed operator minutes from intake to a reviewed release, including interventions |
| Recovery | Comparison of original and fault-injected outputs, excluding timing and trace metadata |

Compare with the current importer, an exact-header control and a maintained supplier dictionary. Keep a separate incident log for silent changes. Stop the pilot on a wrong release and return that supplier to review. Preserve original files, operator decisions and the manifest only under the relevant retention policy.

## Commercial hypothesis

A distributor may pay for a managed library of reviewed supplier policies, drift alerts and ERP staging adapters. The initial buyer is the operations lead responsible for order intake. Validate willingness to pay against measured labor savings and onboarding effort.

Monthly labor value = monthly batches × observed minutes saved per batch × loaded hourly cost ÷ 60. Subtract review, integration and support costs. No assumed labor rate, revenue or production accuracy is built into the evaluation.
