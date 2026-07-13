-- ColabMB — endurecimento de segurança, privacidade administrativa, busca e órfãos.
-- Idempotente: pode ser reaplicada sem apagar conteúdo funcional.

-- ===== 1. Extensões fora do schema exposto =====
create schema if not exists extensions;

do $$
begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'pg_trgm' and n.nspname = 'public') then
    alter extension pg_trgm set schema extensions;
  end if;
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'unaccent' and n.nspname = 'public') then
    alter extension unaccent set schema extensions;
  end if;
end $$;

grant usage on schema extensions to anon, authenticated, service_role;

create or replace function public.f_unaccent(text)
returns text language sql immutable parallel safe strict set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- ===== 2. Todo código local tem search_path fixo =====
-- Exclui membros de extensões; não muda assinaturas nem corpos já aplicados.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure::text as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and not exists (
        select 1 from pg_depend d where d.classid = 'pg_proc'::regclass
          and d.objid = p.oid and d.deptype = 'e'
      )
      and not exists (
        select 1 from unnest(coalesce(p.proconfig, array[]::text[])) c
        where c like 'search_path=%'
      )
  loop
    execute format('alter function %s set search_path = public', r.signature);
  end loop;
end $$;

-- ===== 3. Projetos sem titular: preservados, mas invisíveis como apagados =====
alter table public.projects add column if not exists orphaned_at timestamptz;
alter table public.projects alter column owner_id drop not null;
update public.projects set orphaned_at = coalesce(orphaned_at, now()), status = 'archived'
where owner_id is null;

do $$
begin
  if exists (
    select 1 from pg_constraint where conrelid = 'public.projects'::regclass
      and conname = 'projects_owner_id_fkey'
  ) then
    alter table public.projects drop constraint projects_owner_id_fkey;
  end if;
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.projects'::regclass
      and conname = 'projects_owner_id_fkey'
  ) then
    alter table public.projects add constraint projects_owner_id_fkey
      foreign key (owner_id) references public.profiles(id) on delete set null;
  end if;
end $$;

create or replace function public.handle_project_owner_removal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Sucessor válido assume o projeto; somente o restante fica órfão.
  update public.projects
     set owner_id = successor_id, successor_id = null, updated_at = now()
   where owner_id = old.id and successor_id is not null and successor_id <> old.id;

  update public.projects
     set owner_id = null, orphaned_at = coalesce(orphaned_at, now()),
         status = 'archived', updated_at = now()
   where owner_id = old.id;
  return old;
end $$;
revoke execute on function public.handle_project_owner_removal() from public, anon, authenticated;

drop trigger if exists projects_owner_removal on public.profiles;
create trigger projects_owner_removal before delete on public.profiles
for each row execute function public.handle_project_owner_removal();

create index if not exists projects_visible_idx on public.projects (updated_at desc)
where orphaned_at is null and owner_id is not null;

create or replace function public.can_view_project(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.projects p
    where p.id = pid
      and (
        public.is_admin()
        or (
          p.orphaned_at is null and p.owner_id is not null
          and (
            p.visibility = 'internal_public'
            or public.user_role(pid) is not null
            or (p.visibility = 'shared' and exists (
              select 1 from public.project_shares s
              where s.project_id = pid
                and (s.user_id = auth.uid()
                     or s.group_id in (
                       select gm.group_id from public.group_members gm where gm.user_id = auth.uid()
                     ))
            ))
          )
        )
      )
  );
$$;

-- ===== 4. Auditoria completa e dados privados: somente admin geral =====
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated
  using ((select public.is_admin())
         or (project_id is not null and public.user_role(project_id) in ('owner','steward')));

