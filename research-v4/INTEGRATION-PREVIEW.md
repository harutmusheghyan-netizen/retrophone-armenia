# Research Engine 4.0 — integration preview

[Русский](INTEGRATION-PREVIEW.ru.md) · [Հայերեն](INTEGRATION-PREVIEW.hy.md) · [English](INTEGRATION-PREVIEW.md)

[Research Library task list](TASKS.md)

[Private local batch import and real PDF verification](BATCH-IMPORT.md)

[Verified Preview sync and MCP host adapter](PREVIEW-SYNC.md)

[Beta 1 local launcher and diagnostics](BETA-1.md)

## Status and safety gates

Development branch only. Active Supabase project `aikxbgixitaaatkmcols` is explicitly rejected by the PostgreSQL adapter. On December 20, 2026 the connected account listed only this active project; two other projects were inactive. No cloud project, branch, paid API, migration, deployment or schedule was created. Use a separately verified, explicitly authorized Preview project within the user's existing cost constraints. Do not reactivate unrelated projects or modify the catalog.

The available local environment has no PostgreSQL server/CLI or pg driver. Adapter query, parameterization, transaction and guard tests use a simulated pool, not a real Supabase database. SQL must still be applied and tested in an isolated approved Preview before any deployment. No migration or credential is applied automatically.

## International metadata

The original library discovery (Internet Archive, Open Library, Google Books) remains unchanged. New `discoverInternational(query)` sources:
- US Library of Congress: https://www.loc.gov/apis/json-and-yaml/requests/parameters/
- Crossref: https://www.crossref.org/documentation/retrieve-metadata/rest-api/
- French Gallica SRU: https://api.bnf.fr/index.php/fr/demarrer-avec-les-api-gallica
- Europeana Search: https://europeana.atlassian.net/wiki/spaces/EF/pages/2385739812 (requires an explicitly provided key; disabled by default).
- German National Library (DNB), MARC21 SRU: https://blog.dnb.de/neu-im-dnblab-tool-zur-sru-schnittstellenabfrage-und-mehr/
- National Diet Library of Japan, OpenSearch: https://ndlsearch.ndl.go.jp/en/help/api/specifications
- Open Library Search: https://openlibrary.org/dev/docs/api/search

- Science Museum Group collections API: https://github.com/TheScienceMuseum/collectionsonline-api
- National Library of Korea catalogue API (optional `nlkKey`, must be registered and approved): https://nl.go.kr/NL/contents/N31101030700.do

The panel also shows eight curated manual-only official entry points from `source-directory.mjs`: National Library of China, Korean national bibliography, Nokia Design Archive at Aalto University, Siemens history, Samsung/Sony/Huawei manuals and Mobile Phone Museum. They are links for supervised exploration, not search results, indexed books or permission to download. No automatic requests, scraping, registration or licence inference are made for these links. The Korean API adapter is callable only when explicitly selected with an approved key; it is not enabled in the panel. Original-file links from Korea are discarded. No new costs or credentials created.

Nine configurable metadata adapters, seven enabled by default. No downloading or rights approval from search metadata. Each explicitly initiated search sends one bounded request per selected provider in parallel; redirects are rejected, XML DTD/entity declarations are blocked and no paid keys are used by default. Open Library requests are limited to at most one per second per process; no bulk harvesting or scheduled polling. Only public-access hints with validated Internet Archive identifiers expose an operator button to inspect the exact item. The server rereads Archive metadata, queues eligible/listed files for review, and does not download or authorize them. Existing file-level approval, licensing, digest and pre-download metadata validation remain mandatory. Restricted items add no jobs. DNB, NDL and Open Library response parsing and the queue bridge were tested with fixtures, not live APIs. Science Museum Group and the optional Korean metadata adapter were added and tested using fixtures. Live integration remains unverified. Korea's catalogue API requires an individually approved key, not supplied or activated by this project. The China National Library and manufacturer archives are manual references, not automatic search connectors.

## Supabase (separate Preview only)

