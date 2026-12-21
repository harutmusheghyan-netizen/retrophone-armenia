#!/usr/bin/env bash
set -euo pipefail; cd "$(dirname "$0")"
# Build-time dependency and tokenizer acquisition only. No model download at app runtime.
npm ci --no-audit --no-fund
mkdir -p web/runtime/licenses web/models/nllb web/lexicon
D=node_modules/@huggingface/transformers
cp "$D/dist/transformers.min.js" web/runtime/transformers.mjs
cp "$D/dist"/ort-wasm-simd-threaded.jsep.{mjs,wasm} web/runtime/
cp "$D/LICENSE" web/runtime/licenses/Transformers.js-LICENSE.txt
for l in LICENSE ThirdPartyNotices.txt; do
 curl -fsSL "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.21.0/$l" -o "web/runtime/licenses/ONNX-$l"
done
REV=261c31d1a5732c67cdd16d80e8d6088507c7ccea
for f in config.json generation_config.json tokenizer.json tokenizer_config.json special_tokens_map.json; do
 curl -fsSL "https://huggingface.co/Xenova/nllb-200-distilled-600M/resolve/$REV/$f" -o "web/models/nllb/$f"
done
: "${WIKTIONARY_HY_TSV:?See android-research/LEXICON-BUILD.md}" "${WIKTIONARY_RU_TSV:?See android-research/LEXICON-BUILD.md}"
printf '%s  %s\n' e80e32cbf0de2af6ba2b122fe42d64fc3f7cb122cef8817ebf5dffa9d191bd78 "$WIKTIONARY_HY_TSV" \
  222c72389ffd253a3d84df46e9f1fa84f7b0a00e8ac0d1eba4ed49b5d1debe0a "$WIKTIONARY_RU_TSV" | sha256sum -c
python3 ../android-research/scripts/lexicon.py "$WIKTIONARY_HY_TSV" web/lexicon/lexicon-hy.tsv.gz hy
python3 ../android-research/scripts/lexicon.py "$WIKTIONARY_RU_TSV" web/lexicon/lexicon-ru.tsv.gz ru
cp ../android-research/assets/WIKTIONARY-LEXICON-NOTICE.txt web/lexicon/NOTICE.txt
