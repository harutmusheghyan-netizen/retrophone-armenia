\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema storage;
create table storage.objects(bucket_id text,name text,metadata jsonb);
create table public.retro_news_posts(id bigint primary key,slug text,status text,title_ru text,image_url text,image_source_url text,image_author text,image_license text,image_license_url text,image_caption_ru text,image_caption_hy text,image_caption_en text);
grant usage on schema storage to service_role;
grant select on storage.objects to service_role;
grant select,update on public.retro_news_posts to service_role;
insert into public.retro_news_posts(id,slug,status,title_ru,image_url,image_license) values
(1,'news-1','published','Example','https://example.org/old.png','Public domain'),
(2,'news-2','published','Example','https://example.org/owner.png','Owned by RetroPhone Armenia'),
(3,'news-3','published','Example',null,null);
insert into storage.objects values('retrophone-news-images','preview/12345678-1234-1234-1234-123456789abc.png','{"mimetype":"image/png","size":2048}');
\ir news_image_attach_draft.sql
set role service_role;
do $$
declare f text:='preview/12345678-1234-1234-1234-123456789abc.png'; d text:=repeat('a',64); s text;
begin
  s:=retrophone_image_internal.attach_reviewed_image(1,'news-1','https://example.org/wrong.png','Example',f,d);
  if s<>'stale' then raise exception 'stale guard failed'; end if;
  s:=retrophone_image_internal.attach_reviewed_image(1,'news-1','https://example.org/old.png','Changed',f,d);
  if s<>'stale' then raise exception 'title guard failed'; end if;
  s:=retrophone_image_internal.attach_reviewed_image(2,'news-2','https://example.org/owner.png','Example',f,d);
  if s<>'protected' then raise exception 'owner guard failed'; end if;
  s:=retrophone_image_internal.attach_reviewed_image(3,'news-3',null,'Example','preview/00000000-0000-0000-0000-000000000000.png',d);
  if s<>'missing_file' then raise exception 'missing file guard failed'; end if;
  s:=retrophone_image_internal.attach_reviewed_image(1,'news-1','https://example.org/old.png','Example',f,d);
  if s<>'attached' then raise exception 'attachment failed'; end if;
  s:=retrophone_image_internal.attach_reviewed_image(1,'news-1','https://example.org/old.png','Example',f,d);
  if s<>'already_attached' then raise exception 'retry failed'; end if;
  if (select count(*) from retrophone_image_internal.attachment_history)<>1 then raise exception 'audit count wrong'; end if;
  if (select previous_media->>'image_url' from retrophone_image_internal.attachment_history where news_id=1)<>'https://example.org/old.png' then raise exception 'backup failed'; end if;
  if (select title_ru from public.retro_news_posts where id=1)<>'Example' then raise exception 'title modified'; end if;
  if not exists(select 1 from public.retro_news_posts where id=1 and image_caption_ru ilike '%Иллюстрация создана ИИ%' and image_caption_hy ilike '%ԱԲ%' and image_caption_en ilike '%AI-generated%') then raise exception 'labels missing'; end if;
end $$;
reset role;
do $$begin
if has_schema_privilege('anon','retrophone_image_internal','USAGE') or has_schema_privilege('authenticated','retrophone_image_internal','USAGE') then raise exception 'schema exposed'; end if;
if has_function_privilege('anon','retrophone_image_internal.attach_reviewed_image(bigint,text,text,text,text,text)','EXECUTE') or has_function_privilege('authenticated','retrophone_image_internal.attach_reviewed_image(bigint,text,text,text,text,text)','EXECUTE') then raise exception 'function exposed'; end if;
end$$;
select 'PASS: isolated attachment, stale/title guards, owner protection, retry, backup, labels, permissions' as result;
