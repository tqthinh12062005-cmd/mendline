# Mendline credits · Original prototype

The files at the repository root document the first December 2026 prototype. See the [v1.4 credits](v1.4/CREDITS.md) for the current entry, including the unit checks and historical data sources.

## My role

I am Mendline’s sole entrant in the [Zyrelyx Global AI Hackathon](https://devpost.com/software/mendline-z6igv4). I shaped the product direction, set development priorities and coordinated the build, deployment and demo. I focused on a question facing order teams. When two columns both look like unit prices, what evidence is enough to approve an import?

## How I used AI

I used OpenAI Codex to explore design ideas, including a concept it proposed for the original prototype. I used Codex to generate the application code, model-training pipeline, synthetic orders, tests, documentation, walkthrough and submission draft.

## Components and tools

- **Runtime** uses original JavaScript, HTML, CSS and SVG with built-in browser APIs including Web Workers, File, Blob and TextDecoder. Batch processing and training use Node.js built-ins. No external inference or pretrained model is bundled.
- **Data and model** use original synthetic order lines and generated column examples. Model features and weights are in the repository. Sample supplier names, exceptions and the choice of price column are illustrative. No vendor endorsement is implied.
- **Type** uses Inter by The Inter Project Authors, licensed under the SIL Open Font License 1.1. The bundled unmodified fonts include their [license](OFL.txt). The video also uses Space Grotesk and DM Mono under the same license. The stills contain original product output.
- **Walkthrough** uses captured browser states, annotated crops and actual CLI output. Screens are edited for pacing. The retry is an explicit test fault. OpenAI Sound generated the English narration. Chrome, Node.js, @napi-rs/canvas and FFmpeg were used for capture, layout and encoding. No music or third-party footage is included.
- **Hosting and packaging** use ChatGPT Sites for the owner deployment. Python and native compression utilities are used for packaging and optional local serving. No starter project or external application code was imported.

No open-source license for the original application is granted by this document. The source is supplied for inspection and evaluation. Third-party terms continue to apply to their respective components.
