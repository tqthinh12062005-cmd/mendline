# Build and component disclosure

The sole entrant shaped the product direction and coordinated the build, deployment and demo during December 2026. OpenAI Codex contributed to the initial proposal and generated software, the model training pipeline, synthetic fixtures, tests, documentation, walkthrough and submission draft.

- **Runtime** uses original JavaScript, HTML, CSS and SVG with built-in browser APIs including Web Workers, File, Blob and TextDecoder. Batch processing and training use Node.js built-ins. No external inference or pretrained model is bundled.
- **Data and model** use original synthetic order lines and generated column examples. Model features and weights are in the repository. Sample supplier names, exceptions and the choice of price column are illustrative. No vendor endorsement is implied.
- **Type** uses Inter by The Inter Project Authors, licensed under the SIL Open Font License 1.1. The bundled unmodified fonts include their [license](dist/fonts/OFL.txt). The video also uses Space Grotesk and DM Mono under the same license. The stills contain original product output.
- **Walkthrough** uses captured browser states, annotated crops and actual CLI output. Screens are edited for pacing. The retry is an explicit test fault. OpenAI Sound generated the English narration. Chrome, Node.js, @napi-rs/canvas and FFmpeg were used for capture, layout and encoding. No music or third-party footage is included.
- **Hosting and packaging** use ChatGPT Sites for the owner deployment. Python and native compression utilities are used for packaging and optional local serving. No starter project or external application code was imported.

No open-source license for the original application is granted by this document. The source is supplied for inspection and evaluation. Third-party terms continue to apply to their respective components.

## December 2026 update

The v1.1 subtotal workflow, additional checks, dictionary benchmark, interface changes, test cases, documentation and demo extension were also generated with OpenAI Codex. The original 76-second video illustrates v1.0. The next 24 seconds of the hosted video are a silent, captioned CLI replay using v1.1 CSV rows, recorded output excerpts and the corresponding manifest. Commands were run on the bundled synthetic sample. Durations are edited for readability. The linked GitHub v1.0 archive and YouTube walkthrough document the original version. The current source and full video are distributed directly by the deployment.

The initial four-run interactive replay, the standalone CLI check and their documentation were generated with OpenAI Codex during December 2026. They run the supplied synthetic data against the application code.

For v1.2, OpenAI Codex implemented the conservative date policy, wider subtotal checks, aggregate shadow comparison, seven-case replay, tests and release materials. The final 24 seconds (1:40 to 2:04) show captioned excerpts from actual CLI runs with birch_warehouse.csv and northwind_dates.csv. These cases use synthetic data only. No customer orders, savings or adoption are represented.

## Version 1.3

OpenAI Codex generated the release guard, browser controls, worker pool, tests, benchmark scripts, updated documentation and additional demo material during the December build. Another Codex agent fixed a separate synthetic exercise before examining the model for that evaluation. It had context from the earlier evaluation. The challenge is not an independent customer study.

The first 28 seconds of the full demonstration are captioned excerpts and graphics using actual release-guard results on a synthetic order. The previous demonstration follows. The original voice track is retained. Timings above describing v1.0–1.2 are relative to the previous video. See README.md for the new timeline.

**External data for evaluation only.** Daqing Chen (2015), Online Retail, UCI Machine Learning Repository, https://doi.org/10.24432/C5BW33, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. The accompanying 26-line adaptation retains that license. Five historical invoices were selected and fields were removed and reordered. Dates and prices were normalized and sterling added as GBP. Source view, selection and limitations are documented in docs/RETAIL.md. It was never used in training. All other demonstrations and test feeds are synthetic. No endorsement, customer deployment, user studies or savings are claimed.

## Version 1.4

OpenAI Codex also generated the unit checks, multi-file reconciliation, read-only pilot controls, historical replays, regression tests, documentation and refreshed presentation. The current video shows captioned results for the opening 28 seconds and the final 56 seconds, around a 76-second narrated walkthrough of the original Workspace. It includes an explicitly simulated failure. The nine Iowa examples at 2:13 use adapted historical values. The other orders shown in this video are synthetic. Prior version timelines above refer to earlier videos.

Adapted historical data for evaluation only, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). D. Chen (2012), [Online Retail II, UCI](https://doi.org/10.24432/C5CG6D) and Iowa Department of Revenue, [Iowa Liquor Sales](https://data.iowa.gov/catalog/dataset/1249), 2012–15 and 2017. Customer and location fields were excluded. Dates and prices were standardized, fields reordered, currency added and two US price headings adapted. The extracts and their transaction facts retain that license. See [source views, annual catalogs and limitations](docs/EXTERNAL.md).
