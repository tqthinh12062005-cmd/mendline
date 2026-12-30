# Release review · December 2026

The sole entrant directed the product and coordinated the build, deployment and demo with OpenAI Codex. See CREDITS.md for authorship and data provenance. The following decisions can be checked from the release. This record describes the work product. It does not certify that one person manually performed the engineering.

| Failure to guard against | Decision | Executable evidence |
| --- | --- | --- |
| Both price fields pass the learned score threshold | Challenge the winning mapping and seek an independent subtotal | node judge-run.cjs |
| Changes of six cents in opposite directions make that test pass | Require a separate approved CSV in release-check mode and withhold every row on a mismatch | node --test tests/guard.test.cjs |
| All gains in the first study depend on one header layout | Give comparison methods the new aliases and freeze another 24 layouts before evaluation | node benchmark/challenge.cjs |
| Synthetic tests alone do not show real file handling | Run a documented historical retail extract without fitting new weights | node benchmark/retail.cjs |
| One order can repeat on different lines | Keep each complete feed in one worker, then compare sequential and parallel outputs | node benchmark/parallel.cjs |
| A per-100 price or a carton quantity looks numeric | Stop before release, even with matching amounts | node --test tests/units.test.cjs |
| Another source file repeats an order line | Withhold the batch on a duplicate or conflict | node --test tests/reconcile.test.cjs |
| A sale amount disagrees with both quoted prices | Leave it unresolved, even when the preferred mapping is plausible | node benchmark/external.cjs |

## Operational pilot

The intended buyer is the order operations lead at a distributor that repeatedly imports spreadsheets and has item-level order approvals. Before connecting an ERP, run in shadow mode. Preserve the original files and protect the separate approvals. Use the same supplier batches with an experienced operator and with tool assistance. Measure review minutes, wrong releases and eligible rows recovered. Include approvals, setup, correction and held rows in the time measurements. Stop the pilot on any incorrect release. Evaluate scope for a per-connector subscription only after incremental labor savings exceed support and integration costs.

Open [the pilot](../dist/operations.html#pilot). Select Your files with an independently prepared approval and a single-price source. Review the matching counts and record the operator's observed times on the same batch, including corrections and setup. Download a local aggregate receipt. It contains no line identifiers. Reversing the order of assisted and manual runs between batches helps reduce learning effects. The examples are synthetic and the receipt cannot authenticate the timing or independence of approvals. Use the calculator on dist/inspect.html for assumptions. No customer has verified the economics. The tool does not send ERP transactions, authenticate approval origins, or manage tenants. The separate [multi-file check](RECONCILE.md) can block conflicting or duplicate keys within a single supplied batch. It keeps no ledger of prior imports. A shared error in both sources can pass. The release check is optional and applies only to the two-price comparison with an independent line file.
