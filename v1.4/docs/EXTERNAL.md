# Two historical checks beyond the original 26 lines

Run `node benchmark/external.cjs` with Node.js 24, or `node --test tests/external.test.cjs` to compare against [the recorded result](../proof/external.json). These checks are offline. They never fit weights. The inputs are adapted public transaction facts, with no names, customer numbers, street addresses or store locations. Both CSV extracts and their transaction facts in the report retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data providers and hosts do not endorse Mendline.

## 1. Can the local model preserve earlier invoice lines?

[Online Retail II](https://doi.org/10.24432/C5CG6D) by D. Chen (2012), UCI Machine Learning Repository. See the [source dictionary and license](https://archive.ics.uci.edu/dataset/502/online+retail+ii). We used the first eight invoice groups visible in the [attik data preview](https://huggingface.co/datasets/attik/Online-Retail-II-UCI), rows 1–96, invoice numbers 489434 through 489441 on 1 December 2009, stopping before 489442. We retained the postage line as recorded. This earlier period is part of the same UK retail data family as the [26-line check](RETAIL.md). The invoice IDs and dates in these extracts do not overlap.

[Adapted UK input](../samples/external-uk.csv). We preserved StockCode, Price, InvoiceDate, Invoice and Quantity in that order. We dropped descriptions, customer and country, converted timestamps to dates, used two decimal places and supplied GBP from the dictionary. The source layout provides an expected mapping independent of the model. The engine receives no manual column assignments. We check each exported field in sequence and freeze eight extended invoice sums in pence.

**Result.** All 96 lines mapped as expected, including the eight sums totaling GBP 4,699.46. This checks preservation on a single reordered layout. The sums come from the same rows, so they cannot establish that prices were correct.

## 2. Can a reported US sale decide between two prices?

Iowa Department of Revenue, Alcohol & Tax Operations Division, Alcohol Operations Bureau, *Iowa Liquor Sales*. The annual catalog pages for [2012](https://data.iowa.gov/catalog/dataset/1249), [2013](https://data.iowa.gov/catalog/dataset/1250), [2014](https://data.iowa.gov/catalog/dataset/1251), [2015](https://data.iowa.gov/catalog/dataset/1252) and [2017](https://data.iowa.gov/catalog/dataset/1254) identify the publisher and license. We relied on the historical snapshot values as printed in these two public views. They may differ from later state corrections.

- One example from [Alexander Dekhtyar's 2019 teaching note](https://users.csc.calpoly.edu/~dekhtyar/369-Winter2019/labs/lab1-new.369.pdf), pages 1–2, sale S08102400013.
- Eight rows from [Richard Liang's 2020 notebook](https://richardcmsc320final.github.io/), raw sample table Out[3], indices 1–4, 62950–62952 and 62954. We retained all displayed records for the five license-checked years listed above. The two displayed 2016 records were excluded because we could not confirm that year's catalog entry.

[Adapted US input](../samples/external-iowa.csv). We reduced each transaction to seven published fields. We removed dollar signs, converted US dates from month/day/year to ISO, and kept the reported quantities and amounts even where the arithmetic disagrees. For this test one invoice/item identifier represents a single sale line, never a complete multi-line invoice. A fixed adapter maps item number to SKU, uses the recorded bottles sold as quantity, adds USD, and places state bottle cost and state bottle retail under two generic unit-price headings. This tests price selection on historical values, not raw header discovery. The sale amount is provided as a separate control for the one line and never appears among the source columns.

**Result.** Without the control all nine examples were held. With the reported sale amount, six matched quantity times retail and three matched neither quoted price times quantity. The same outcome held after swapping the two price columns. The swap is a control, not another nine historical observations.

| Invoice/item | Calculation | Decision |
| --- | --- | --- |
| S08102400013 | 24 × USD 3.31 = 79.44, 24 × USD 4.96 = 119.04, reported 119.04 | Retail matches |
| INV-04183000098 | 1 × USD 6.96 or 10.44, reported 125.28 | Hold |
| INV-02904200001 | 1 × USD 5.23 or 7.85, reported 94.20 | Hold |
| INV-02566000014 | 1 × USD 14.00 or 21.00, reported 119.88 | Hold |

We do not infer a reporting error, unit conversion, discount or loss from a mismatch. An operator would need the original trading terms. The extra one-cent change in the automated tests is a synthetic counterfactual and is excluded from the historical count.

## Interpretation

The two checks cover 105 additional lines. Their tasks differ, so combining them into one accuracy percentage would be misleading. These small convenience samples provide no independently approved order file, customer pilot, production-safety estimate or measured business savings. The SHA-256 values identify the adapted CSVs with LF endings. They do not prove origin, an independent time of collection or completeness of a live data portal.
