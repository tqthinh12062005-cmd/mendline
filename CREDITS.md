# Build and component disclosure

This prototype was generated during December 2026 using OpenAI Codex agents for the concept, software, model training pipeline, synthetic fixtures, tests, documentation, walkthrough and submission draft. This disclosure makes no claim that a particular entrant personally wrote, reviewed or tested the work. Entrants must describe their own contributions accurately.

- **Runtime** uses original JavaScript, HTML, CSS and SVG with built-in browser APIs including Web Workers, File, Blob and TextDecoder. Batch processing and training use Node.js built-ins. No external inference or pretrained model is bundled.
- **Data and model** use original synthetic order lines and generated column examples. Model features and weights are in the repository. Sample supplier names, exceptions and the choice of price column are illustrative. No vendor endorsement is implied.
- **Type** uses Inter by The Inter Project Authors, licensed under the SIL Open Font License 1.1. The bundled unmodified fonts include their [license](OFL.txt). The video also uses Space Grotesk and DM Mono under the same license. The stills contain original product output.
- **Walkthrough** uses captured browser states, annotated crops and actual CLI output. Screens are edited for pacing. The retry is an explicit test fault. OpenAI Sound generated the English narration. Chrome, Node.js, @napi-rs/canvas and FFmpeg were used for capture, layout and encoding. No music or third-party footage is included.
- **Hosting and packaging** use ChatGPT Sites for the owner deployment. Python and native compression utilities are used for packaging and optional local serving. No starter project or external application code was imported.

No open-source license for the original application is granted by this document. The source is supplied for inspection and evaluation. Third-party terms continue to apply to their respective components.
