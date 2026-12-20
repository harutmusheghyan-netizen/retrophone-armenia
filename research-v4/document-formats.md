# Document Intelligence Engine — experimental V4

Implemented: TXT (legacy), searchable PDF (Poppler `pdftotext`), searchable DjVu (DjVuLibre `djvused`), EPUB (XHTML spine), FB2 (XML sections). All readers are offline except explicit approved archive downloads; no paid APIs are needed for extraction or indexing.

Run on an isolated, low-privilege Linux worker with Python 3, poppler-utils and djvulibre-bin installed. Native parsing processes have time and output limits but are NOT a complete sandbox; restrict worker network, memory, CPU and filesystem before handling untrusted books. No encrypted books, DRM bypass, nested archive expansion, HTML scripts, external XML entities or arbitrary download hosts. EPUB requires UTF-8/UTF-16 well-formed XHTML and rejects DTDs and encryption metadata; FB2 requires UTF-8/UTF-16 XML. Legacy TXT encodings are supported by archive-text.mjs. PDF and DjVu blank/textless pages may be recognized with optional local OCR. Nonblank partial-page OCR is not implemented. The DjVu page count and native text slots must agree before indexing.

Use `extractDocument(bytes, format, {approved: true})` only after rights review; use `ingestApprovedDocuments(items)` for public Internet Archive downloads with individual approval. Existing `ingestApprovedText` and `searchIndex` APIs remain available. The index now preserves page/section locators and Unicode text, ranks by term coverage/frequency and returns source excerpts as unverified_document_text. The SQL migration adds optional location fields; it is not executed automatically. `mcp-library.mjs` exposes a read-only tool descriptor/handler for a future authenticated MCP registration with injected index provider; no live server changes. Evidence verification and publication policy remain unchanged.

Local tests: `node --test research-v4/*.test.mjs`. PDF/EPUB/FB2 tests use generated fixtures, not third-party books. DJVU adapter mock is not proof of actual native extraction; run real fixtures with DjVuLibre prior to deployment. No production changes. Existing experimental workflow remains isolated.

Future: partial-page OCR, MOBI, AZW/AZW3 (unencrypted only), CHM, DOC/DOCX, RTF, HTML/HTM, MHT/MHTML, XLS/XLSX/CSV, XML/JSON, TIFF/JPG/PNG, ZIP/RAR/7Z, ODT, PPT/PPTX; database persistence and authenticated MCP integration. Verify at least 70% agreement across independent sources before accepting matching facts; preserve Etalon 4 and existing agents.

## PDF and DjVu OCR (offline, opt-in)

Requires Poppler (`pdftoppm`) for PDF, DjVuLibre (`djvused`, `ddjvu`) for DjVu, and Tesseract 5 plus installed language data. English is the default (`eng`); choose `eng+rus+hye` if English, Russian and Armenian models are installed locally. Only blank/textless PDF or DjVu pages are selected; OCR never overwrites nonempty native text. OCR is disabled by default. For approved books, use:

```js
const result = await extractDocument(bytes, 'djvu', {
  approved: true, ocr: { languages: 'eng', maxPages: 5, fromPage: 1 }
});
```

The worker renders a single page at a time (longest dimension at most 2500 pixels), bounds output and subprocess time and cleans up temporary files. Tesseract uses one worker thread per OCR process to avoid oversubscription. Each call attempts at most 10 OCR pages (default 5); use `fromPage` to work on subsequent pages. Each result is a partial extraction if `ocrReport.unresolved` is nonempty. Use `mergePagedExtractions([first, second, ...])` from ocr.mjs to assemble results for the exact same PDF or DjVu before indexing. The SHA-256 of the source bytes prevents mixing editions; native text takes precedence and overlapping pages are deduplicated. Persistent batch storage is not implemented yet. Unresolved pages and errors are reported; the mixed archive ingestion API returns OCR diagnostics. Search and MCP results retain OCR method, language, page and mean word confidence (0–100; heuristic, not factual reliability). SQL provenance columns are prepared but not applied.

Run `node --test research-v4/*.test.mjs`. The real OCR test creates a mixed PDF using Pillow/ReportLab and verifies extraction with local English OCR, the search index and the MCP adapter. It skips if these test dependencies or Tesseract/Poppler are missing. Focused regression tests cover mixed DjVu pages, physical page positions, the per-run limit and rasterizer failures. Production remains unchanged; no paid API is used.

## Local persistent library

