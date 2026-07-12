-- ColabMB — Migration 6: correções do pente-fino + funcionalidades faltantes
-- Idempotente: pode ser aplicada via `supabase db push` OU colada no SQL Editor do painel.

-- ===== 1. Correção do erro "projects_owner_id_fkey" =====
-- Causa: contas criadas ANTES das migrations não têm linha em profiles.

-- 1a. Backfill de perfis para usuários existentes
insert into public.profiles (id, display_name)
select u.id, coalesce(u.raw_user_meta_data->>'display_name', split_part(u.email,'@',1))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- 1b. Trigger de novo usuário tolerante a repetição
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

-- 1c. Autocorreção: garante o perfil do usuário logado (chamada no login do app)
create or replace function public.ensure_profile()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.profiles (id, display_name)
  select u.id, coalesce(u.raw_user_meta_data->>'display_name', split_part(u.email,'@',1))
  from auth.users u where u.id = auth.uid()
  on conflict (id) do nothing;
end $$;

-- 1d. create_project também se autocorrige
create or replace function public.create_project(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  perform ensure_profile();
  insert into projects (name, description, objective, owner_id, visibility, status, tags, deadline)
  values (p->>'name', coalesce(p->>'description',''), coalesce(p->>'objective',''), auth.uid(),
          coalesce((p->>'visibility')::project_visibility,'private'),
          coalesce((p->>'status')::project_status,'draft'),
          coalesce((select array_agg(t) from jsonb_array_elements_text(coalesce(p->'tags','[]'::jsonb)) t), '{}'),
          (p->>'deadline')::date)
  returning id into pid;

  insert into project_settings (project_id, capability_matrix, allow_direct_edit, suggestions_only,
    allow_workspaces, min_discussion_days, suggestions_deadline, comments_deadline,
    comments_closable, approval_required, approvals_needed)
  values (pid, coalesce(p->'capability_matrix','{}'::jsonb),
          coalesce((p->>'allow_direct_edit')::boolean, true),
          coalesce((p->>'suggestions_only')::boolean, false),
          coalesce((p->>'allow_workspaces')::boolean, true),
          (p->>'min_discussion_days')::int,
          (p->>'suggestions_deadline')::timestamptz,
          (p->>'comments_deadline')::timestamptz,
          coalesce((p->>'comments_closable')::boolean, true),
          coalesce((p->>'approval_required')::boolean, false),
          coalesce((p->>'approvals_needed')::int, 1));

  if p ? 'guide' and p->'guide' is not null then
    insert into project_guides (project_id, content, updated_by) values (pid, p->'guide', auth.uid());
  end if;

  insert into subscriptions (user_id, subject_type, subject_id, project_id)
  values (auth.uid(),'project',pid,pid) on conflict do nothing;

  perform log_activity(pid, null, 'project_created', jsonb_build_object('name', p->>'name'));
  perform log_audit('project_created', pid, null, 'project', pid::text, null, p, null);
  return pid;
end $$;

-- ===== 2. Proteção de blocos com interface (docs/document-engine.md §6) =====
create or replace function public.set_block_protection(p_node_id uuid, p_level text, p_rules jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare n record; pid uuid;
begin
  select * into n from document_nodes where id = p_node_id;
  if n.id is null then raise exception 'Bloco não encontrado'; end if;
  pid := doc_project(n.document_id);
  if not (has_capability(pid,'manage_rules') or user_role(pid) in ('owner','steward')) then
    raise exception 'Sem permissão para proteger blocos';
  end if;
  update document_nodes set protection = p_level::node_protection, protection_rules = p_rules, updated_at = now()
  where id = p_node_id;
  insert into document_operations (document_id, actor_id, op_type, node_id, payload)
  values (n.document_id, auth.uid(), 'set_protection', p_node_id, jsonb_build_object('level', p_level));
  perform log_audit('block_protection_changed', pid, n.document_id, 'document_node', p_node_id::text,
    to_jsonb(n.protection), to_jsonb(p_level), null);
end $$;

-- ===== 3. Publicação externa controlada (docs/permissions.md §3) =====
create or replace function public.set_external_publication(p_version_id uuid, p_external boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v record; pid uuid; slug text;
begin
  select * into v from published_versions where id = p_version_id;
  if v.id is null then raise exception 'Versão não encontrada'; end if;
  pid := doc_project(v.document_id);
  if not exists (select 1 from projects where id = pid and owner_id = auth.uid()) then
    raise exception 'Apenas o dono do projeto publica externamente';
  end if;
  if p_external then
    slug := coalesce(v.external_slug, encode(gen_random_bytes(9), 'hex'));
    update published_versions set external = true, external_slug = slug where id = p_version_id;
  else
    update published_versions set external = false where id = p_version_id;
    slug := null;
  end if;
  perform log_audit('external_publication_changed', pid, v.document_id, 'published_version',
    p_version_id::text, to_jsonb(v.external), to_jsonb(p_external), null);
  return slug;
end $$;

-- Acesso público anônimo: SOMENTE a versão marcada, nunca discussões/histórico
create or replace function public.get_public_version(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', d.title,
    'version_label', v.version_label,
    'summary', v.summary,
    'published_at', v.published_at,
    'content', s.content)
  from published_versions v
  join documents d on d.id = v.document_id
  join document_snapshots s on s.id = v.snapshot_id
  where v.external = true and v.external_slug = p_slug;
$$;
grant execute on function public.get_public_version(text) to anon, authenticated;
grant execute on function public.ensure_profile() to authenticated;

-- ===== 4. Busca melhor em português (acentos) =====
create extension if not exists unaccent;
create or replace function public.search_all(q text)
returns table (kind text, id uuid, title text, snippet text, project_id uuid, document_id uuid, created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with tsq as (select plainto_tsquery('portuguese', unaccent(q)) as query)
  select 'project', p.id, p.name, left(p.description, 160), p.id, null::uuid, p.created_at
    from projects p, tsq
    where to_tsvector('portuguese', unaccent(p.name||' '||p.description||' '||p.objective||' '||array_to_string(p.tags,' '))) @@ tsq.query
  union all
  select 'document', d.id, d.title, '', d.project_id, d.id, d.created_at
    from documents d, tsq where to_tsvector('portuguese', unaccent(d.title)) @@ tsq.query
  union all
  select distinct on (n.document_id) 'document', d.id, d.title,
      left(n.text_plain, 160), d.project_id, d.id, d.created_at
    from document_nodes n join documents d on d.id = n.document_id, tsq
    where n.status = 'active' and to_tsvector('portuguese', unaccent(n.text_plain)) @@ tsq.query
  union all
  select 'change_set', cs.id, cs.title, left(cs.justification, 160), cs.project_id, cs.document_id, cs.created_at
    from change_sets cs, tsq
    where cs.status <> 'draft' and to_tsvector('portuguese', unaccent(cs.title||' '||cs.justification)) @@ tsq.query
  union all
  select 'comment', c.id, left(c.content, 80), left(c.content, 160), t.project_id, t.document_id, c.created_at
    from comments c join comment_threads t on t.id = c.thread_id, tsq
    where to_tsvector('portuguese', unaccent(c.content)) @@ tsq.query
  union all
  select 'decision', dc.id, left(dc.decision_text, 80), left(dc.reason, 160), dc.project_id, dc.document_id, dc.created_at
    from decisions dc, tsq
    where to_tsvector('portuguese', unaccent(dc.decision_text||' '||dc.reason)) @@ tsq.query
  union all
  select 'task', tk.id, tk.title, left(tk.description, 160), tk.project_id, tk.document_id, tk.created_at
    from tasks tk, tsq
    where to_tsvector('portuguese', unaccent(tk.title||' '||tk.description)) @@ tsq.query
  limit 100;
$$;

-- ===== 4b. CORREÇÃO CRÍTICA: CASE sem cast para enum quebrava a integração =====
-- Erro observado: column "status" is of type change_item_status but expression is of type text
create or replace function public.integrate_change_set(p_cs_id uuid, p_decisions jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cs record; s record; dec jsonb; item record; node record;
  rev_id uuid; new_seq int; content_final jsonb;
  n_ok int := 0; n_rej int := 0; n_conf int := 0; approvals int;
begin
  select * into cs from change_sets where id = p_cs_id for update;
  if cs.id is null then raise exception 'Sugestão não encontrada'; end if;
  if not has_capability(cs.project_id,'merge') then raise exception 'Sem permissão para integrar'; end if;
  if cs.status not in ('open','in_review','approved','in_conflict','changes_requested') then
    raise exception 'Status não permite integração: %', cs.status;
  end if;

  select * into s from project_settings where project_id = cs.project_id;
  if s.approval_required then
    select count(distinct reviewer_id) into approvals from change_set_reviews
      where change_set_id = p_cs_id and verdict = 'approve' and invalidated = false;
    if approvals < coalesce(s.approvals_needed,1) then
      raise exception 'Aprovações insuficientes (% de %)', approvals, s.approvals_needed;
    end if;
  end if;
  if s.min_discussion_days is not null and cs.created_at + (s.min_discussion_days || ' days')::interval > now() then
    raise exception 'Prazo mínimo de discussão ainda não cumprido';
  end if;

  perform take_snapshot(cs.document_id, 'pre_integration', 'Antes da integração de: '||cs.title);
  update document_revisions set closed = true where document_id = cs.document_id and closed = false;
  select coalesce(max(seq),0)+1 into new_seq from document_revisions where document_id = cs.document_id;
  insert into document_revisions (document_id, seq, author_id, origin, origin_ref, closed)
  values (cs.document_id, new_seq, auth.uid(), 'integration', p_cs_id, true) returning id into rev_id;

  for dec in select * from jsonb_array_elements(p_decisions) loop
    select * into item from change_set_items where id = (dec->>'item_id')::uuid and change_set_id = p_cs_id;
    if item.id is null then continue; end if;

    if dec->>'action' = 'reject' then
      update change_set_items set status = 'rejected' where id = item.id;
      n_rej := n_rej + 1;
      continue;
    end if;

    content_final := coalesce(dec->'edited_content', item.proposed_content);

    if item.item_type in ('replace','remove') and item.target_node_id is not null then
      select * into node from document_nodes where id = item.target_node_id and document_id = cs.document_id;
      if node.id is not null and node.status = 'active'
         and item.original_content is distinct from node.content
         and (dec->>'force') is distinct from 'true' then
        insert into merge_conflicts (change_set_id, item_id, node_id, current_content, proposed_content)
        values (p_cs_id, item.id, item.target_node_id, node.content, content_final);
        update change_set_items set status = 'conflicted' where id = item.id;
        n_conf := n_conf + 1;
        continue;
      end if;
      if node.protection = 'protected' and user_role(cs.project_id) not in ('owner','steward') then
        raise exception 'Bloco protegido: integrador sem poder sobre o bloco';
      end if;
      if item.item_type = 'remove' then
        update document_nodes set status='deleted', updated_at=now() where id = item.target_node_id;
        insert into document_operations (document_id, revision_id, actor_id, op_type, node_id, payload)
        values (cs.document_id, rev_id, auth.uid(), 'delete_block', item.target_node_id,
                jsonb_build_object('change_set_id', p_cs_id));
      else
        update document_nodes set content = content_final, text_plain = pm_text(content_final), updated_at = now()
        where id = item.target_node_id;
        insert into document_operations (document_id, revision_id, actor_id, op_type, node_id, payload)
        values (cs.document_id, rev_id, auth.uid(), 'update_content', item.target_node_id,
                jsonb_build_object('change_set_id', p_cs_id));
      end if;
    elsif item.item_type in ('insert','new_section') then
      declare new_id uuid := gen_random_uuid(); after_pos int;
      begin
        select coalesce((select position from document_nodes where id = item.target_node_id), 0) into after_pos;
        update document_nodes set position = position + 1
        where document_id = cs.document_id and status='active' and position > after_pos;
        insert into document_nodes (id, document_id, node_type, content, text_plain, position)
        values (new_id, cs.document_id, coalesce(content_final->>'type','paragraph'), content_final,
                pm_text(content_final), after_pos + 1);
        insert into document_operations (document_id, revision_id, actor_id, op_type, node_id, payload)
        values (cs.document_id, rev_id, auth.uid(), 'insert_block', new_id,
                jsonb_build_object('change_set_id', p_cs_id));
      end;
    end if;

    update change_set_items set
      status = (case when dec ? 'edited_content' then 'accepted_edited' else 'accepted' end)::change_item_status,
      integrated_revision_seq = new_seq
    where id = item.id;
    n_ok := n_ok + 1;
  end loop;

  update change_sets set
    status = case when n_conf > 0 then 'in_conflict'::change_set_status
                  when n_ok > 0 and (n_rej > 0 or exists (select 1 from change_set_items where change_set_id=p_cs_id and status='proposed')) then 'partially_integrated'::change_set_status
                  when n_ok > 0 then 'integrated'::change_set_status
                  else status end,
    closed_at = case when n_conf = 0 and n_ok > 0 then now() else null end,
    updated_at = now()
  where id = p_cs_id;

  perform log_audit('change_set_integrated', cs.project_id, cs.document_id, 'change_set', p_cs_id::text,
    null, jsonb_build_object('accepted',n_ok,'rejected',n_rej,'conflicts',n_conf), null);
  perform log_activity(cs.project_id, cs.document_id, 'change_set_integrated',
    jsonb_build_object('title', cs.title, 'accepted', n_ok, 'rejected', n_rej, 'conflicts', n_conf));
  perform notify_user(cs.author_id, 'change_set_integrated',
    jsonb_build_object('title','Sua sugestão foi '|| case when n_conf>0 then 'integrada parcialmente (há conflitos)' else 'integrada' end ||': '||cs.title),
    jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',p_cs_id));

  return jsonb_build_object('accepted', n_ok, 'rejected', n_rej, 'conflicts', n_conf, 'revision_seq', new_seq);
end $$;

create or replace function public.resolve_conflict(p_conflict_id uuid, p_strategy text, p_final jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare c record; cs record; rev_id uuid; new_seq int; rid uuid;
begin
  select * into c from merge_conflicts where id = p_conflict_id;
  if c.id is null or c.status <> 'open' then raise exception 'Conflito não encontrado ou já resolvido'; end if;
  select * into cs from change_sets where id = c.change_set_id;
  if not has_capability(cs.project_id,'merge') then raise exception 'Sem permissão'; end if;

  insert into merge_resolutions (conflict_id, strategy, final_content, resolved_by)
  values (p_conflict_id, p_strategy::resolution_strategy,
          case when p_strategy = 'keep_current' then c.current_content
               when p_strategy = 'return_to_author' then null
               else p_final end,
          auth.uid())
  returning id into rid;

  if p_strategy = 'return_to_author' then
    update merge_conflicts set status='returned' where id = p_conflict_id;
    update change_sets set status='changes_requested', updated_at=now() where id = c.change_set_id;
    update change_set_items set status='proposed', resolution_id=rid where id = c.item_id;
    perform notify_user(cs.author_id, 'conflict_returned',
      jsonb_build_object('title','Conflito devolvido para atualização: '||cs.title),
      jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',cs.id));
  else
    if p_strategy <> 'keep_current' then
      select coalesce(max(seq),0)+1 into new_seq from document_revisions where document_id = cs.document_id;
      insert into document_revisions (document_id, seq, author_id, origin, origin_ref, closed)
      values (cs.document_id, new_seq, auth.uid(), 'integration', cs.id, true) returning id into rev_id;
      update document_nodes set content = coalesce(p_final, c.proposed_content),
        text_plain = pm_text(coalesce(p_final, c.proposed_content)), status='active', updated_at = now()
      where id = c.node_id and document_id = cs.document_id;
      insert into document_operations (document_id, revision_id, actor_id, op_type, node_id, payload)
      values (cs.document_id, rev_id, auth.uid(), 'update_content', c.node_id,
              jsonb_build_object('conflict_id', p_conflict_id));
      update change_set_items set status='accepted_edited', integrated_revision_seq=new_seq, resolution_id=rid
      where id = c.item_id;
    else
      update change_set_items set status='rejected', resolution_id=rid where id = c.item_id;
    end if;
    update merge_conflicts set status='resolved' where id = p_conflict_id;
    if not exists (select 1 from merge_conflicts where change_set_id = c.change_set_id and status='open') then
      update change_sets set
        status = (case when exists (select 1 from change_set_items where change_set_id=c.change_set_id and status in ('rejected','proposed'))
                      then 'partially_integrated' else 'integrated' end)::change_set_status,
        closed_at = now(), updated_at = now()
      where id = c.change_set_id;
    end if;
  end if;

  perform log_audit('conflict_resolved', cs.project_id, cs.document_id, 'merge_conflict', p_conflict_id::text,
    jsonb_build_object('current', c.current_content, 'proposed', c.proposed_content),
    jsonb_build_object('strategy', p_strategy, 'final', p_final), null);
end $$;

-- ===== 5. Limpezas do pente-fino =====
-- 5a. Assinatura correta ao comentar (só sugestões geram assinatura de sugestão)
create or replace function public.trg_comment_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from comment_threads where id = new.thread_id;
  if t.change_set_id is not null then
    insert into subscriptions (user_id, subject_type, subject_id, project_id)
    values (new.author_id, 'change_set', t.change_set_id, t.project_id) on conflict do nothing;
  elsif t.document_id is not null then
    insert into subscriptions (user_id, subject_type, subject_id, project_id)
    values (new.author_id, 'document', t.document_id, t.project_id) on conflict do nothing;
  end if;
  insert into notifications (user_id, event_type, subject, group_key, payload)
  select distinct u, 'comment_reply',
    jsonb_build_object('project_id',t.project_id,'document_id',t.document_id,'thread_id',t.id,'change_set_id',t.change_set_id),
    t.id::text || ':comment', jsonb_build_object('title','Novo comentário', 'body', left(new.content, 140))
  from (select t.created_by as u union select c.author_id from comments c where c.thread_id = t.id) x
  where u is not null and u <> new.author_id;
  return new;
end $$;

-- 5b. Criador segue automaticamente o documento que criou
create or replace function public.trg_document_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into subscriptions (user_id, subject_type, subject_id, project_id)
  values (new.created_by, 'document', new.id, new.project_id) on conflict do nothing;
  perform log_activity(new.project_id, new.id, 'document_created', jsonb_build_object('title', new.title));
  return new;
end $$;

-- 5c. Garantir grants das novas funções
grant execute on function public.set_block_protection(uuid, text, jsonb) to authenticated;
grant execute on function public.set_external_publication(uuid, boolean) to authenticated;
grant execute on function public.search_all(text) to authenticated;
