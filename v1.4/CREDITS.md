# Mendline credits · December 2026

## My role

I am Mendline’s sole entrant in the [Zyrelyx Global AI Hackathon](https://devpost.com/software/mendline-z6igv4). I shaped the product direction, set development priorities and coordinated the build, deployment and demo. I focused on how order teams could decide whether to trust a supplier file before importing it into an ERP system.

I asked for a demonstration that reviewers could run themselves. The [seven-case replay](https://mendline-orders.pairedravioli32.chatgpt.site/inspect.html#replay) lets them test how a one-cent discrepancy stops an import, how a trusted subtotal can change the selected price column and how Mendline recovers from a simulated failure. I deployed Mendline on ChatGPT Sites with OpenAI Codex.

## How I used AI

I used OpenAI Codex to explore design ideas and automate repetitive work, including generating synthetic orders and rerunning regression tests after changes. For the December 2026 build, I set development priorities and used Codex to generate the application code, model-training pipeline, tests, documentation, demo materials and submission draft.

Mendline runs locally. Its classifier scores columns, its planner compares possible mappings, and its verifier checks orders before export. It makes no calls to Codex or external inference services.

## Components and tools

- **Runtime** uses original JavaScript, HTML, CSS and SVG with built-in browser APIs including Web Workers, File, Blob and TextDecoder. Batch processing and training use Node.js built-ins. No external inference or pretrained model is bundled.
- **Data and model** use original synthetic order lines and generated column examples. Model features and weights are in the repository. Sample supplier names, exceptions and the choice of price column are illustrative. No vendor endorsement is implied.
- **Type** uses Inter by The Inter Project Authors, licensed under the SIL Open Font License 1.1. The bundled unmodified fonts include their [license](dist/fonts/OFL.txt). The video also uses Space Grotesk and DM Mono under the same license. The stills contain original product output.
- **Walkthrough** uses captured browser states, annotated crops and actual CLI output. Screens are edited for pacing. The retry is an explicit test fault. OpenAI Sound generated the English narration. Chrome, Node.js, @napi-rs/canvas and FFmpeg were used for capture, layout and encoding. No music or third-party footage is included.
- **Hosting and packaging** use ChatGPT Sites for the owner deployment. Python and native compression utilities are used for packaging and optional local serving. No starter project or external application code was imported.

No open-source license for the original application is granted by this document. The source is supplied for inspection and evaluation. Third-party terms continue to apply to their respective components.

## Versions 1.1 and 1.2

For v1.1, I used OpenAI Codex to generate the subtotal workflow, additional checks, dictionary benchmark, interface changes, test cases, documentation and demo extension. The original 76-second video illustrates v1.0. The next 24 seconds of the v1.1 video are a silent, captioned CLI replay using v1.1 CSV rows, recorded output excerpts and the corresponding manifest. Commands were run on the bundled synthetic sample. Durations are edited for readability. The linked GitHub v1.0 archive and YouTube walkthrough document the original version. The current source and full video are distributed directly by the deployment.

The initial four-run replay and the standalone CLI check run synthetic orders through the application code. I used Codex to generate both checks and their documentation.

For v1.2, I used OpenAI Codex to implement the conservative date policy, wider subtotal checks, aggregate shadow comparison and seven-case replay, and to generate the tests and release materials. The final 24 seconds of the v1.2 video (1:40 to 2:04) show captioned excerpts from actual CLI runs with birch_warehouse.csv and northwind_dates.csv. These cases use synthetic data only. No customer orders, savings or adoption are represented.

## Version 1.3

I coordinated the v1.3 release and used Codex to generate the code for [line-by-line order verification](docs/GUARD.md), the [worker pool for parallel processing](docs/BATCH.md), browser controls and additional checks. I also used it to generate the tests, benchmark scripts, updated documentation and demo materials.

A separate Codex agent defined the synthetic challenge cases before examining the model for that evaluation. It had context from the earlier evaluation. The challenge is not an independent customer study.

The first 28 seconds of the v1.3 demonstration are captioned excerpts and graphics using actual release-guard results on a synthetic order. The previous demonstration follows. The original voice track is retained. Timings above describing v1.0–1.2 are relative to the previous video. See README.md for the new timeline.

**External data for evaluation only.** Daqing Chen (2015), Online Retail, UCI Machine Learning Repository, https://doi.org/10.24432/C5BW33, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. The accompanying 26-line adaptation retains that license. Five historical invoices were selected and fields were removed and reordered. Dates and prices were normalized and sterling added as GBP. Source view, selection and limitations are documented in docs/RETAIL.md. It was never used in training. The other v1.3 demonstrations and test feeds are synthetic. No endorsement, customer deployment, user studies or savings are claimed.

## Version 1.4

For v1.4, I prioritized two fixes. I asked for checks that stop an import when a price per 100 items could be mistaken for a price per item, or when a carton count could be mistaken for an item count. Reviewers can [reproduce both cases](docs/UNITS.md) and compare them with a correctly labeled order.

I used Codex to generate those checks, [multi-file reconciliation](docs/RECONCILE.md), read-only pilot controls, historical replays, regression tests, documentation and the updated presentation.

The current video shows captioned results for the opening 28 seconds and the final 56 seconds, around a 76-second narrated walkthrough of the original Workspace. It includes an explicitly simulated failure. The nine Iowa examples at 2:13 use adapted historical values. The other orders shown in this video are synthetic. Prior version timelines above refer to earlier videos.

Adapted historical data for evaluation only, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). D. Chen (2012), [Online Retail II, UCI](https://doi.org/10.24432/C5CG6D) and Iowa Department of Revenue, [Iowa Liquor Sales](https://data.iowa.gov/catalog/dataset/1249), 2012–15 and 2017. Customer and location fields were excluded. Dates and prices were standardized, fields reordered, currency added and two US price headings adapted. The extracts and their transaction facts retain that license. See [source views, annual catalogs and limitations](docs/EXTERNAL.md).
