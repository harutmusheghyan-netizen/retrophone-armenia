# Long input in the offline translator

The input is not clipped at paste time. The UI counts characters and rejects
over 16,000 (UTF-16 units) before loading the model. The input remains in
place so it can be split manually. Blank lines, newlines and indentation are
preserved. Long sentences are split at available word boundaries. An
exceptionally long unbroken token fails explicitly, rather than being altered.

During translation the original and language choices are locked, processed
parts are counted, and Stop waits for the current inference to return. It
then reveals only completed parts and marks the output as incomplete. Empty
model output and a near-limit generation are errors rather than silent
truncation. This does not guarantee that a machine translation preserves the
meaning of every sentence.

- Run `node test/document-check.mjs` for deterministic segmentation tests.
- Run `node test/long-model-check.mjs` after installing node dependencies and
  supplying both verified weights in `web/models/nllb/onnx` for the CPU test.
- Serve with `python3 test/serve.py`; run `test/long-browser-check.cjs` with a
  Chromium executable in CHROME and Playwright available to Node for WASM
  testing with outbound access blocked.

This change updates the experimental source only; it is not an update to
the delivered 0.1.0 APK.
