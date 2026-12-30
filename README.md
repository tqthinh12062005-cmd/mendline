# Mendline 1.4 · Can we trust this order import?

[**Check an order**](https://mendline-orders.pairedravioli32.chatgpt.site/release.html) · [Watch the 160-second demo](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#video) · [Source and instructions](v1.4/README.md) · [Evaluation](v1.4/docs/EXTERNAL.md)

Two wrong prices can cancel each other out. Two cartons can look just like two individual items in a spreadsheet. Mendline's local classifier proposes a schema for a supplier CSV. The release check compares competing price columns against a trusted subtotal, checks the units and verifies each row against an independent approval file before enabling export.

## Try it in a minute

- Start with the altered order. The total is USD 773.50, but two prices are off by six cents in opposite directions. Only 8 of 10 lines match. Export stays locked.
- Select **Corrected order** to verify all 10 lines and download the checked CSV.
- Try [price per 100 items](https://mendline-orders.pairedravioli32.chatgpt.site/release.html#scale) and [carton quantities](https://mendline-orders.pairedravioli32.chatgpt.site/release.html#cartons). [Both unit checks](v1.4/docs/UNITS.md) can catch errors even if the numbers match. Mendline puts these imports on hold without guessing a conversion.
- [Inspect a multi-file conflict](https://mendline-orders.pairedravioli32.chatgpt.site/operations.html#batch) or [simulate a review](https://mendline-orders.pairedravioli32.chatgpt.site/operations.html#pilot) without writing to an ERP.

## Reproduce it locally

From the repository root, use Node.js 24. No package install or API key is required. Order checks run offline. The walkthrough streams from the [hosted video](https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-v1.4-Demo.mp4). The [complete ZIP](https://mendline-orders.pairedravioli32.chatgpt.site/Mendline-v1.4-Source.zip) includes the video for offline playback.

```sh
cd v1.4
node --test tests/units.test.cjs
node benchmark/external.cjs
node --test tests/*.cjs cli/*.test.cjs policies/*.test.cjs mapper/*.test.cjs
```

The full ZIP has SHA-256 `35d606745fb2ba35f99efc7fa58c91580fbd185a2c5f294ed7e2e173df1ca4e5`.

The independent line check is specific to the release workflow. An incorrect supplier declaration or a shared mistake across both inputs can still pass. The [historical checks](v1.4/docs/EXTERNAL.md) cover selected transactions with different test objectives. They cannot establish production accuracy or savings.

See [authorship and component credits](v1.4/CREDITS.md), [data sources and adaptations](v1.4/docs/EXTERNAL.md) and [the original retail extract](v1.4/docs/RETAIL.md). Earlier flat files at the repository root preserve the first prototype. Use **v1.4/** for this submission. [Archived v1.3 notes](https://github.com/tqthinh12062005-cmd/mendline/blob/2f962bb0b53ee30f5ada30449fd5d8fe19851e6e/README.md).
