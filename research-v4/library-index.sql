-- Preview migration only. Do not apply to production without approval.
create schema if not exists research_library;
revoke all on schema research_library from public, anon, authenticated, service_role;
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
revoke all on all tables in schema research_library from public, anon, authenticated, service_role;

-- Optional provenance fields for section/page-aware indexing; compatible with existing rows.
alter table research_library.chunks add column if not exists locator jsonb;
alter table research_library.chunks add column if not exists section_offset integer check(section_offset >= 0);

-- Optional OCR provenance for the isolated research library, never applied automatically.
alter table research_library.chunks add column if not exists extraction_method text check(extraction_method in ('ocr','native'));
alter table research_library.chunks add column if not exists ocr_confidence numeric check(ocr_confidence between 0 and 100);
alter table research_library.chunks add column if not exists ocr_languages text;

-- Additional isolated Preview schema objects. Do not execute against the active catalog.
-- Dedicated NOLOGIN group roles; a DBA must provision separate restricted LOGIN users.
do $$
begin
 if not exists(select 1 from pg_roles where rolname='research_library_reader') then create role research_library_reader nologin; end if;
 if not exists(select 1 from pg_roles where rolname='research_library_writer') then create role research_library_writer nologin; end if;
end $$;
create table if not exists research_library.preview_guard (
 singleton boolean primary key default true check(singleton),
 environment text not null check(environment='preview'),
 project_ref text not null check(project_ref <> 'aikxbgixitaaatkmcols')
);
-- Deliberately empty until an operator initializes an independently verified preview project.
create table if not exists research_library.terms (
 term text not null,
 document_id text not null,
 start_offset integer not null,
 weight double precision not null check(weight>0),
 primary key(term,document_id,start_offset),
 foreign key(document_id,start_offset) references research_library.chunks(document_id,start_offset) on delete cascade
);
create index if not exists research_library_terms_chunk on research_library.terms(document_id,start_offset);
alter table research_library.preview_guard enable row level security;
alter table research_library.terms enable row level security;
revoke all on all tables in schema research_library from public, anon, authenticated, service_role;
grant usage on schema research_library to research_library_reader,research_library_writer;
grant select on research_library.preview_guard,research_library.documents,research_library.chunks,research_library.terms to research_library_reader,research_library_writer;
grant insert on research_library.documents,research_library.chunks,research_library.terms to research_library_writer;
-- Policies are for dedicated server-side roles only, never browser users.
drop policy if exists library_guard_select on research_library.preview_guard;
create policy library_guard_select on research_library.preview_guard for select to research_library_reader,research_library_writer using (true);
drop policy if exists library_docs_select on research_library.documents;
create policy library_docs_select on research_library.documents for select to research_library_reader,research_library_writer using (true);
drop policy if exists library_chunks_select on research_library.chunks;
create policy library_chunks_select on research_library.chunks for select to research_library_reader,research_library_writer using (true);
drop policy if exists library_terms_select on research_library.terms;
create policy library_terms_select on research_library.terms for select to research_library_reader,research_library_writer using (true);
drop policy if exists library_docs_insert on research_library.documents;
create policy library_docs_insert on research_library.documents for insert to research_library_writer with check (true);
drop policy if exists library_chunks_insert on research_library.chunks;
create policy library_chunks_insert on research_library.chunks for insert to research_library_writer with check (true);
drop policy if exists library_terms_insert on research_library.terms;
create policy library_terms_insert on research_library.terms for insert to research_library_writer with check (true);
