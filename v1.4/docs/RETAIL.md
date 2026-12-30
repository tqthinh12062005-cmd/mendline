# A public transaction replay

Run `node benchmark/retail.cjs` from the extracted release. The script uses a 26-line extract from the first five invoice numbers 536365 through 536369, dated 2010-12-01. It asks the ordinary model and planner for a mapping, with no supplied mapping or reference. It compares every proposed field and checks five invoice totals in pence. The expected order is specified by the dataset schema. The control totals are computed from the source values, not a second approval. A pass here checks schema handling and precise preservation, not supplier correctness.

**Source and license.** Daqing Chen (2015), [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The transaction facts were read from [this public tabular view](https://huggingface.co/datasets/pavan-naik/Online-Retail/viewer). The adapted CSV in samples and dist and its underlying data retain CC BY 4.0. The authors and hosts do not endorse Mendline.

**Changes.** Selected the first five invoice groups in file order. Dropped the customer field, product descriptions and location. Retained invoice number, stock code, quantity and unit price. Reordered columns, converted timestamps to ISO calendar dates without time, formatted prices to two decimal places and added GBP because the UCI dictionary specifies sterling. No customer identifier is included. No backfilling, additional training or external calls during the test.

This small contiguous slice contains UK retail sales from one day and one schema. It is an external smoke test, not a new supplier pilot, an independent approval, a test of cancellations, or evidence of savings. The two-price guard is assessed separately using controlled synthetic changes.
