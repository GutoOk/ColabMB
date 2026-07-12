-- ColabMB — Migration 10: permissões por texto, moderação, rejeição-como-comentário,
-- edição de comentários/sugestões e revisões por bloco.

-- ===== 1. Helpers de autorização (nível) e permissão por texto =====
create or replace function public.level_ok(pid uuid, lvl text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r public.project_role;
begin
  if lvl is null or lvl = '' or lvl = 'inherit' then return true; end if;
  if lvl = 'nobody' then return false; end if;
  if lvl = 'all_associates' then return public.can_view_project(pid); end if;
  r := public.user_role(pid);
  if r is null then return false; end if;
  return case lvl
    when 'all_participants' then true
    when 'collaborators' then r in ('owner','steward','editor','reviewer','collaborator')
    when 'reviewers' then r in ('owner','steward','reviewer')
    when 'editors' then r in ('owner','steward','editor')
    when 'stewards' then r in ('owner','steward')
    when 'owner' then r = 'owner'
    else false end;
end $$;

create or replace function public.has_capability(pid uuid, cap text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  return public.level_ok(pid, public.cap_level(pid, cap));
end $$;

-- Permissão efetiva no texto: precisa passar no projeto E na restrição própria do texto
-- (a restrição do texto só pode restringir mais, nunca ampliar).
create or replace function public.doc_cap_ok(did uuid, cap text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare pid uuid; ovr text;
begin
  select project_id, rules->'caps'->>cap into pid, ovr from documents where id = did;
  if pid is null then return false; end if;
  if not public.has_capability(pid, cap) then return false; end if;
  if ovr is null then return true; end if;
  return public.level_ok(pid, ovr);
end $$;

grant execute on function public.level_ok(uuid, text) to authenticated;
grant execute on function public.doc_cap_ok(uuid, text) to authenticated;

-- ===== 2. Colunas novas =====
alter table public.comment_threads add column if not exists highlighted boolean not null default false;
alter table public.change_sets add column if not exists edited_at timestamptz;

-- ===== 3. Revisões de conteúdo por bloco (para marcar comentários desatualizados no feed) =====
create or replace function public.node_content_revs(p_document_id uuid)
returns table (node_id uuid, last_rev int)
language sql stable security definer set search_path = public as $$
  select o.node_id, max(r.seq)
  from document_operations o
  join document_revisions r on r.id = o.revision_id
  where o.document_id = p_document_id
    and o.op_type in ('update_content','insert_block','restore_block')
    and o.node_id is not null
  group by o.node_id;
$$;
grant execute on function public.node_content_revs(uuid) to authenticated;

-- ===== 4. save_document: checagem de edição também no nível do texto =====
create or replace function public.save_document(p_document_id uuid, p_blocks jsonb)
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
        update change_sets cs set status = 'in_conflict', updated_at = now()
        from change_set_items i
        where i.change_set_id = cs.id and i.target_node_id = bid and i.status = 'proposed'
          and cs.status in ('open','in_review','changes_requested','approved')
          and i.original_content is distinct from blk->'content';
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

-- ===== 5. RLS: sugerir/comentar respeitam a permissão do TEXTO =====
drop policy if exists cs_insert on public.change_sets;
create policy cs_insert on public.change_sets for insert to authenticated
  with check (public.doc_cap_ok(document_id,'suggest') and author_id = auth.uid()
              and public.suggestions_open(project_id));

drop policy if exists threads_insert on public.comment_threads;
create policy threads_insert on public.comment_threads for insert to authenticated
  with check (created_by = auth.uid() and public.comments_open(project_id)
              and (
                (document_id is not null and public.doc_cap_ok(document_id,'comment'))
                or (document_id is null and public.has_capability(project_id,'comment'))
              )
              and (document_id is null or public.can_view_document(document_id)));

drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid()
              and exists (select 1 from comment_threads t where t.id = thread_id
                          and t.status in ('open','reopened')
                          and public.comments_open(t.project_id)
                          and (
                            (t.document_id is not null and public.doc_cap_ok(t.document_id,'comment'))
                            or (t.document_id is null and public.has_capability(t.project_id,'comment'))
                          )));

-- ===== 6. Moderação: responsáveis podem remover comentários e encerrar threads =====
drop policy if exists comments_moderate on public.comments;
create policy comments_moderate on public.comments for update to authenticated
  using (exists (select 1 from comment_threads t where t.id = thread_id
                 and public.user_role(t.project_id) in ('owner','steward')));

-- ===== 7. Recusa de sugestão: justificativa opcional vira comentário destacado =====
create or replace function public.change_set_action(p_cs_id uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cs record; tid uuid;
begin
  select * into cs from change_sets where id = p_cs_id;
  if cs.id is null then raise exception 'Sugestão não encontrada'; end if;
  if p_action = 'submit' then
    if cs.author_id <> auth.uid() then raise exception 'Apenas o autor'; end if;
    update change_sets set status='open', updated_at=now() where id = p_cs_id and status = 'draft';
  elsif p_action = 'withdraw' then
    if cs.author_id <> auth.uid() then raise exception 'Apenas o autor'; end if;
    update change_sets set status='withdrawn', closed_at=now(), updated_at=now() where id = p_cs_id;
  elsif p_action = 'reject' then
    if not has_capability(cs.project_id,'merge') then raise exception 'Sem permissão'; end if;
    update change_sets set status='rejected', closed_at=now(), updated_at=now() where id = p_cs_id;
    perform log_audit('change_set_rejected', cs.project_id, cs.document_id, 'change_set', p_cs_id::text, null, null, p_reason);
    if coalesce(p_reason,'') <> '' then
      insert into comment_threads (project_id, document_id, change_set_id, kind, scope, highlighted, created_by)
      values (cs.project_id, cs.document_id, p_cs_id, 'comment', 'change_set', true, auth.uid())
      returning id into tid;
      insert into comments (thread_id, author_id, content) values (tid, auth.uid(), p_reason);
    end if;
    perform notify_user(cs.author_id, 'change_set_rejected',
      jsonb_build_object('title','Sugestão recusada','body',coalesce(p_reason,'')),
      jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',p_cs_id));
    perform log_activity(cs.project_id, cs.document_id, 'change_set_rejected', jsonb_build_object('reason',p_reason));
  elsif p_action = 'mark_obsolete' then
    if cs.author_id <> auth.uid() and not has_capability(cs.project_id,'merge') then raise exception 'Sem permissão'; end if;
    update change_sets set status='obsolete', closed_at=now(), updated_at=now() where id = p_cs_id;
  elsif p_action = 'reopen' then
    if not has_capability(cs.project_id,'merge') and cs.author_id <> auth.uid() then raise exception 'Sem permissão'; end if;
    update change_sets set status='open', closed_at=null, updated_at=now() where id = p_cs_id
      and status in ('rejected','obsolete','withdrawn','in_conflict');
  else
    raise exception 'Ação desconhecida: %', p_action;
  end if;
end $$;

grant execute on function public.save_document(uuid, jsonb) to authenticated;
grant execute on function public.change_set_action(uuid, text, text) to authenticated;
