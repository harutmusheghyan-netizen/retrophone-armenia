# RetroPhone Research for Android · 0.1.15 Preview
Standalone native app. INTERNET permission for user-selected sources, no storage-wide permission, no live MCP integration.
Minimum SDK 29, target SDK 35. The APK includes ARM64 and ARMv7, plus offline English, Russian and Armenian Tesseract models. New PDF scan OCR is local; original DjVu is not decoded by the app. A desktop JSON export preserves the original page and OCR flag. Local OCR does not resume after process death; the computer engine remains the option for that workflow.

Build locally with JRE 21, Android SDK platform 35 and build-tools 35.0.0, Python 3 and ZIP tools. Place these pinned upstream artifacts in the dependency directory:

- `ecj.jar`: Maven Central `org.eclipse.jdt:ecj:3.38.0`
- `pdfbox.aar`: Maven Central `com.tom-roush:pdfbox-android:2.0.27.0`
- `bcprov.jar`, `bcpkix.jar`, `bcutil.jar`: Maven Central `org.bouncycastle:<component>-jdk15to18:1.87`
- `tesseract.aar`: JitPack `cz.adaptech.tesseract4android:tesseract4android:4.9.0`, standard single-thread release
- `eng.traineddata`, `rus.traineddata`, `hye.traineddata`: official Tesseract `tessdata_fast`

Set the environment variables in `build.sh`. Use your own signing key, alias `retrophone-preview`, and keep it and its password outside the source tree. Verify downloaded dependencies using `sha256sum -c DEPENDENCIES.sha256` from the dependency directory with the actual project path to that list. Make sure permissions and manifest match the scope before handing out an APK. `tests/` exercises document extraction and actual desktop OCR exports on the JVM. Its Android compatibility stubs are not packaged; Android installation and device OCR require a separate test on a real device.

0.1.1 keeps the same package and database schema. Long imports report their page progress and can be cancelled without saving a partial index. Search selects one best passage per book and page/section. Set `NATIVE_ABIS=x86_64` with a separate output basename to build an emulator-only test APK. The signed ARM release remains separate.

0.1.2 makes searching independent of background import, adds a one-touch offline sample and book title results, and keeps the search control beside the query above the keyboard. The optional AndroidManifest.preview2.xml gives a side-by-side package for a preview signed with an unrelated key. Its database is intentionally separate. To update the original application, the primary manifest must be signed with the original certificate.

0.1.3 adds opt-in HTTPS lookups in Wikimedia, Open Library and Crossref, plus a separate in-work phrase lookup for public Wikisource editions. Books, scans and local indexes are never sent by these requests. jsoup 1.24.1 (MIT) is used for inert parsing of Wikisource article HTML only; package it as jsoup.jar in the pinned dependency directory. `tests/GlobalSearchCheck.java` and `tests/WikisourceBooksCheck.java` can run on a host JVM with the same Java request/parse code; live mode requires HTTPS access.

### 0.1.4: Project Gutenberg

Download the [official CSV snapshot](https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv) separately and set GUTENBERG_CATALOG to its absolute path before building. The build makes a reproducible compressed title/author/language index from that snapshot; it does not crawl the website. The 0.1.4 test APK snapshot contains 78,572 textual records. These are catalog records and do not guarantee text availability.

Internet search now opens a source chooser without sending a query. In Project Gutenberg, title and author are searched on the device. The app requests only the selected ebook ID's machine-readable rights record and, when explicitly marked public domain in the USA, its open UTF-8 TXT from one of the [listed mirrors](https://www.gutenberg.org/dirs/MIRRORS.ALL). Books over 5 MB, unknown rights, unpublished TXT, and unsupported encodings are not treated as fully searched. The app excludes the Gutenberg boilerplate and rejects incomplete files. No local file, title query, or phrase is sent by this mode. One text is kept in memory only. Search shows up to 10 matching paragraphs and a link to the exact ebook ID. This TXT version cannot be cited by print page. Availability and rights may differ by country; see [Project Gutenberg terms](https://www.gutenberg.org/policy/terms_of_use.html).

Tested on the host with live requests for Alice (ebook 11) and Pride and Prejudice (ebook 1342), title/author ranking, exact phrase across a wrapped line, wrong-ID and restricted rights, missing rights, incomplete text, boilerplate removal, and mirror fallback. Physical Android verification is separate. Use AndroidManifest.preview2.xml and the same Preview certificate to upgrade 0.1.2 or 0.1.3 without erasing its library.

### 0.1.5: title + phrase across two libraries

Use **В интернете → Книга + фраза · искать сразу в двух библиотеках**. Project Gutenberg and Wikisource run independently and check up to two title candidates per provider. The results distinguish excerpts, a tested edition without a match, an unchecked text, a missing catalog result, and a source failure. Wikisource receives the typed title and phrase and links to a specific revision when it produces a quote. Gutenberg gets only ebook IDs, not either query string. This does not check every edition or every section of every work. Existing individual searches remain available.

