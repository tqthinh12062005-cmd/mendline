# Does the model add value beyond a bigger dictionary?

The original [100-feed test](../benchmark/README.md) varied ten scenarios across ten layout slots. The six headings in its last slot account for all 58 additional rows recovered by Mendline over the alias dictionary. Adding that slot to the dictionary closes the original gap. This follow-up starts with those six extra aliases already available to two baselines. It also tests approximate spelling matches.

## Reproduce

Use Node.js 24 at the root of the extracted source. No installation or network access is needed.

```sh
node benchmark/challenge.cjs
node --test tests/challenge.test.cjs
```

The [full report](../proof/challenge.json) includes every attempted layout, its original headers, unseen names and each method's status and row counts. The test compares the regenerated report against that file. To inspect the actual inputs, run the following from the project root.

```sh
node -e "for (const f of require('./benchmark/challenge-data.cjs')) console.log(f.label, f.csv)"
```

## What was fixed before measurement

A separate OpenAI Codex agent authored the [inputs and expected outputs](../benchmark/challenge-data.cjs) for this follow-up during the December build. It knew the previous benchmark and product description. Before opening the model or its alias lists for this exercise, it fixed the 24 layouts, all values, and the four cases where a complete hold was required. Fixture construction imports no application logic. Neither the model nor the fixtures were changed in response to these scores.

The runner checks SHA-256 of the UTF-8 bytes of `JSON.stringify(fixtures)` before evaluating. The value is `d0f5cb40090abeec4f134ae3591db9a6519e3b9a1a39e4d436f5835101c5aa2a`. This identifies the fixtures for reproduction. It provides no independent timestamp. The report also identifies the unchanged Schema-7 model file.

Each file has 12 synthetic lines with ISO dates, two lines per order, distinct order and SKU pairs, integer counts and single-currency decimal prices. Columns vary in order, abbreviations, language and naming style. Extra columns include warehouse codes, dates, line totals and a quoted note containing a comma. Across 22 of 24 layouts, 71 distinct normalized names, including distractors, are absent from both the original alias bank and the generated training header vocabulary. This counts names after the model's normalization with spaces removed. Other names are familiar. Values follow the same broad domain conventions as the application.

The first 20 files contain 240 eligible rows. On four further files, equally plausible price, count, SKU or date columns have no supplier convention. Any release in these four files counts as an error. The model receives no expected rows or reference document. The scorer checks each release against all six expected values and the original line number. Duplicate or unrequested releases count as incorrect. A held eligible line reduces coverage.

## Results

| Mapping method | Correct rows / 240 | Complete eligible files / 20 | Wrong releases | Complete holds / 4 required |
|---|---:|---:|---:|---:|
| Exact canonical name | 0 | 0 | 0 | 4 |
| Original normalized alias dictionary | 36 | 3 | 0 | 4 |
| Dictionary with last legacy layout added | 36 | 3 | 0 | 4 |
| Fuzzy match with that enlarged dictionary | 108 | 9 | 0 | 4 |
| Mendline default planner and model | 168 | 14 | 0 | 4 |

All four header-only baselines require six distinct source columns. An unresolved mapping withholds the file. Resolved maps use the same application with the field choices pinned and downstream checks active. The fuzzy baseline independently ranks columns per field by the best Sørensen–Dice overlap of character trigram sets across the enlarged aliases. It requires a minimum of 0.70 and a lead of 0.10, with no column reuse. The thresholds are fixed heuristics. Mendline can also use value profiles and joint assignment. The comparison measures that combined workflow and cannot isolate the effect of learned weights.

Mendline recovered 60 extra rows over the fuzzy baseline across five layouts. The gains came from Coldroom, Market, Supplier, EDI and VN shop. Six eligible files were missed completely, including Textiles, Hardware, Warehouse and the Spanish, German and Polish examples. The four stops were common to every method. No extra safety credit is inferred from exceeding a method that abstains.

These are controlled synthetic examples with recurring value patterns. The names describe fixtures and do not identify vendors. This is neither a blinded external trial nor evidence of customer accuracy, savings, market demand or language-wide performance. A stronger dictionary built after seeing this evaluation might close the gap again. For field validation, freeze a baseline before receiving any new supplier files, use permissioned inputs, measure wrong releases and reviewer time against independently approved rows, and stop on the first discrepancy.
