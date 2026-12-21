# Armenian conversational translation regression

The phone test confirmed the offline model could run but rendered a polite
question about the time as an awkward statement, reading the form of address
as “в знак уважения”. This is a meaning/phrasing bug, not a missing model.

The new reviewed phrase memory recognizes complete Eastern Armenian
utterances and common alternatives in Armenian punctuation and spelling.
A polite time question with a greeting is rendered naturally in the target
language instead of translating each formula separately. The address is
made gender-neutral; no guess is made about the person being addressed.
This is a natural register adaptation, not a word-for-word gloss.

The phrase memory does not match negative statements, quoted passages,
questions about duration, opening hours or future times. Unrecognized text
still goes to NLLB. One or more fully recognized lines work on device even
without model files. In a mixed document recognized passages use the local
phrase memory and other passages use the offline model. No online services
are used, and neither the book nor the input is edited.

Run `node test/phrases-check.mjs` for the screenshot regression and negative
controls. Run `node test/model-comparison.mjs` with the pinned NLLB assets and
Node dependencies for an end-to-end model comparison with network denied.

Reference for the question about the time: Dora Sakayan, Eastern Armenian
for the English-Speaking World, p. 147 of the PDF:
https://thearmenite.com/wp-content/uploads/2021/02/Eastern-Armenian-for-the-English-Speaking-World-Dora-Sakayan-Yerevan-State-University-Press.pdf#page=147