Gutenberg cards can save an eligible full text to the device using the current private SQLite library; the same ebook ID does not add a second copy. Saving uses the same public-domain/complete UTF-8 safeguards as reading, obeys the two-million-character local text cap, and retains the ebook source. The plain text has no print page numbers. The app does not offer general offline download of Wikisource or third-party catalogs.

The optional offline **По близким техническим терминам** section uses a small multilingual vocabulary (data connections, call forwarding, reset, and battery), not a general semantic or generative model. For explicit model queries like Nokia 6600, it scopes this section to the matching book title; original keyword results remain independent.

### 0.1.6: Gallica (Bibliothèque nationale de France)

**В интернете → Книги и сканы · Gallica (BnF)** takes title, optional author
and optional phrase. Only these explicit fields are sent to the
[official SRU service](https://api.bnf.fr/fr/api-gallica-de-recherche). A
phrase uses the provider's OCR index; the app labels these as indexed
matches, not verbatim citations, verified pages, or full-text downloads.
With no phrase the result is a catalog record only. Every edition link
uses a validated Gallica ARK; a title-only fallback is explicitly chosen.
No Gallica requests are made by the existing two-source button.
The client initiates at most one request per seven seconds, does not
auto-retry, and backs off on 429 including a numeric Retry-After. The
provider also has its own per-IP limits. No API key or change to database
schema, production, or app package/signing is required.

### 0.1.7: Armenian books and manuscript catalogs

Set ARMENIAN_MANUSCRIPTS_CSV to the UTF-8 semicolon-delimited snapshot
published by [Open Data Armenia](https://data.opendata.am/dataset/index-of-digitized-armenian-manuscripts/resource/43d49bf2-497b-4835-9472-905fabacb324).
The build bundles 1,362 unique catalog records as compact TSV and includes
the attribution notice. The original dataset (Vidal-Gorène, Sargsyan,
Van Elverdinghe) is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/);
the metadata license is separate from rights in each linked manuscript.
No manuscript pages are bundled. This screen makes no search requests:
titles and shelfmarks are queried on device, and links open in the normal
browser only on tap. Հայ գիրք, the Pan-Armenian Digital Library and DIGILIB
are external user-controlled links, not scraped or integrated databases.
The feature is a catalog, not full-text search within the manuscripts.

### 0.1.8: add a downloaded or shared PDF and search it

The app advertises Android VIEW and SEND for a single PDF, accepts only a
content URI, and opens the import choice before reading its provider
stream. It does not accept remote links, multiple files, raw device
paths, or files passed as plain text. PDF detection checks the content
header separately from the MIME type. The app relies on Android's
temporary URI permission; if the sender didn't grant it, use the
already-supported Android document picker. No new permissions,
downloads, external OCR services or storage migrations are used.

The Gallica and Armenian library screens also link to the ordinary
document picker. A PDF with searchable text can be indexed as-is.
For a scanned PDF, choose Armenian, Russian, or English OCR. Import
is capped at 25 MB, and OCR attempts at most 200 image-only pages;
the app reports text coverage instead of claiming every page worked.
After indexing, **Искать в этой книге** scopes search to the selected
book. The two-page demo contains no embedded text. The Android build,
intake validation and host-side OCR + scoped SQLite search were tested;
the Android share sheet and JNI OCR path still need a device test.

### 0.1.9: Internet Archive downloads

**В интернете → Internet Archive · открытые книги** searches only on
user request via the public catalog. Catalog results initially show a
button to check a single edition. A download requires each license URL
to identify a recognized Creative Commons Public Domain/CC0/CC BY/CC
BY-SA license, no reported access restrictions, and an eligible PDF or
EPUB no larger than 25 MB. A missing or conflicting license, private
file or restricted collection leaves the browser card available but
never offers a download. Archive rights declarations are not a universal
assessment of copyright in every country.

The user explicitly starts a single download; the app rechecks the
metadata, follows only HTTPS redirects to verified Internet Archive
hosts and the same item/file, checks length and format, then imports
into private app storage with the item URL. It does not use sign-in,
loans, DRM, download pages, cached credentials, or a back door for files
that are not publicly offered. The user can then search within that
specific edition offline. File size, page count and OCR limits remain
unchanged.

### 0.1.10: resumable OCR for Android PDF import

For PDFs imported with an explicit OCR language (including from Internet
Archive), the app copies the input to private storage and saves each
completed page atomically, including blank pages and the OCR language
marker. Use **Приостановить OCR** to stop after the current page, or close
the app and tap **Продолжить OCR** after reopening. A process interruption
while copying the PDF can require choosing it again; once an OCR draft is
created, no second download or URI grant is needed. Only one draft can be
active. The app queries no remote OCR service.

Each batch reads at most 200 new scanned pages. The existing caps of 25 MB
per PDF, 2,000 PDF pages and two million extracted characters remain. No
partially processed book enters the library unless it was already
imported by the previous version. The final index is published as one
transaction. If the app stops immediately after database commit, retrying
uses the same file digest and does not create a second book. The menu can
discard only the unfinished draft, never the selected original or a
library book.

Host check: process exit just before page 4 of a 24-page raster PDF,
restart from page 4, verify all pages and no duplicate OCR invocations.
The host replay runs production PDF text and checkpoint code using OCR
text generated separately with Tesseract and the bundled Armenian model;
the Android renderer/JNI and on-device restart are separate tests.

### 0.1.11: reviewed Library of Congress starter catalog

**В интернете → Библиотека Конгресса · армянская подборка** offers a
local selection of six reviewed records, not a live search of the
entire institution. The full Armenian Rarities collection opens in
a browser. Three records have exact downloadable PDFs:
- The Book of Fridays, LoC item 2021666884. World Digital Library
  facsimile, public-domain scan hosted as a Wikimedia Commons copy.
- Armenian Liturgical Calendar, LoC item 2021666885. World Digital
  Library facsimile, public-domain scan hosted as a Commons copy.
- Armenia, Azerbaijan, and Georgia: country studies, LoC item 94045459.
  Official Federal Research Division PDF from tile.loc.gov. See the
  catalog's Rights & Access notes regarding some photographs.

Every downloadable copy uses a fixed source URL, byte count and SHA-256
and is fetched only on explicit confirmation. No off-site redirects
or reader restrictions are bypassed. The three reviewed PDFs alone
may use up to 35 MB; the existing ordinary file caps are unchanged.
Search-card provenance is the Library of Congress item; where the
file is a Commons mirror, the UI labels it and links to its rights
page. Early Armenian print uses the existing resumable OCR, and output
quality is not guaranteed on these originals.

### 0.1.12: one search across six catalogs

**В интернете → Найти книгу в шести источниках** runs one title/shelfmark
query against Wikisource, Gallica and Internet Archive, plus local
Gutenberg, Library of Congress starter and Armenian manuscript indexes.
The user sees which remote services receive the query before pressing
Search. All source sections load and report errors independently; a
failure is not a zero-hit result. The screen shows up to three unique
records per source. Two different edition IDs are not merged merely
because their titles match. Catalog cards explicitly say whether an
action opens a source, checks available files, or opens phrase search.
No file is fetched as part of catalog search, and existing downloadable
edition and access checks are unchanged. Separate phrase-search and
individual-source screens remain available.

### 0.1.13: pilot question-to-citation mode (stage 1)

Use **В интернете → Вопрос → цитата из инструкции**. The mode works
offline against five short reviewed excerpts from public manufacturer
guide pages: GPRS and call forwarding on Nokia 6600; GPRS modem
settings, call forwarding and settings reset on Nokia 6230. Russian,
English and selected Armenian query terms route to explicit model and
topic. An edition-specific guide page accompanies the answer. Model
suffixes such as 6230i are not stripped; multiple models/topics, or
unsupported topics, do not silently produce a different answer. For an
unsupported model with a known technical topic, already imported books
can supply related passages restricted to that exact model.

Only the short reviewed extracts and explanations ship in the APK.
Full manuals are not bundled, fetched, or decrypted by this mode.
The guide page opens on an explicit tap. This is not a general web
research assistant; no claims are made about current network availability.

### 0.1.14: bookmarks and library transfer (stage 2)

A search result from a locally indexed book can be bookmarked. A bookmark
retains the displayed excerpt, its title, page or section, optional
HTTPS source URL, and save time. The library menu exposes a bookmark
list, removal of individual bookmarks, and **Перенос библиотеки**.

Transfer uses Android's system document picker and a versioned,
gzip-compressed, bounded record stream. The user chooses where to
write the file or which one to open. The backup is not encrypted and
contains searchable text, not just a list of titles. It includes the
index, source links and bookmarks, but not original PDF/EPUB files,
library account data, or incomplete OCR drafts. The app does not upload
the archive itself.

Restore validates format, record types, limits, IDs, URLs, footer count
and gzip integrity. The operation runs in one SQLite transaction and
leaves existing books alone if their ID is already present. Repeating
restore does not duplicate editions, passages, or bookmarks. Invalid or
cancelled restore rolls back. The SQLite 1→2 migration adds a bookmarks
table and an index without replacing the existing book or passage data.
Host tests run the production backup/restore code against SQLite via
test-only Android API adapters; actual Android SAF and a two-device
restore still need testing.

### 0.1.15: visible transfer controls

The transfer dialog uses a custom view with explicit export and restore buttons. Android's platform AlertDialog can hide a list when a message is configured, so the explanation and buttons now share one custom view. The archive format and database schema are unchanged.
