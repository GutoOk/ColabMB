-- ColabMB — Migration 14: correções de segurança e robustez (auditoria 2026-07-09)
-- Idempotente: pode ser colada no SQL Editor ou aplicada via CLI.
--
-- Conteúdo:
--   1. Garantia do trigger de domínio @mensa.org.br em auth.users
--   2. project_members: convite não pode atribuir papel 'owner' (escalação de privilégio)
--   3. Triggers de guarda: campos estruturais imutáveis em threads/comentários/sugestões
--   4. save_document: checagem de edição concorrente (p_base_seq) + notificação de conflito ao autor
--   5. rebase_change_set: valida existência da sugestão
--   6. Busca: f_unaccent imutável + índices GIN alinhados ao search_all
--   7. Realtime em notifications (badge instantâneo)
--   8. Bucket 'avatars' no Storage + policies (foto de perfil)

-- ===== 1. Domínio institucional: garante o trigger no servidor =====
-- (a migration 1 já cria; aqui é reforço idempotente — a validação do cliente é só cosmética)
create or replace function public.enforce_mensa_domain()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or new.email !~* '@mensa\.org\.br$' then
    raise exception 'Cadastro permitido apenas para contas @mensa.org.br';
  end if;
  return new;
end $$;
drop trigger if exists enforce_mensa_domain on auth.users;
create trigger enforce_mensa_domain before insert on auth.users
  for each row execute function public.enforce_mensa_domain();

-- ===== 2. Convite não concede 'owner' =====
-- Antes, quem tinha o poder 'invite' podia inserir/alterar um membro com role='owner'
-- e herdar poderes de dono (publish, manage_rules, visibilidade).
drop policy if exists members_insert on public.project_members;
create policy members_insert on public.project_members for insert to authenticated
  with check (public.has_capability(project_id,'invite') and role <> 'owner');

drop policy if exists members_update on public.project_members;
create policy members_update on public.project_members for update to authenticated
  using (public.has_capability(project_id,'invite'))
  with check (role <> 'owner');

-- ===== 3. Guardas de imutabilidade =====
-- 3a. comment_threads: a policy de UPDATE é ampla (todos resolvem/reabrem, por design),
-- mas nada impedia mover a thread de contexto ou forjar 'highlighted' (selo de recusa).
create or replace function public.comment_threads_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.project_id      is distinct from old.project_id
     or new.document_id   is distinct from old.document_id
     or new.change_set_id is distinct from old.change_set_id
     or new.task_id       is distinct from old.task_id
     or new.created_by    is distinct from old.created_by
     or new.created_at    is distinct from old.created_at
     or new.kind          is distinct from old.kind
     or new.scope         is distinct from old.scope then
    raise exception 'Campos estruturais da conversa são imutáveis';
  end if;
  if new.highlighted is distinct from old.highlighted
     and not public.has_capability(new.project_id,'merge') then
    raise exception 'Apenas responsáveis alteram o destaque da conversa';
  end if;
  return new;
end $$;
drop trigger if exists comment_threads_guard on public.comment_threads;
create trigger comment_threads_guard before update on public.comment_threads
  for each row execute function public.comment_threads_guard();

-- 3b. comments: autor podia mover o próprio comentário para outra thread
create or replace function public.comments_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is distinct from old.thread_id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Comentário não pode mudar de conversa nem de autor';
  end if;
  return new;
end $$;
drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before update on public.comments
  for each row execute function public.comments_guard();

-- 3c. change_sets: autor podia apontar a sugestão para outro documento/projeto
create or replace function public.change_sets_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.document_id is distinct from old.document_id
     or new.project_id is distinct from old.project_id
     or new.author_id  is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Sugestão não pode mudar de documento, projeto ou autor';
  end if;
  return new;
end $$;
drop trigger if exists change_sets_guard on public.change_sets;
create trigger change_sets_guard before update on public.change_sets
  for each row execute function public.change_sets_guard();

-- 3d. change_set_items: item não muda de sugestão
create or replace function public.change_set_items_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.change_set_id is distinct from old.change_set_id then
    raise exception 'Item não pode mudar de sugestão';
  end if;
  return new;