Document schema and additional term index are in `library-index.sql`. It is a draft SQL file under the preexisting research-v4 path, not an applied Supabase migration. A DBA must validate in a disposable local or separately authorized Preview environment first, with the Supabase CLI migration workflow and advisor checks. Keep research_library private, never add it to exposed schemas. Dedicated NOLOGIN group roles are reader and writer; use separate restricted LOGIN users granted only the corresponding group membership. Do not grant these roles to public, anon, authenticated, service_role, or browser users. The guard table is initialized only by the DBA in the separately verified Preview, using its real project reference:

```sql
insert into research_library.preview_guard(singleton,environment,project_ref)
values (true,'preview','<separate-preview-project-ref>');
```

Use a TLS-verified direct PostgreSQL or session-pooler connection from a persistent trusted server, or a suitable transaction pooler on serverless. Reference: https://supabase.com/docs/guides/database/connecting-to-postgres. Use a server-side pg-compatible pool installed/pinned in the host project, not a browser key, and never commit a DSN/password. The adapter does not create connections itself. Initialize with `openPreviewPostgresLibrary(pool,{projectRef,write:false})` for query-only MCP, or `write:true` for an isolated import worker. The import worker must explicitly call `importDocument(localStore.exportDocument(id),{approved:true})` for each document after verifying rights and destination. Same document IDs are idempotent, imports preserve page and OCR data, and a transaction rolls back on error. The existing local SQLite index remains the primary working store; continuous synchronization, cache and queue replication are not implemented.

## Existing RetroPhone MCP

Read-only Vercel inspection located the latest Production deployment `dpl_5qb3ShiUhd6RoEH4c1dEwYrMfLDR` of retrophone-mcp. The deployment lists `src/lib/server.js`, `src/lib/auth.js`, `src/api/mcp.js`, `src/api/agent-mcp.js`. Package metadata specifies version 0.5.0, SDK 1.26.0 and zod 3.25.76. The retrieved server source is truncated; do not reconstruct or overwrite it. The latest non-production deployment is a separate static page, not the full MCP source.

`registerResearchLibraryTools(server,{z,store,queue,getReviewedSources,authorize})` targets the current SDK v1 registerTool shape (https://ts.sdk.modelcontextprotocol.io/server). In a complete, version-controlled copy of the existing server, invoke this inside its authenticated server factory with a host-supplied authorization callback using the existing verified agent scopes. Default behavior is fail-closed; check authorization on every call, never trust caller role claims. Registers exact search, concept search, evidence report, and optional local acquisition counts. It does not register rights approval, indexing or arbitrary network actions. The current server code, routes, agent tokens and Production deployment remain untouched. SDK adapter tested with a registration double, not the live SDK transport.

## Local operator UI

Run on a trusted local Linux machine with Node 22.13+, Python 3 and optional local native document parsers. Keep both SQLite files outside Git, in a private directory. Generate a unique random token (do not reuse a production password) and set it in the local shell:

```sh
mkdir -m 700 -p "$HOME/research-library"
export RESEARCH_PANEL_TOKEN="$(openssl rand -hex 24)"
node research-v4/panel-server.mjs "$HOME/research-library/library.sqlite" "$HOME/research-library/acquisition.sqlite"
```

Open http://127.0.0.1:8765 on that same device, using username operator and the local token. The UI intentionally binds to loopback, requires Basic authentication for all assets/API calls, rejects unexpected Host/Origin and cross-origin writes, and uses a restrictive CSP. It is not suitable for public HTTP hosting. It exposes actual store counts, search, source discovery, queue review/approval, a bounded worker run and unreviewed evidence reports. The source approval note must describe actual document-specific rights review. No live DB, network operations or browser credentials are wired in automatically. The interface is distinct from Etalon 4; integrating the panel with main admin authentication and making it remotely accessible requires a separately approved secure deployment.

The panel supports RU, HY and EN through a language selector. The preference is retained in browser-local storage; switching language updates labels, queue states, error feedback and existing rendered results without repeating requests. Search inputs and approval-note drafts are retained. Original source titles, quotations, licence strings, and technical details are preserved verbatim to protect evidence provenance. Translation coverage, preference handling and locale switching are tested with a DOM double; actual cross-device rendering remains unverified.

## Verification

`node --test research-v4/*.test.mjs` covers old modules, provider parsing, SQL adapter mocks, SDK-registration mock, authenticated localhost HTTP routes and origin restrictions. Real Postgres, live source connectivity, SDK transport and cross-device visual checks remain pending.
