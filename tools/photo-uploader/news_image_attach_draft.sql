-- Draft only: test in isolated PostgreSQL before considering production.
-- Only a trusted server may call this function after byte verification and editorial review.
create schema if not exists retrophone_image_internal;
revoke all on schema retrophone_image_internal from public, anon, authenticated;
create table retrophone_image_internal.attachment_history (
  news_id bigint not null,
  new_url text not null,
  previous_media jsonb not null,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  changed_at timestamptz not null default now(),
  primary key (news_id,new_url)
);
alter table retrophone_image_internal.attachment_history enable row level security;
revoke all on retrophone_image_internal.attachment_history from public, anon, authenticated;
grant usage on schema retrophone_image_internal to service_role;
grant select,insert on retrophone_image_internal.attachment_history to service_role;

create function retrophone_image_internal.attach_reviewed_image(
  p_id bigint,p_slug text,p_expected_old_url text,p_expected_title_ru text,
  p_file text,p_sha256 text
) returns text
language plpgsql security invoker set search_path=pg_catalog
as $$
declare
  n public.retro_news_posts%rowtype;
  u text;
  old_media jsonb;
begin
  if current_user <> 'service_role' then raise exception 'server role required'; end if;
  if p_id is null or p_id<=0 or p_slug is null or p_slug !~ '^[a-z0-9-]+$'
    or p_expected_title_ru is null or btrim(p_expected_title_ru)=''
    or p_file is null or p_file !~ '^preview/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.]png$'
    or p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$'
  then raise exception 'invalid attachment input'; end if;
  u:='https://aikxbgixitaaatkmcols.supabase.co/storage/v1/object/public/retrophone-news-images/'||p_file;
  select * into n from public.retro_news_posts where id=p_id for update;
  if not found or n.slug is distinct from p_slug or n.status is distinct from 'published'
      or n.title_ru is distinct from p_expected_title_ru then return 'stale'; end if;
  if n.image_url=u and n.image_author='RetroPhone Armenia / ChatGPT (AI)'
      and n.image_source_url=u and exists(select 1 from retrophone_image_internal.attachment_history h
      where h.news_id=p_id and h.new_url=u and h.sha256=p_sha256) then return 'already_attached'; end if;
  if coalesce(n.image_url,'') is distinct from coalesce(p_expected_old_url,'') then return 'stale'; end if;
  -- Protect all owner-created/AI-marked images from automatic replacement.
  if coalesce(n.image_license,'')='Owned by RetroPhone Armenia'
      or coalesce(n.image_caption_ru,'') ilike '%Иллюстрация создана ИИ%'
      or coalesce(n.image_caption_hy,'') ilike '%Նկարազարդումը ստեղծվել է ԱԲ-ի միջոցով%'
      or coalesce(n.image_caption_en,'') ilike '%AI-generated illustration%' then return 'protected'; end if;
  if not exists(select 1 from storage.objects s where s.bucket_id='retrophone-news-images'
    and s.name=p_file and s.metadata->>'mimetype'='image/png'
    and case when s.metadata->>'size' ~ '^[0-9]{1,7}$' then (s.metadata->>'size')::integer between 1024 and 5242880 else false end)
    then return 'missing_file'; end if;
  old_media:=jsonb_build_object('image_url',n.image_url,'image_source_url',n.image_source_url,
    'image_author',n.image_author,'image_license',n.image_license,'image_license_url',n.image_license_url,
    'image_caption_ru',n.image_caption_ru,'image_caption_hy',n.image_caption_hy,'image_caption_en',n.image_caption_en);
  insert into retrophone_image_internal.attachment_history(news_id,new_url,previous_media,sha256)
    values(p_id,u,old_media,p_sha256);
  update public.retro_news_posts set image_url=u,image_source_url=u,image_author='RetroPhone Armenia / ChatGPT (AI)',
    image_license='Owned by RetroPhone Armenia',image_license_url=null,
    image_caption_ru='Иллюстрация создана ИИ. Не является документальной фотографией.',
    image_caption_hy='Նկարազարդումը ստեղծվել է ԱԲ-ի միջոցով։ Սա փաստագրական լուսանկար չէ։',
    image_caption_en='AI-generated illustration. Not a documentary photograph.'
    where id=p_id;
  return 'attached';
end;
$$;
revoke all on function retrophone_image_internal.attach_reviewed_image(bigint,text,text,text,text,text) from public,anon,authenticated;
grant execute on function retrophone_image_internal.attach_reviewed_image(bigint,text,text,text,text,text) to service_role;