drop policy if exists dm_select on public.direct_messages;
create policy dm_select on public.direct_messages for select to authenticated
  using ((select public.is_admin()) or (
    (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
    and not public.is_blocked_pair(
      case when sender_id = (select auth.uid()) then recipient_id else sender_id end
    )
  ));

drop policy if exists ub_select on public.user_blocks;
create policy ub_select on public.user_blocks for select to authenticated
  using ((select public.is_admin()) or blocker_id = (select auth.uid()));

drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select to authenticated
  using ((select public.is_admin()) or user_id = (select auth.uid()));

drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
  using ((select public.is_admin()) or (
    not public.is_blocked_pair(author_id)
    and exists (select 1 from public.comment_threads t where t.id = thread_id
      and public.can_view_project(t.project_id)
      and (t.document_id is null or public.can_view_document(t.document_id)))
  ));

drop policy if exists threads_select on public.comment_threads;
create policy threads_select on public.comment_threads for select to authenticated
  using ((select public.is_admin()) or (
    not public.is_blocked_pair(created_by)
    and public.can_view_project(project_id)
    and (document_id is null or public.can_view_document(document_id))
  ));

drop policy if exists cs_select on public.change_sets;
create policy cs_select on public.change_sets for select to authenticated
  using ((select public.is_admin()) or (
    not public.is_blocked_pair(author_id)
    and public.can_view_document(document_id)
    and (status <> 'draft' or author_id = (select auth.uid()))
  ));

-- Evita policies permissivas duplicadas e fecha alterações de identidade/autoria.
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated
  using (owner_id = (select auth.uid()) or public.has_capability(id,'manage_rules') or (select public.is_admin()))
  with check (owner_id = (select auth.uid()) or public.has_capability(id,'manage_rules') or (select public.is_admin()));

create or replace function public.projects_owner_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id
     and current_user not in ('postgres', 'service_role')
     and not public.is_admin() then
    raise exception 'A titularidade do projeto não pode ser alterada diretamente';
  end if;
  if new.owner_id is null then
    new.orphaned_at := coalesce(new.orphaned_at, now());
    new.status := 'archived';
  elsif old.owner_id is null then
    new.orphaned_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.projects_owner_guard() from public, anon, authenticated;
drop trigger if exists projects_owner_guard on public.projects;
create trigger projects_owner_guard before update on public.projects
for each row execute function public.projects_owner_guard();

create or replace function public.comments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.thread_id is distinct from old.thread_id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Comentário não pode mudar de conversa nem de autor';
  end if;
  if (new.content is distinct from old.content or new.edited_at is distinct from old.edited_at)
     and auth.uid() is distinct from old.author_id then
    raise exception 'Apenas o autor pode editar o conteúdo do comentário';
  end if;
  return new;
end $$;
revoke execute on function public.comments_guard() from public, anon, authenticated;

drop policy if exists comments_update on public.comments;
drop policy if exists comments_moderate on public.comments;
create policy comments_update on public.comments for update to authenticated
  using (author_id = (select auth.uid()) or exists (
    select 1 from public.comment_threads t where t.id = thread_id
      and public.user_role(t.project_id) in ('owner','steward')
  ));

drop policy if exists df_write on public.document_folders;
drop policy if exists df_insert on public.document_folders;
drop policy if exists df_update on public.document_folders;
drop policy if exists df_delete on public.document_folders;
create policy df_insert on public.document_folders for insert to authenticated
  with check (public.user_role(project_id) in ('owner','steward'));
create policy df_update on public.document_folders for update to authenticated
  using (public.user_role(project_id) in ('owner','steward'))
  with check (public.user_role(project_id) in ('owner','steward'));
create policy df_delete on public.document_folders for delete to authenticated
  using (public.user_role(project_id) in ('owner','steward'));

drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_project(project_id) or (
    public = true and (select auth.uid()) is not null and exists (
      select 1 from public.projects p where p.id = project_id
        and p.orphaned_at is null and p.owner_id is not null
    )
  ));

create or replace function public.admin_user_private_data(p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'Apenas o administrador geral'; end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Usuário não encontrado';
  end if;

  select jsonb_build_object(
    'account', (
      select jsonb_build_object(
        'id', u.id, 'email', u.email, 'phone', u.phone,
        'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'banned_until', u.banned_until, 'profile', to_jsonb(p)
      ) from auth.users u left join public.profiles p on p.id = u.id where u.id = p_user
    ),
    'terms_acceptances', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.accepted_at desc)
      from (select id, version, accepted_at, user_agent
            from public.terms_acceptances where user_id = p_user limit 100) x
    ), '[]'::jsonb),
    'direct_messages', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select id, sender_id, recipient_id, content, created_at, read_at
        from public.direct_messages
        where sender_id = p_user or recipient_id = p_user
        order by created_at desc limit 200
      ) x
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select blocker_id, blocked_id, created_at
        from public.user_blocks
        where blocker_id = p_user or blocked_id = p_user
        order by created_at desc limit 200
      ) x
    ), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select id, event_type, subject, payload, status, created_at, read_at
        from public.notifications where user_id = p_user
        order by created_at desc limit 200
      ) x
    ), '[]'::jsonb),
    'subscriptions', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select id, subject_type, subject_id, project_id, mode, muted, created_at
        from public.subscriptions where user_id = p_user
        order by created_at desc limit 200
      ) x
    ), '[]'::jsonb)
  ) into result;

  perform public.log_audit('admin_private_data_viewed', null, null, 'user', p_user::text,
    null, jsonb_build_object('viewer_id', auth.uid()), 'Consulta administrativa de dados privados');
  return result;