end $$;
drop trigger if exists change_set_items_guard on public.change_set_items;
create trigger change_set_items_guard before update on public.change_set_items
  for each row execute function public.change_set_items_guard();

-- threads_update: mesma semântica de antes, com a precedência explícita
drop policy if exists threads_update on public.comment_threads;
create policy threads_update on public.comment_threads for update to authenticated
  using (
    created_by = auth.uid()
    or public.user_role(project_id) in ('owner','steward')
    or (public.has_capability(project_id,'comment') and status in ('open','reopened','resolved'))
  );

-- ===== 4. save_document: edição concorrente + notificação de conflito =====
-- Novo parâmetro p_base_seq: o cliente informa a última revisão que conhece; se outra
-- pessoa gravou uma revisão mais nova, o save é recusado (o cliente recarrega) em vez
-- de sobrescrever silenciosamente o trabalho alheio.
drop function if exists public.save_document(uuid, jsonb);
create or replace function public.save_document(p_document_id uuid, p_blocks jsonb, p_base_seq int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d record; pid uuid; rev record; new_seq int;
  blk jsonb; idx int := 0; bid uuid; existing record;
  n_mod int := 0; n_ins int := 0; n_del int := 0;
  incoming uuid[] := '{}'; new_text text; is_privileged boolean;
begin
  select * into d from documents where id = p_document_id;
  if d.id is null then raise exception 'Documento não encontrado'; end if;
  pid := d.project_id;
  if not doc_cap_ok(p_document_id,'edit') then raise exception 'Sem permissão para editar'; end if;
  if d.edit_mode <> 'direct' then raise exception 'Documento não permite edição direta'; end if;
  if d.status in ('archived','superseded') then raise exception 'Documento somente leitura'; end if;
  if exists (select 1 from projects p where p.id = pid and p.status in ('frozen','archived')) then
    raise exception 'Projeto congelado ou arquivado';
  end if;
  is_privileged := user_role(pid) in ('owner','steward');

  -- edição concorrente: outra pessoa gravou depois da revisão que o cliente conhece
  if p_base_seq is not null and exists (
    select 1 from document_revisions r
    where r.document_id = p_document_id and r.workspace_id is null
      and r.seq > p_base_seq and r.author_id <> auth.uid()
  ) then
    raise exception 'CONCORRENTE: o texto foi alterado por outra pessoa — recarregue para continuar';
  end if;

  select * into rev from document_revisions
    where document_id = p_document_id and workspace_id is null and author_id = auth.uid()
      and closed = false and last_activity > now() - interval '30 minutes'
    order by seq desc limit 1;
  if rev.id is null then
    update document_revisions set closed = true
      where document_id = p_document_id and workspace_id is null and closed = false
        and (author_id = auth.uid() or last_activity < now() - interval '30 minutes');
    select coalesce(max(seq),0)+1 into new_seq from document_revisions where document_id = p_document_id;
    insert into document_revisions (document_id, seq, author_id) values (p_document_id, new_seq, auth.uid())
      returning * into rev;
  end if;

  for blk in select * from jsonb_array_elements(p_blocks) loop
    idx := idx + 1;
    bid := (blk->>'id')::uuid;
    incoming := incoming || bid;
    new_text := pm_text(blk->'content');
    select * into existing from document_nodes where id = bid and document_id = p_document_id;
    if existing.id is null then
      insert into document_nodes (id, document_id, node_type, content, text_plain, position)
      values (bid, p_document_id, blk->>'type', blk->'content', new_text, idx);
      insert into document_operations (document_id, revision_id, actor_id, op_type, node_id)
      values (p_document_id, rev.id, auth.uid(), 'insert_block', bid);
      n_ins := n_ins + 1;
    else
      if existing.status <> 'active' then
        update document_nodes set status='active', content=blk->'content', text_plain=new_text,
          position=idx, node_type=blk->>'type', updated_at=now() where id = bid;
      elsif existing.content <> blk->'content' then
        if existing.protection = 'protected' and not is_privileged then
          raise exception 'Bloco protegido: alteração não permitida';
        end if;
        update document_nodes set content=blk->'content', text_plain=new_text,
          position=idx, node_type=blk->>'type', updated_at=now() where id = bid;
        insert into document_operations (document_id, revision_id, actor_id, op_type, node_id)
        values (p_document_id, rev.id, auth.uid(), 'update_content', bid);
        n_mod := n_mod + 1;
        update comment_anchors a set anchor_status =
            case when a.quoted_text <> '' and position(a.quoted_text in new_text) = 0
                 then 'needs_repositioning'::anchor_status else 'attached'::anchor_status end,
          updated_at = now()
        from comment_threads t
        where a.thread_id = t.id and a.node_id = bid and t.status in ('open','reopened')
          and a.anchor_status in ('attached','needs_repositioning');
        -- sugestões sobre o bloco alterado entram em conflito E o autor é avisado
        with upd as (
          update change_sets cs set status = 'in_conflict', updated_at = now()
          from change_set_items i
          where i.change_set_id = cs.id and i.target_node_id = bid and i.status = 'proposed'
            and cs.status in ('open','in_review','changes_requested','approved')
            and i.original_content is distinct from blk->'content'
          returning cs.id, cs.author_id, cs.project_id, cs.document_id
        )
        insert into notifications (user_id, event_type, subject, group_key, payload)
        select distinct u.author_id, 'change_set_conflicted',
          jsonb_build_object('project_id',u.project_id,'document_id',u.document_id,'change_set_id',u.id),
          u.document_id::text,
          jsonb_build_object('title','O trecho mudou e sua sugestão entrou em conflito')
        from upd u
        where u.author_id is not null and u.author_id <> auth.uid();
      elsif existing.position <> idx then
        update document_nodes set position = idx, updated_at = now() where id = bid;
      end if;
    end if;
  end loop;

  for existing in
    select * from document_nodes
    where document_id = p_document_id and status = 'active' and not (id = any(incoming))
  loop
    if existing.protection = 'protected' and not is_privileged then
      raise exception 'Bloco protegido: remoção não permitida';
    end if;
    update document_nodes set status='deleted', updated_at=now() where id = existing.id;
    insert into document_operations (document_id, revision_id, actor_id, op_type, node_id)
    values (p_document_id, rev.id, auth.uid(), 'delete_block', existing.id);
    n_del := n_del + 1;
    update comment_anchors a set anchor_status='needs_repositioning', updated_at=now()
    from comment_threads t where a.thread_id=t.id and a.node_id=existing.id and t.status in ('open','reopened');
  end loop;

  update document_revisions set last_activity = now(),
    summary = jsonb_build_object(
      'modified', coalesce((summary->>'modified')::int,0) + n_mod,
      'inserted', coalesce((summary->>'inserted')::int,0) + n_ins,
      'removed', coalesce((summary->>'removed')::int,0) + n_del)
  where id = rev.id;
  update documents set updated_at = now() where id = p_document_id;

  return jsonb_build_object('revision_seq', rev.seq, 'modified', n_mod, 'inserted', n_ins, 'removed', n_del);
end $$;
grant execute on function public.save_document(uuid, jsonb, int) to authenticated;

-- ===== 5. rebase_change_set: falha explícita quando a sugestão não existe =====
create or replace function public.rebase_change_set(p_cs_id uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare cs record; it jsonb;
begin
  select * into cs from change_sets where id = p_cs_id;
  if cs.id is null then raise exception 'Sugestão não encontrada'; end if;
  if cs.author_id <> auth.uid() then raise exception 'Apenas o autor pode atualizar'; end if;
  update change_sets set
    base_revision_seq = coalesce((select max(seq) from document_revisions where document_id = cs.document_id), 0),
    status = 'open', updated_at = now(),
    rebase_history = rebase_history || jsonb_build_object('at', now(), 'from', cs.base_revision_seq)
  where id = p_cs_id;
  update change_set_reviews set invalidated = true where change_set_id = p_cs_id;
  for it in select * from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) loop
    update change_set_items set
      original_content = it->'original_content',
      proposed_content = it->'proposed_content',
      status = 'proposed'
    where id = (it->>'id')::uuid and change_set_id = p_cs_id;
  end loop;
end $$;

-- ===== 6. Busca com índice: unaccent imutável + GIN alinhado à consulta =====
create or replace function public.f_unaccent(text)
returns text language sql immutable parallel safe strict
as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;
grant execute on function public.f_unaccent(text) to authenticated;

create or replace function public.search_all(q text)
returns table (kind text, id uuid, title text, snippet text, project_id uuid, document_id uuid, created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with tsq as (select plainto_tsquery('portuguese', public.f_unaccent(q)) as query)
  select 'project', p.id, p.name, left(p.description, 160), p.id, null::uuid, p.created_at
    from projects p, tsq
    where to_tsvector('portuguese', public.f_unaccent(p.name||' '||p.description||' '||p.objective||' '||array_to_string(p.tags,' '))) @@ tsq.query
  union all
  select 'document', d.id, d.title, '', d.project_id, d.id, d.created_at
    from documents d, tsq where to_tsvector('portuguese', public.f_unaccent(d.title)) @@ tsq.query
  union all
  select distinct on (n.document_id) 'document', d.id, d.title,
      left(n.text_plain, 160), d.project_id, d.id, d.created_at
    from document_nodes n join documents d on d.id = n.document_id, tsq
    where n.status = 'active' and to_tsvector('portuguese', public.f_unaccent(n.text_plain)) @@ tsq.query
  union all
  select 'change_set', cs.id, cs.title, left(cs.justification, 160), cs.project_id, cs.document_id, cs.created_at
    from change_sets cs, tsq
    where cs.status <> 'draft' and to_tsvector('portuguese', public.f_unaccent(cs.title||' '||cs.justification)) @@ tsq.query
  union all
  select 'comment', c.id, left(c.content, 80), left(c.content, 160), t.project_id, t.document_id, c.created_at
    from comments c join comment_threads t on t.id = c.thread_id, tsq
    where to_tsvector('portuguese', public.f_unaccent(c.content)) @@ tsq.query
  union all
  select 'decision', dc.id, left(dc.decision_text, 80), left(dc.reason, 160), dc.project_id, dc.document_id, dc.created_at
    from decisions dc, tsq
    where to_tsvector('portuguese', public.f_unaccent(dc.decision_text||' '||dc.reason)) @@ tsq.query
  union all
  select 'task', tk.id, tk.title, left(tk.description, 160), tk.project_id, tk.document_id, tk.created_at
    from tasks tk, tsq
    where to_tsvector('portuguese', public.f_unaccent(tk.title||' '||tk.description)) @@ tsq.query
  limit 100;
$$;

drop index if exists public.document_nodes_fts;
create index document_nodes_fts on public.document_nodes
  using gin (to_tsvector('portuguese', public.f_unaccent(text_plain)));
create index if not exists projects_fts on public.projects
  using gin (to_tsvector('portuguese', public.f_unaccent(name||' '||description||' '||objective||' '||array_to_string(tags,' '))));
create index if not exists documents_title_fts on public.documents
  using gin (to_tsvector('portuguese', public.f_unaccent(title)));
create index if not exists change_sets_fts on public.change_sets
  using gin (to_tsvector('portuguese', public.f_unaccent(title||' '||justification)));
create index if not exists comments_fts on public.comments
  using gin (to_tsvector('portuguese', public.f_unaccent(content)));
create index if not exists decisions_fts on public.decisions
  using gin (to_tsvector('portuguese', public.f_unaccent(decision_text||' '||reason)));
create index if not exists tasks_fts on public.tasks
  using gin (to_tsvector('portuguese', public.f_unaccent(title||' '||description)));

-- ===== 7. Realtime em notifications (badge instantâneo, sem polling) =====
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ===== 8. Fotos de perfil: bucket 'avatars' (público para leitura) =====
-- Upload restrito ao próprio usuário, arquivo único <uid>.jpg, limite 256 KB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars','avatars', true, 262144, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 262144, allowed_mime_types = array['image/jpeg'];

drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists avatars_update on storage.objects;
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg')
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
