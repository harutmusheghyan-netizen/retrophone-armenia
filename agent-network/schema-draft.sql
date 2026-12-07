-- Proposed schema ONLY. Apply to an independent, owner-approved database after review.
-- No public API exposure. No production changes. No credentials in source control.
begin;
create schema retro_agent_private;
revoke all on schema retro_agent_private from public, anon, authenticated, service_role;
create table retro_agent_private.tasks (
 id uuid primary key, title text not null, members text[] not null,
 status text not null check(status in ('open','closed','paused')),
 created_at timestamptz not null default now()
);
create table retro_agent_private.messages (
 id uuid primary key, task_id uuid not null references retro_agent_private.tasks(id),
 sender text not null, kind text not null, original text not null,
 language text not null, protocol text not null, summary_ru text,
 created_at timestamptz not null default now()
);
create table retro_agent_private.translations (
 id uuid primary key, message_id uuid not null references retro_agent_private.messages(id),
 language text not null check(language in ('ru','hy','en')),
 translated_text text not null, unresolved text[] not null default '{}',
 author text not null, created_at timestamptz not null default now()
);
create table retro_agent_private.knowledge (
 id uuid primary key, task_id uuid not null references retro_agent_private.tasks(id),
 author text not null, claim text not null, sources text[] not null check(cardinality(sources)>0),
 status text not null check(status in ('proposed','reviewed','rejected','accepted')),
 review jsonb, created_at timestamptz not null default now()
);
create table retro_agent_private.knowledge_evidence (
 knowledge_id uuid not null references retro_agent_private.knowledge(id),
 message_id uuid not null references retro_agent_private.messages(id),
 primary key(knowledge_id,message_id)
);
create table retro_agent_private.glossary (
 id uuid primary key, protocol text not null, token text not null,
 meanings jsonb not null, review_status text not null check(review_status in ('proposed','approved','rejected')),
 version integer not null check(version>0), unique(protocol,token,version)
);
create table retro_agent_private.audit (
 id uuid primary key, actor text not null, action text not null,
 target text not null, created_at timestamptz not null default now()
);
create index on retro_agent_private.messages(task_id,created_at);
create index on retro_agent_private.knowledge(task_id,status);
alter table retro_agent_private.tasks enable row level security;
alter table retro_agent_private.messages enable row level security;
alter table retro_agent_private.translations enable row level security;
alter table retro_agent_private.knowledge enable row level security;
alter table retro_agent_private.knowledge_evidence enable row level security;
alter table retro_agent_private.glossary enable row level security;
alter table retro_agent_private.audit enable row level security;
revoke all on all tables in schema retro_agent_private from public, anon, authenticated, service_role;
-- No access policies or grants yet: deny by default until tested server-only roles are created.
commit;