Node 22.13+ includes SQLite; no database server or paid API is required. Use an isolated private Linux directory outside the Git repository. The database is created with mode 0600; the application must protect the parent directory and backups. Schema v1 stores documents, chunks, OCR metadata, a Unicode-normalized inverted term index and completed reading cache entries. A transaction commits an entire index; identical document IDs are deduplicated. Search uses indexed term lookups instead of loading every document, ranking with the same coverage/term-frequency formula as the in-memory index. It returns unverified excerpts, not verified facts.

Example (use only for books with reviewed access/indexing rights, and supply their genuine source URL):

```sh
mkdir -m 700 -p "$HOME/research-library"
node research-v4/library-cli.mjs ingest "$HOME/research-library/library.sqlite" ./manual.pdf https://example.org/manual.pdf pdf --approved --ocr eng
node research-v4/library-cli.mjs search "$HOME/research-library/library.sqlite" "Nokia battery"
node research-v4/library-cli.mjs stats "$HOME/research-library/library.sqlite"
```

`indexApprovedBytes` caches completed readings by exact byte hash, source and versioned extraction profile. Changed bytes or extraction settings trigger new reading; incomplete OCR is not marked complete. Partial documents can be searched, but merging OCR batches over independent runs and removing superseded partial versions are not automatic yet; the explicit mergePagedExtractions helper remains available. The archive ingestion function can accept a local store to persist indexed results, but its existing downloads still repeat; automatic remote freshness/revalidation is future work.

`createStoredLibrarySearchHandler` uses a read-only SQLite store behind the existing MCP tool schema. No live MCP deployment or authentication changes. `exportDocument(id)` provides document and chunk records in the columns of the existing isolated PostgreSQL/Supabase migration (without generated search_vector). It does not send data to Supabase; future PostgreSQL indexing/ranking may differ and must be tested in a separate environment before any production use.

## Semantic retrieval (experimental, offline)

Two explicitly separate retrieval modes are now available in addition to the unchanged exact-word search:

- **Concept mode**: `semanticSearch` / CLI `semantic` uses a curated, deliberately limited multilingual vocabulary of 20 technical concepts (English, Russian, Armenian, and selected German aliases), phrase matching, and bounded inverted-index candidate retrieval. It can find English "battery" for Armenian "մարտկոց" or Russian "аккумулятор" without an external model. Model and numeric identifiers are never expanded; candidates must contain them literally in title or excerpt. Original words and matching concepts/aliases are returned with every result. This is domain-specific concept expansion, not universal translation or transformer embeddings. The candidate search examines at most 100 results per lookup and up to eight concept expansions, so it is not exhaustive in very large libraries.
- **Latent mode**: `latentSearch` / CLI `latent` uses local Python NumPy and scikit-learn TF-IDF + truncated SVD (latent semantic analysis, LSA). It fits on the current small corpus and ranks by cosine similarity, which can retrieve statistically associated passages without identical words. Requires 3–500 passages, a known query term, and installed offline Python dependencies; it refuses oversized corpora rather than silently searching a subset. The worker is bounded by 30 seconds and one computation thread per supported BLAS/OpenMP library; it does not download a model. The fitted model is not yet persistent. Cross-language matching in latent mode is not guaranteed; use concept mode for curated translations. Transformer embeddings and large-corpus vector persistence remain future work.

```sh
node research-v4/library-cli.mjs semantic "$HOME/research-library/library.sqlite" "Nokia 3310 մարտկոց"
node research-v4/library-cli.mjs latent "$HOME/research-library/library.sqlite" "charging"
```

The existing exact search tool remains unchanged. Separate read-only MCP tool descriptors and handlers are prepared for both modes; they are not registered on the live server. Search scores are relevance/association measures, not factual probabilities. Grouping results by source host is provided for review, but host differences do not establish source independence (mirrors may share an origin). Existing evidence verification rules remain unchanged; no automatic specification assertions or publication is added. Tests use locally authored sample passages; large real-book corpus quality and multilingual statistical relevance still need evaluation.

## Cross-document specification evidence (experimental)

`evidence-report.mjs` retrieves a bounded set of source passages from the persistent library, recognizes explicit labelled quantities, and preserves the exact excerpt, URL, document ID, page/section, offset and OCR metadata. Supported fields for now: battery capacity (mAh), battery voltage (V), mass (g), display diagonal (inches) and internal storage (reported MB or GB). Labels include English, Russian, Armenian and selected German terms. Only simple complete labelled lines are accepted, not implicit facts, ranges, approximate values, negative statements, ambiguous thousands separators, or inferred unit conversions. MB and GB remain distinct in legacy manuals unless independently normalized. Identifiers must appear in the source title or text; an operator must independently confirm the exact model identity. This is a conservative parser of structured specifications, not unrestricted natural-language fact extraction.

Run:

```sh
node research-v4/library-cli.mjs evidence "$HOME/research-library/library.sqlite" "Nokia 3310"
node research-v4/library-cli.mjs evidence "$HOME/research-library/library.sqlite" "Nokia 3310" ./reviewed-sources.json
```

Without the optional private operator registry the report contains only unreviewed candidates and observed differences, even if many URLs agree. Registry format (illustrative fields, use actual indexed document ID/source and independently reviewed origin):

```json
[{"documentId":"<actual 64-character indexed document ID>","source":"https://example.org/manual.pdf","model":"Nokia 3310","identityConfirmed":true,"independenceConfirmed":true,"independenceGroup":"reviewed-original-source-id","confirmedOcrClaims":[]}]
```

Each review is bound to the specific indexed document ID and exact source URL; operator-confirmed OCR claim IDs are required individually before voting. Indexed-text fingerprints are derived from local records to merge exact mirrors, and equal source URLs/independence groups cannot count twice. Similar but nonidentical mirrors still require human source-origin review. A pair must have at least three comparable fields and at least 70% agreement. Conflicting values from reviewed sources veto the affected fact; differing unreviewed values are also reported and block that fact until resolved. Pending observed differences are visible without any review registry.

The report is never publication authorization (`publicationAllowed:false`). A relevance score or OCR score is not a factual confidence score. A separate MCP handler accepts only model name; the authenticated server operator must inject reviewed sources, never the caller. No live registration, no writes to the catalog or Supabase. Retrieval is bounded and nonexhaustive; no reported disagreement does not prove completeness. Tests are fictional labelled examples and do not establish specifications for any real model.

## Controlled acquisition queue (experimental, no autonomous schedule)

`archive-acquisition.mjs`, `archive-queue.mjs`, `acquisition-worker.mjs` and `acquisition-cli.mjs` connect Internet Archive discovery to the local SQLite library. The separate private queue DB persists across restarts. Open Library and Google Books remain available as metadata discovery only through the older search adapter; their download pipelines are not implemented.

Policy: a public listing is not authorization. The discovery step records a candidate with source link, title, filename, size, digest and recognized licence metadata. A narrow policy recognizes CC0, Public Domain Mark, CC BY and CC BY-SA URLs; this is not a legal determination or proof the uploader owns the work. A human operator must explicitly review the specific file's access/indexing rights and confirm its exact fingerprint before it becomes ready. Unknown, missing, restricted, NC/ND or otherwise unrecognized files cannot be approved by this queue. A change to file digest, size or recognized licence resets approval. Credentials, borrowing, DRM bypass, automatic rights approval, and redistribution are not supported.

On each worker run, only reviewed jobs are claimed, and metadata is rechecked before downloading. Downloads are limited to HTTPS Internet Archive hosts, max 25 MB (TXT 2 MB), verified against the listed size and digest (SHA-256 preferred, SHA-1/MD5 only for matching archive metadata, not cryptographic certification). No external redirects are followed. The file is indexed into the persistent local library; unchanged successfully indexed jobs do not redownload. Jobs with missing text/unresolved OCR stop as needs_ocr for further operator work. Transient failures retry after one and five minutes, up to three attempts; a 30-minute lease prevents stale worker completions. A crash before queue completion may repeat the download, but the local content-hash cache avoids repeated completed parsing. A rights or access change discovered later blocks future downloads; deletion and licence revocation review of already-indexed content are not automated.

Example (operator review and actual file keys are REQUIRED):

```sh
mkdir -m 700 -p "$HOME/research-library"
Q="$HOME/research-library/acquisition.sqlite"
L="$HOME/research-library/library.sqlite"
node research-v4/acquisition-cli.mjs discover "$Q" "Siemens service manual"
node research-v4/acquisition-cli.mjs list "$Q" pending_review
# Review original file and licence separately, then substitute actual key/fingerprint:
node research-v4/acquisition-cli.mjs approve "$Q" KEY FINGERPRINT "Verified specific access and indexing rights, original source evidence"
node research-v4/acquisition-cli.mjs run "$Q" "$L" 2
node research-v4/acquisition-cli.mjs stats "$Q"
```

Optional final OCR-language argument (e.g. eng) enables existing offline OCR limits on approved PDF and DjVu jobs. Each discovery call scans at most 10 items, at most 5 files per item (defaults 5 and 3); each worker call processes at most 5 jobs (default 2). Revalidation scans at most 50 sorted eligible candidates per item and fails safely if the reviewed file no longer appears within that bound. A separate read-only MCP queue counts handler is prepared; no approval/download commands are exposed to MCP callers. No recurring task, live network test, production database, real-book import, or deployment was initiated; tests use mocked archive responses and locally generated text.
