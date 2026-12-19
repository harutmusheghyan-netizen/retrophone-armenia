-- Preview migration only. Do not apply to production without approval.
create schema if not exists research_library;
revoke all on schema research_library from public, anon, authenticated;
create table if not exists research_library.documents (
 id text primary key check (id ~ '^[a-f0-9]{64}$'),
 source text not null check (source like 'https://%'),
 title text not null default '',
 format text not null,
 indexed_at timestamptz not null default now()
);
create table if not exists research_library.chunks (
 document_id text not null references research_library.documents(id) on delete cascade,
 start_offset integer not null check(start_offset >= 0),
 body text not null check(char_length(body)<=1200),
 search_vector tsvector generated always as (to_tsvector('simple'::regconfig,body)) stored,
 primary key(document_id,start_offset)
);
create index if not exists library_chunks_search on research_library.chunks using gin(search_vector);
alter table research_library.documents enable row level security;
alter table research_library.chunks enable row level security;
revoke all on all tables in schema research_library from public, anon, authenticated;

-- Optional provenance fields for section/page-aware indexing; compatible with existing rows.
alter table research_library.chunks add column if not exists locator jsonb;
alter table research_library.chunks add column if not exists section_offset integer check(section_offset >= 0);

-- Optional OCR provenance for the isolated research library, never applied automatically.
alter table research_library.chunks add column if not exists extraction_method text check(extraction_method in ('ocr','native'));
alter table research_library.chunks add column if not exists ocr_confidence numeric check(ocr_confidence between 0 and 100);
alter table research_library.chunks add column if not exists ocr_languages text;
