# RetroPhone Offline Translator

Separate Android 10+ experiment, package org.retrophone.translate.offline.
No INTERNET permission. User text is held in the in-app WebView; requests
are intercepted for a single virtual origin. No web service or user key.
The two model-weight files are imported on demand via Android's document
picker, validated by SHA-256 and stored privately. APK files and libraries
belonging to RetroPhone Research are not touched.

This is a non-commercial test using Meta NLLB-200 distilled 600M (CC BY-NC 4.0)
converted to ONNX by Xenova. Local ONNX desktop checks exercised six directions.
The original meaning, grammar, numbers and idioms still need human review.
Device performance and Android WebView operation are not established by
desktop checks. The CPU/WASM test variant uses a single thread. The lexical
lookup is independent of model weights and uses the CC BY-SA 3.0 data described
in the RetroPhone Research Android lexicon. No lookups modify user text.