end $$;

-- ===== 5. RLS: auth.uid() avaliado uma vez por consulta =====
-- Reescreve apenas policies antigas ainda não otimizadas; na reaplicação não aninha SELECTs.
do $$
declare r record; using_clause text; check_clause text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (coalesce(qual, '') like '%auth.uid()%' or coalesce(with_check, '') like '%auth.uid()%')
      and coalesce(qual, '') !~* 'select\s+auth\.uid\(\)'
      and coalesce(with_check, '') !~* 'select\s+auth\.uid\(\)'
  loop
    using_clause := case when r.qual is null then '' else
      ' using (' || regexp_replace(r.qual, 'auth\.uid\(\)', '(select auth.uid())', 'gi') || ')' end;
    check_clause := case when r.with_check is null then '' else
      ' with check (' || regexp_replace(r.with_check, 'auth\.uid\(\)', '(select auth.uid())', 'gi') || ')' end;
    execute format('alter policy %I on %I.%I%s%s', r.policyname, r.schemaname,
      r.tablename, using_clause, check_clause);
  end loop;
end $$;

-- ===== 6. Busca ampliada, ranqueada e filtrável =====
create or replace function public.search_all_v2(
  q text,
  p_kind text default null,
  p_project uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_before timestamptz default null,
  p_limit int default 50
)
returns table (
  kind text, id uuid, title text, snippet text, project_id uuid,
  document_id uuid, project_name text, created_at timestamptz, rank real
)
language sql stable security invoker set search_path = '' as $$
  with tsq as (
    select websearch_to_tsquery('portuguese', public.f_unaccent(left(trim(q), 200))) query
  ), raw as (
    select 'project'::text kind, p.id, p.name title, left(p.description, 220) snippet,
      p.id project_id, null::uuid document_id, p.name project_name, p.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(
        coalesce(p.name,'')||' '||coalesce(p.description,'')||' '||coalesce(p.objective,'')||' '||array_to_string(p.tags,' ')
      )), tsq.query)::real rank
    from public.projects p, tsq
    where p.orphaned_at is null and to_tsvector('portuguese', public.f_unaccent(
      coalesce(p.name,'')||' '||coalesce(p.description,'')||' '||coalesce(p.objective,'')||' '||array_to_string(p.tags,' ')
    )) @@ tsq.query
    union all
    select 'document', d.id, d.title, left(coalesce(d.description,''),220), d.project_id, d.id,
      p.name, d.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(coalesce(d.title,'')||' '||coalesce(d.description,''))), tsq.query)::real
    from public.documents d join public.projects p on p.id=d.project_id, tsq
    where to_tsvector('portuguese', public.f_unaccent(coalesce(d.title,'')||' '||coalesce(d.description,''))) @@ tsq.query
    union all
    select distinct on (n.document_id) 'document', d.id, d.title, left(n.text_plain,220),
      d.project_id, d.id, p.name, d.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(n.text_plain)), tsq.query)::real
    from public.document_nodes n join public.documents d on d.id=n.document_id
      join public.projects p on p.id=d.project_id, tsq
    where n.status='active' and to_tsvector('portuguese', public.f_unaccent(n.text_plain)) @@ tsq.query
    union all
    select 'change_set', cs.id, cs.title, left(cs.justification,220), cs.project_id, cs.document_id,
      p.name, cs.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(coalesce(cs.title,'')||' '||coalesce(cs.justification,''))), tsq.query)::real
    from public.change_sets cs join public.projects p on p.id=cs.project_id, tsq
    where cs.status <> 'draft' and to_tsvector('portuguese', public.f_unaccent(coalesce(cs.title,'')||' '||coalesce(cs.justification,''))) @@ tsq.query
    union all
    select 'comment', c.id, left(c.content,100), left(c.content,220), t.project_id, t.document_id,
      p.name, c.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(c.content)), tsq.query)::real
    from public.comments c join public.comment_threads t on t.id=c.thread_id
      join public.projects p on p.id=t.project_id, tsq
    where c.status='active' and to_tsvector('portuguese', public.f_unaccent(c.content)) @@ tsq.query
    union all
    select 'decision', dc.id, left(dc.decision_text,100), left(dc.reason,220), dc.project_id,
      dc.document_id, p.name, dc.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(coalesce(dc.decision_text,'')||' '||coalesce(dc.reason,''))), tsq.query)::real
    from public.decisions dc join public.projects p on p.id=dc.project_id, tsq
    where to_tsvector('portuguese', public.f_unaccent(coalesce(dc.decision_text,'')||' '||coalesce(dc.reason,''))) @@ tsq.query
    union all
    select 'task', tk.id, tk.title, left(tk.description,220), tk.project_id, tk.document_id,
      p.name, tk.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(coalesce(tk.title,'')||' '||coalesce(tk.description,''))), tsq.query)::real
    from public.tasks tk join public.projects p on p.id=tk.project_id, tsq
    where to_tsvector('portuguese', public.f_unaccent(coalesce(tk.title,'')||' '||coalesce(tk.description,''))) @@ tsq.query
    union all
    select 'attachment', l.id, l.title, left(coalesce(l.description,l.url),220), l.project_id,
      null::uuid, p.name, l.created_at,
      ts_rank(to_tsvector('portuguese', public.f_unaccent(coalesce(l.title,'')||' '||coalesce(l.description,'')||' '||l.url)), tsq.query)::real
    from public.project_links l join public.projects p on p.id=l.project_id, tsq
    where l.deleted_at is null and to_tsvector('portuguese', public.f_unaccent(
      coalesce(l.title,'')||' '||coalesce(l.description,'')||' '||l.url
    )) @@ tsq.query
  ), dedup as (
    select distinct on (raw.kind, raw.id) raw.*
    from raw order by raw.kind, raw.id, raw.rank desc, raw.created_at desc
  )
  select dedup.kind, dedup.id, dedup.title, dedup.snippet, dedup.project_id, dedup.document_id,
    dedup.project_name, dedup.created_at, dedup.rank
  from dedup
  where (p_kind is null or dedup.kind = p_kind)
    and (p_project is null or dedup.project_id = p_project)
    and (p_from is null or dedup.created_at >= p_from)
    and (p_to is null or dedup.created_at < p_to)
    and (p_before is null or dedup.created_at < p_before)
  order by dedup.rank desc, dedup.created_at desc, dedup.id
  limit greatest(1, least(coalesce(p_limit,50),100));
