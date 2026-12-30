# Supplier policy replay

Use an operator-reviewed CLI run to process the next delivery from the **same supplier**. A prior CSV plus its trusted manifest form the saved policy. No account, database, network connection or package install is needed. Keep separate baselines for each supplier and contract.

From the repository root with Node.js 20 or later, try this synthetic example.

```sh
printf 'order_id,ordered_at,sku,quantity,unit_price,currency,price\nA1,31/12/2026,B1,2,5.00,USD,6.00\n' > prior.csv
printf 'order_id,ordered_at,sku,quantity,unit_price,currency,price\nA2,07/08/2026,B2,3,9.00,USD,24.00\n' > incoming.csv
node cli/mendline.cjs prior.csv --strict --map unit_price=5 --date-order DMY --out reviewed
node policies/replay.cjs --manifest reviewed/manifest.json --previous prior.csv --out delivery incoming.csv
node --test policies/replay.test.cjs
```

The known contract uses the fifth column as unit price and puts the day first. The delivered line should read `A2,2026-08-07,B2,3,9.00,USD`. The ordinary CLI asks for a choice when both prices are plausible. Replay carries only the explicit operator decisions forward. Automatically chosen columns must still be assigned to the same positions by the current planner.

## Acceptance checks

1. Supply a trusted local `mendline.run/1` manifest from a verified, successful, non-test run with at least one clean row and zero holds. Verify the supplier's definitions before choosing this baseline. The wrapper compares source bytes, model identity, code fingerprints and thresholds, re-executes the prior policy, then checks its plan, counts, date evidence, source links and clean CSV fingerprint. A software change requires fresh review.
2. Compare the complete ordered header array after the parser trims whitespace, including unused columns, and require the identical delimiter. Reject duplicate names after NFKC normalization, lowercasing and collapsing whitespace.
3. Reapply explicit column pins only. The v1.2 CLI defaults to hold. A baseline with hold keeps ambiguous dates on hold, even if its evidence suggested DMY or MDY. An explicit DMY or MDY policy persists for the same supplier. The wrapper rejects an absent policy, `auto`, or a mismatch between the recorded policy and the effective date order. Generate a fresh reviewed baseline after upgrading.
4. Require a verified new assignment, the same six positions, and model score ≥ 0.70 on each selected column in both runs, including manually pinned columns. Block any field–column score change greater than 0.20 or a new competitor within 0.18 of the selected column. A competing source already observed in the trusted baseline may remain.
5. Compare the model's first-128-row profiles of each selected column. A change greater than 0.35 in any date, currency, digit-only, decimal, money, mixed-alphanumeric, missing or percent fraction blocks replay. These are conservative operating thresholds. Small batches can cause false alarms.
6. On success, invoke the ordinary CLI with an argument array, no shell, a private snapshot of the checked bytes and mandatory strict mode. The CLI validates all records. Use a fresh destination directory. Check the generated manifest before consuming a release.

| Exit | Meaning |
|---|---|
| 0 | Verified release. The output includes clean.csv and manifest.json. |
| 1 | Read, parse or execution error. Inspect the message and any incomplete output. |
| 2 | Incorrect command arguments. |
| 3 | Policy drift, unsuitable baseline or blocked assignment. Preflight writes no output directory. Review the supplier contract and run the ordinary CLI to establish a new baseline. |
| 4 | Strict row hold. Inspect quarantine.csv and manifest.json. The CLI withholds clean.csv. |

The command prints a compact JSON summary for normal runs. Keep the summary with the new manifest to preserve the prior and current source fingerprints. Existing output directories are never reused.

## Boundaries

Each CSV must be a regular UTF-8 file up to 5 MiB, 25,000 data rows and 64 columns. The prior manifest is limited to 1 MiB. Files are processed in memory. The temporary snapshot uses a private directory and is removed on normal exit. A process crash can leave a copy in the OS temporary directory.

Fingerprints detect inconsistent inputs. They cannot authenticate the operator, origin or contents of a supplied manifest. Use trusted local code, private storage, stable inputs and an operator-controlled output location. Profiles cannot detect every change, especially semantic swaps between similar columns, shifts after row 128 or unannounced changes between equally plausible date conventions. For uncertain feeds, choose hold and review the underlying supplier contract. Keep the raw baseline only under the data retention rules that apply to that supplier.

A batch-specific supplier subtotal cannot establish a reusable field choice. A manifest with comparison evidence cannot be used as a policy baseline. Reconcile each batch separately or obtain a reviewed supplier mapping.
