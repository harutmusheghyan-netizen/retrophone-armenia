# Document Intelligence Engine — experimental V4

Implemented: TXT (legacy), searchable PDF (Poppler `pdftotext`), searchable DJVU (DjVuLibre `djvutxt`), EPUB (XHTML spine), FB2 (XML sections). All readers are offline except explicit approved archive downloads; no paid APIs are needed for extraction or indexing.

Run on an isolated, low-privilege Linux worker with Python 3, poppler-utils and djvulibre-bin installed. Native parsing processes have time and output limits but are NOT a complete sandbox; restrict worker network, memory, CPU and filesystem before handling untrusted books. No encrypted books, DRM bypass, nested archive expansion, HTML scripts, external XML entities or arbitrary download hosts. EPUB requires UTF-8/UTF-16 well-formed XHTML and rejects DTDs and encryption metadata; FB2 requires UTF-8/UTF-16 XML. Legacy TXT encodings are supported by archive-text.mjs. PDF blank/textless pages may be recognized using the optional local OCR module below; DJVU OCR, nonblank partial-page OCR and other formats remain future work. DJVU page locators depend on native parser separators; absent separators use document locator rather than inventing pages.

Use `extractDocument(bytes, format, {approved: true})` only after rights review; use `ingestApprovedDocuments(items)` for public Internet Archive downloads with individual approval. Existing `ingestApprovedText` and `searchIndex` APIs remain available. The index now preserves page/section locators and Unicode text, ranks by term coverage/frequency and returns source excerpts as unverified_document_text. The SQL migration adds optional location fields; it is not executed automatically. `mcp-library.mjs` exposes a read-only tool descriptor/handler for a future authenticated MCP registration with injected index provider; no live server changes. Evidence verification and publication policy remain unchanged.

Local tests: `node --test research-v4/*.test.mjs`. PDF/EPUB/FB2 tests use generated fixtures, not third-party books. DJVU adapter mock is not proof of actual native extraction; run real fixtures with DjVuLibre prior to deployment. No production changes. Existing experimental workflow remains isolated.

Future: DJVU OCR, partial-page OCR, MOBI, AZW/AZW3 (unencrypted only), CHM, DOC/DOCX, RTF, HTML/HTM, MHT/MHTML, XLS/XLSX/CSV, XML/JSON, TIFF/JPG/PNG, ZIP/RAR/7Z, ODT, PPT/PPTX; database persistence and authenticated MCP integration. Verify at least 70% agreement across independent sources before accepting matching facts; preserve Etalon 4 and existing agents.

## PDF OCR (offline, opt-in)

Requires Poppler (`pdftoppm`) and Tesseract 5 plus installed language data. English is the default (`eng`); choose `eng+rus+hye` if English, Russian and Armenian models are installed locally. Only blank/textless PDF pages are selected; OCR never overwrites nonempty native text. OCR is disabled by default. For approved books, use:

```js
const result = await extractDocument(bytes, 'pdf', {
  approved: true, ocr: { languages: 'eng', maxPages: 5, fromPage: 1 }
});
```

The worker renders a single page at a time (longest dimension at most 2500 pixels), bounds output and subprocess time and cleans up temporary files. Each call attempts at most 10 OCR pages (default 5); use `fromPage` to work on subsequent pages. Each result is a partial extraction if `ocrReport.unresolved` is nonempty. Use `mergePdfExtractions([first, second, ...])` from ocr.mjs to assemble results for the same PDF before indexing. The SHA-256 of the source bytes prevents mixing editions; native text takes precedence and overlapping pages are deduplicated. Persistent batch storage is not implemented yet. Unresolved pages and errors are reported; the mixed archive ingestion API returns OCR diagnostics. Search and MCP results retain OCR method, language, page and mean word confidence (0–100; heuristic, not factual reliability). SQL provenance columns are prepared but not applied.

Run `node --test research-v4/*.test.mjs`. The real OCR test creates a mixed PDF using Pillow/ReportLab and verifies extraction with local English OCR, the search index and the MCP adapter. It skips if these test dependencies or Tesseract/Poppler are missing. Russian and Armenian language packs and native DjVuLibre extraction were not available in the development environment; do not claim they were tested. Production remains unchanged; no paid API is used.

## Local persistent library

Node 22.13+ includes SQLite; no database server or paid API is required. Use an isolated private Linux directory outside the Git repository. The database is created with mode 0600; the application must protect the parent directory and backups. Schema v1 stores documents, chunks, OCR metadata, a Unicode-normalized inverted term index and completed reading cache entries. A transaction commits an entire index; identical document IDs are deduplicated. Search uses indexed term lookups instead of loading every document, ranking with the same coverage/term-frequency formula as the in-memory index. It returns unverified excerpts, not verified facts.

Example (use only for books with reviewed access/indexing rights, and supply their genuine source URL):

```sh
mkdir -m 700 -p "$HOME/research-library"
node research-v4/library-cli.mjs ingest "$HOME/research-library/library.sqlite" ./manual.pdf https://example.org/manual.pdf pdf --approved --ocr eng
node research-v4/library-cli.mjs search "$HOME/research-library/library.sqlite" "Nokia battery"
node research-v4/library-cli.mjs stats "$HOME/research-library/library.sqlite"
```

`indexApprovedBytes` caches completed readings by exact byte hash, source and versioned extraction profile. Changed bytes or extraction settings trigger new reading; incomplete OCR is not marked complete. Partial documents can be searched, but merging OCR batches over independent runs and removing superseded partial versions are not automatic yet; the explicit mergePdfExtractions helper remains available. The archive ingestion function can accept a local store to persist indexed results, but its existing downloads still repeat; automatic remote freshness/revalidation is future work.

`createStoredLibrarySearchHandler` uses a read-only SQLite store behind the existing MCP tool schema. No live MCP deployment or authentication changes. `exportDocument(id)` provides document and chunk records in the columns of the existing isolated PostgreSQL/Supabase migration (without generated search_vector). It does not send data to Supabase; future PostgreSQL indexing/ranking may differ and must be tested in a separate environment before any production use.
