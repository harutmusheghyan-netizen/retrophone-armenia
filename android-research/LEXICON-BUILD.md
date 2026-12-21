# Offline dictionary data for the Android preview

Use Armenian-English and Russian-English Wiktionary dictionary TSV files from
the [pinned publisher snapshot](https://github.com/Vuizur/Wiktionary-Dictionaries/tree/be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3).
Set WIKTIONARY_HY_TSV and WIKTIONARY_RU_TSV to those files before running
build.sh. The script verifies SHA-256 before generating the two compact gzip
indexes. See assets/WIKTIONARY-LEXICON-NOTICE.txt for the derivative's license,
attribution and exact original blobs. No app network requests are used in
dictionary or spelling mode.

The English reverse indexes contain short senses only. Armenian ↔ Russian
uses an English pivot and is labeled as candidate wording. One-edit spelling
suggestions include adjacent swaps and do not modify the text. Coverage is
not full morphology or grammar. BookLexiconCheck exercises the actual assets
and six word lookup directions, with example corrections in all languages.