$$;

-- ===== 7. Menor privilégio: nenhuma função nova herda EXECUTE público =====
alter default privileges for role postgres in schema public revoke execute on functions from public;
revoke execute on all functions in schema public from public, anon, authenticated;

-- APIs públicas estritamente necessárias.
grant execute on function public.get_public_version(text) to anon, authenticated;
grant execute on function public.current_terms_version() to anon, authenticated;

-- APIs autenticadas usadas pelo frontend.
grant execute on function public.am_i_access_blocked(), public.ensure_profile(), public.am_i_admin(),
  public.accept_terms(text,text), public.has_accepted_terms(), public.create_project(jsonb),
  public.save_document(uuid,jsonb,integer), public.publish_document(uuid,text,text,jsonb),
  public.create_milestone(uuid,text), public.restore_snapshot(uuid,uuid),
  public.take_snapshot(uuid,text,text), public.change_set_action(uuid,text,text),
  public.integrate_change_set(uuid,jsonb), public.resolve_conflict(uuid,text,jsonb),
  public.rebase_change_set(uuid,jsonb), public.create_workspace(uuid,text),
  public.save_workspace(uuid,jsonb), public.request_workspace_integration(uuid),
  public.set_block_protection(uuid,text,jsonb), public.set_external_publication(uuid,boolean),
  public.node_content_revs(uuid), public.search_all(text),
  public.search_all_v2(text,text,uuid,timestamptz,timestamptz,timestamptz,integer),
  public.f_unaccent(text), public.dm_conversations(), public.is_blocked_pair(uuid),
  public.admin_list_users(text), public.admin_set_user_banned(uuid,boolean,text),
  public.admin_set_gmail_access(boolean), public.admin_set_setting(text,jsonb),
  public.admin_user_activity(uuid,integer), public.admin_stats(),
  public.admin_user_private_data(uuid), public.delete_link_folder(uuid),
  public.delete_project_link(uuid), public.restore_project_link(uuid)
to authenticated;
