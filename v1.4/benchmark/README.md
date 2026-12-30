# A paired test of automatic order recovery

Run `node benchmark/run.cjs` from the source root. Add `--details` for all ten scenario breakdowns. Tested on Node 24 without dependencies. Inputs and expected records are generated locally from a fixed design. The script loads the same mapper and engine files used by the application.

## Results with the default hold policy

The main suite crosses ten layouts with ten scenarios, yielding 100 synthetic CSV feeds and 1,200 source rows.

| Outcome | Exact headers | Alias dictionary | Mendline |
| --- | ---: | ---: | ---: |
| Complete outputs on feeds with eligible rows | 18 / 70 | 54 / 70 | 60 / 70 |
| Correct rows recovered from eligible inputs | 174 / 690 | 522 / 690 | 580 / 690 |
| Feeds correctly releasing nothing when nothing qualified | 30 / 30 | 30 / 30 | 30 / 30 |
| Wrong records among released rows | 0 / 174 | 0 / 522 | 0 / 580 |
| Identical results after one injected model failure | Not tested | Not tested | 100 / 100 |

Mendline blocked 20 feeds at mapping and held every row of 10 more for ambiguous dates. Among the 80 feeds with a completed plan, 580 rows passed, 370 went to review and 10 were duplicates. There was no human intervention.

The report includes a paired comparison with date inference enabled only for evaluation. See the `auto` field. This raises recovery to 207, 621 and 690 eligible rows for exact names, the dictionary and the model respectively. Every method uses the same date policy within each comparison. The `summary` and `breakdown` fields report the shipped defaults.

## When the supplier silently changes date order

Ten extra feeds each hide one month-first date inside 11 day-first dates. Both policies see identical bytes. For example, the automatic policy reads 07/03/2026 as March 7 when the source meant July 3. The verifier can check consistency with a chosen interpretation. It cannot recover an invisible locale change.

| Source and date policy | Correctly released | Wrongly released | Held for review | Release coverage |
| --- | ---: | ---: | ---: | ---: |
| Hidden switch, auto | 110 | 10 | 0 | 120 / 120 |
| Hidden switch, hold | 110 | 0 | 10 | 110 / 120 |
| Consistent convention, auto | 120 | 0 | 0 | 120 / 120 |
| Consistent convention, hold | 10 | 0 | 110 | 10 / 120 |

Release coverage includes incorrect releases. The strict hold policy withholds dates valid under two distinct readings even when all other evidence favors one. In the hidden-switch test, that sends exactly ten wrong dates to review. In the ten consistent date-evidence feeds already in the main suite, it also withholds 110 dates the automatic policy interpreted correctly. Each consistent feed has one unambiguous anchor and eleven ambiguous dates. Use hold for mixed-origin sources. Prefer ISO dates upstream when possible.

## Design

Three layouts use exact canonical field names and seven use variants, including Spanish, German and Vietnamese. Each trial shuffles column order and selects one of four separators. The scenarios cover ordinary imports, localized decimals, date-order inference with an anchor, distracting totals and shipment dates, conflicting line keys and duplicates, two prices with the same header, all-ambiguous dates, visibly mixed date conventions, a missing price, and invalid cells.

The dictionary control matches normalized headers against the model’s own alias bank. Each field requires one unambiguous match, and each source can be used only once. It recovers 522 of 690 eligible rows. The model recovers 58 more, an 8.4 percentage point increase in coverage on this fixture mix. The simpler exact control requires each canonical field name exactly once. It can reorder columns and ignore extras. Successful matches receive the same repair, reconciliation and verification logic with all six source indexes pinned. Thus the comparison isolates the ability to recover from header changes. The 30% exact-header mix is an experimental choice. Different layouts or a supplier-specific alias dictionary would change the gap.

Ground truth is constructed independently before serialization. A correct release requires all six canonical cell values and the expected source line. Complete feeds also require the correct quarantine lines and duplicate links, with no extra releases. Retry parity compares the whole engine result except its execution trace after checking that a single transient failure triggered exactly one retry. It does not test worker crashes, storage or network recovery.

These are controlled regression fixtures. Many aliases are known to the model. Results do not estimate field accuracy on unseen suppliers, time saved or financial impact. See the model card for a separate challenge using unfamiliar headers.
