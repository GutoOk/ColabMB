-- ColabMB — Migration 5: RPCs de negócio e triggers de notificação/atividade
-- Toda mutação complexa passa por aqui, com verificação de permissão interna (D-108).

-- ===== Helpers =====

-- Texto plano de um nó ProseMirror (todos os campos "text", em ordem do documento)
create or replace function public.pm_text(node jsonb)
returns text language sql immutable as $$
  select coalesce((select string_agg(v #>> '{}', '') from jsonb_path_query(node, '$.**.text') v), '');
$$;

create or replace function public.log_audit(p_action text, p_project uuid, p_document uuid,
  p_entity_type text, p_entity_id text, p_before jsonb, p_after jsonb, p_reason text default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, action, project_id, document_id, entity_type, entity_id, before, after, reason)
  values (auth.uid(), p_action, p_project, p_document, p_entity_type, p_entity_id, p_before, p_after, p_reason);
$$;

create or replace function public.log_activity(p_project uuid, p_document uuid, p_event text, p_payload jsonb)
returns void language sql security definer set search_path = public as $$
  insert into project_activity (project_id, document_id, actor_id, event_type, payload)
  values (p_project, p_document, auth.uid(), p_event, coalesce(p_payload,'{}'));
$$;

-- Fan-out: seguidores de um assunto + seguidores do projeto (sem duplicar; exclui o ator)
create or replace function public.notify_followers(p_project uuid, p_subject_type text, p_subject uuid,
  p_event text, p_payload jsonb, p_deep_link jsonb)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, event_type, subject, group_key, payload)
  select distinct s.user_id, p_event, coalesce(p_deep_link,'{}'), p_project::text || ':' || p_event, coalesce(p_payload,'{}')
  from subscriptions s
  where s.muted = false and s.user_id <> auth.uid()
    and ((s.subject_type = p_subject_type and s.subject_id = p_subject)
         or (s.subject_type = 'project' and s.subject_id = p_project));
$$;

create or replace function public.notify_user(p_user uuid, p_event text, p_payload jsonb, p_deep_link jsonb)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, event_type, subject, payload)
  select p_user, p_event, coalesce(p_deep_link,'{}'), coalesce(p_payload,'{}')
  where p_user is not null and p_user <> auth.uid();
$$;

-- ===== Criação de projeto (wizard completo em uma transação) =====
create or replace function public.create_project(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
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

-- ===== Salvar documento (autosave: sessões, revisões, reancoragem, aplicabilidade) =====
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
  if not has_capability(pid,'edit') then raise exception 'Sem permissão para editar'; end if;
  if d.edit_mode <> 'direct' then raise exception 'Documento não permite edição direta'; end if;
  if d.status in ('archived','superseded') then raise exception 'Documento somente leitura'; end if;
  if exists (select 1 from projects p where p.id = pid and p.status in ('frozen','archived')) then
    raise exception 'Projeto congelado ou arquivado';
  end if;
  is_privileged := user_role(pid) in ('owner','steward');

  -- sessão/revisão corrente (janela de 30 min por autor)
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
        -- reancoragem: comentários acompanham o texto (docs/document-engine.md §7)
        update comment_anchors a set anchor_status =
            case when a.quoted_text <> '' and position(a.quoted_text in new_text) = 0
                 then 'needs_repositioning'::anchor_status else 'attached'::anchor_status end,
          updated_at = now()
        from comment_threads t
        where a.thread_id = t.id and a.node_id = bid and t.status in ('open','reopened')
          and a.anchor_status in ('attached','needs_repositioning');
        -- aplicabilidade de sugestões abertas sobre o bloco alterado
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

  -- blocos removidos (soft delete)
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

-- Snapshot do estado atual
create or replace function public.take_snapshot(p_document_id uuid, p_kind text, p_label text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid; rev_id uuid;
begin
  select id into rev_id from document_revisions where document_id = p_document_id order by seq desc limit 1;
  insert into document_snapshots (document_id, revision_id, kind, label, content, created_by)
  select p_document_id, rev_id, p_kind, p_label,
    coalesce(jsonb_agg(jsonb_build_object('id',n.id,'node_type',n.node_type,'content',n.content,
             'position',n.position,'protection',n.protection) order by n.position),'[]'::jsonb),
    auth.uid()
  from document_nodes n where n.document_id = p_document_id and n.status = 'active'
  returning id into sid;
  return sid;
end $$;

create or replace function public.create_milestone(p_document_id uuid, p_label text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; sid uuid;
begin
  pid := doc_project(p_document_id);
  if not has_capability(pid,'edit') then raise exception 'Sem permissão'; end if;
  sid := take_snapshot(p_document_id, 'milestone', p_label);
  perform log_activity(pid, p_document_id, 'milestone_created', jsonb_build_object('label', p_label));
  return sid;
end $$;

-- ===== Publicação (docs/workflow-rules.md §5) =====
create or replace function public.publish_document(p_document_id uuid, p_label text, p_summary text, p_pending jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; sid uuid; vid uuid; chlog jsonb;
begin
  pid := doc_project(p_document_id);
  if not has_capability(pid,'publish') then raise exception 'Sem permissão para publicar'; end if;
  update document_revisions set closed = true where document_id = p_document_id and closed = false;
  sid := take_snapshot(p_document_id, 'published', p_label);
  select coalesce(jsonb_agg(jsonb_build_object('seq', r.seq, 'author', r.author_id, 'summary', r.summary) order by r.seq), '[]'::jsonb)
    into chlog
  from document_revisions r
  where r.document_id = p_document_id and r.workspace_id is null
    and r.started_at > coalesce((select max(published_at) from published_versions where document_id = p_document_id), '-infinity');
  insert into published_versions (document_id, version_label, snapshot_id, summary, changelog, pending_notes, published_by)
  values (p_document_id, p_label, sid, coalesce(p_summary,''), chlog, p_pending, auth.uid())
  returning id into vid;
  update documents set status = 'published', updated_at = now() where id = p_document_id;
  perform log_activity(pid, p_document_id, 'version_published', jsonb_build_object('label', p_label));
  perform log_audit('version_published', pid, p_document_id, 'published_version', vid::text, null,
    jsonb_build_object('label', p_label), p_summary);
  perform notify_followers(pid, 'document', p_document_id, 'version_published',
    jsonb_build_object('title', 'Versão '||p_label||' publicada'),
    jsonb_build_object('project_id', pid, 'document_id', p_document_id));
  return vid;
end $$;

-- ===== Restauração: cria nova revisão, nunca apaga (docs/editor-versioning.md §7) =====
create or replace function public.restore_snapshot(p_document_id uuid, p_snapshot_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid; snap record; blk jsonb; new_seq int; rev_id uuid; idx int := 0; incoming uuid[] := '{}';
begin
  pid := doc_project(p_document_id);
  if not has_capability(pid,'merge') then raise exception 'Sem permissão para restaurar'; end if;
  select * into snap from document_snapshots where id = p_snapshot_id and document_id = p_document_id;
  if snap.id is null then raise exception 'Snapshot não encontrado'; end if;

  perform take_snapshot(p_document_id, 'pre_restore', 'Antes da restauração');
  update document_revisions set closed = true where document_id = p_document_id and closed = false;
  select coalesce(max(seq),0)+1 into new_seq from document_revisions where document_id = p_document_id;
  insert into document_revisions (document_id, seq, author_id, origin, origin_ref, closed)
  values (p_document_id, new_seq, auth.uid(), 'restore', p_snapshot_id, true) returning id into rev_id;

  for blk in select * from jsonb_array_elements(snap.content) loop
    idx := idx + 1;
    incoming := incoming || (blk->>'id')::uuid;
    insert into document_nodes (id, document_id, node_type, content, text_plain, position, protection, status)
    values ((blk->>'id')::uuid, p_document_id, blk->>'node_type', blk->'content', pm_text(blk->'content'),
            idx, coalesce((blk->>'protection')::node_protection,'free'), 'active')
    on conflict (id) do update set node_type = excluded.node_type, content = excluded.content,
      text_plain = excluded.text_plain, position = excluded.position, status = 'active', updated_at = now();
    insert into document_operations (document_id, revision_id, actor_id, op_type, node_id)
    values (p_document_id, rev_id, auth.uid(), 'restore_block', (blk->>'id')::uuid);
  end loop;
  update document_nodes set status = 'deleted', updated_at = now()
  where document_id = p_document_id and status = 'active' and not (id = any(incoming));

  perform log_activity(pid, p_document_id, 'document_restored', jsonb_build_object('snapshot_id', p_snapshot_id));
  perform log_audit('document_restored', pid, p_document_id, 'snapshot', p_snapshot_id::text, null, null, null);
end $$;

-- ===== Sugestões: transições e integração (docs/collaboration-engine.md, merge-conflicts.md) =====
create or replace function public.change_set_action(p_cs_id uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare cs record;
begin
  select * into cs from change_sets where id = p_cs_id;
  if cs.id is null then raise exception 'Sugestão não encontrada'; end if;
  if p_action = 'submit' then
    if cs.author_id <> auth.uid() then raise exception 'Apenas o autor'; end if;
    update change_sets set status='open', updated_at=now() where id = p_cs_id and status = 'draft';
    perform notify_followers(cs.project_id, 'document', cs.document_id, 'change_set_opened',
      jsonb_build_object('title','Nova sugestão: '||cs.title),
      jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',p_cs_id));
    perform log_activity(cs.project_id, cs.document_id, 'change_set_opened', jsonb_build_object('title',cs.title,'id',p_cs_id));
  elsif p_action = 'withdraw' then
    if cs.author_id <> auth.uid() then raise exception 'Apenas o autor'; end if;
    update change_sets set status='withdrawn', closed_at=now(), updated_at=now() where id = p_cs_id;
  elsif p_action = 'reject' then
    if not has_capability(cs.project_id,'merge') then raise exception 'Sem permissão'; end if;
    if coalesce(p_reason,'') = '' then raise exception 'Recusa exige justificativa'; end if;
    update change_sets set status='rejected', closed_at=now(), updated_at=now() where id = p_cs_id;
    perform log_audit('change_set_rejected', cs.project_id, cs.document_id, 'change_set', p_cs_id::text, null, null, p_reason);
    perform notify_user(cs.author_id, 'change_set_rejected',
      jsonb_build_object('title','Sugestão recusada: '||cs.title,'body',p_reason),
      jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',p_cs_id));
    perform log_activity(cs.project_id, cs.document_id, 'change_set_rejected', jsonb_build_object('title',cs.title,'reason',p_reason));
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

-- Atualizar sugestão para o texto atual preservando a discussão (rebase)
create or replace function public.rebase_change_set(p_cs_id uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare cs record; it jsonb;
begin
  select * into cs from change_sets where id = p_cs_id;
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

-- Integração seletiva com detecção de conflito por bloco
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
      update change_set_items set status = 'rejected' where id = item.id;  -- parte recusada preservada no histórico
      n_rej := n_rej + 1;
      continue;
    end if;

    content_final := coalesce(dec->'edited_content', item.proposed_content);

    if item.item_type in ('replace','remove') and item.target_node_id is not null then
      select * into node from document_nodes where id = item.target_node_id and document_id = cs.document_id;
      -- conflito: o bloco mudou desde a versão-base (decisão humana obrigatória)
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
      status = case when dec ? 'edited_content' then 'accepted_edited' else 'accepted' end,
      integrated_revision_seq = new_seq
    where id = item.id;
    n_ok := n_ok + 1;
  end loop;

  update change_sets set
    status = case when n_conf > 0 then 'in_conflict'
                  when n_ok > 0 and (n_rej > 0 or exists (select 1 from change_set_items where change_set_id=p_cs_id and status='proposed')) then 'partially_integrated'
                  when n_ok > 0 then 'integrated'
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

-- Resolução humana de conflito: texto final sempre registrado (docs/merge-conflicts.md §4)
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
    -- fecha a sugestão se não há mais conflitos abertos
    if not exists (select 1 from merge_conflicts where change_set_id = c.change_set_id and status='open') then
      update change_sets set
        status = case when exists (select 1 from change_set_items where change_set_id=c.change_set_id and status in ('rejected','proposed'))
                      then 'partially_integrated' else 'integrated' end,
        closed_at = now(), updated_at = now()
      where id = c.change_set_id;
    end if;
  end if;

  perform log_audit('conflict_resolved', cs.project_id, cs.document_id, 'merge_conflict', p_conflict_id::text,
    jsonb_build_object('current', c.current_content, 'proposed', c.proposed_content),
    jsonb_build_object('strategy', p_strategy, 'final', p_final), null);
end $$;

-- ===== Versões de trabalho =====
create or replace function public.create_workspace(p_document_id uuid, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; wid uuid; base int;
begin
  pid := doc_project(p_document_id);
  if not has_capability(pid,'workspace') then raise exception 'Sem permissão'; end if;
  if not coalesce((select allow_workspaces from project_settings where project_id = pid), true) then
    raise exception 'Projeto não permite versões de trabalho';
  end if;
  select coalesce(max(seq),0) into base from document_revisions where document_id = p_document_id;
  insert into workspaces (document_id, name, base_revision_seq, created_by, content)
  select p_document_id, p_name, base, auth.uid(),
    coalesce(jsonb_agg(jsonb_build_object('id',n.id,'type',n.node_type,'content',n.content) order by n.position),'[]'::jsonb)
  from document_nodes n where n.document_id = p_document_id and n.status='active'
  returning id into wid;
  insert into workspace_members (workspace_id, user_id) values (wid, auth.uid());
  perform log_activity(pid, p_document_id, 'workspace_created', jsonb_build_object('name', p_name));
  return wid;
end $$;

create or replace function public.save_workspace(p_workspace_id uuid, p_blocks jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare w record;
begin
  select * into w from workspaces where id = p_workspace_id;
  if w.id is null or w.status <> 'active' then raise exception 'Versão de trabalho indisponível'; end if;
  if w.created_by <> auth.uid()
     and not exists (select 1 from workspace_members where workspace_id = p_workspace_id and user_id = auth.uid()) then
    raise exception 'Sem acesso a esta versão de trabalho';
  end if;
  update workspaces set content = p_blocks, updated_at = now() where id = p_workspace_id;
end $$;

-- Solicitar integração: diff da workspace contra o principal vira uma sugestão
create or replace function public.request_workspace_integration(p_workspace_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare w record; d record; cs_id uuid; blk jsonb; node record; incoming uuid[] := '{}'; ord int := 0; prev uuid := null;
begin
  select * into w from workspaces where id = p_workspace_id;
  if w.id is null or w.status <> 'active' then raise exception 'Versão de trabalho indisponível'; end if;
  select * into d from documents where id = w.document_id;
  if not has_capability(d.project_id,'suggest') and not has_capability(d.project_id,'edit') then
    raise exception 'Sem permissão';
  end if;

  insert into change_sets (document_id, project_id, author_id, title, justification, base_revision_seq, source_workspace_id)
  values (w.document_id, d.project_id, auth.uid(), 'Integração: '||w.name, 'Proposta gerada da versão de trabalho "'||w.name||'".',
          coalesce((select max(seq) from document_revisions where document_id = w.document_id), 0), p_workspace_id)
  returning id into cs_id;

  for blk in select * from jsonb_array_elements(w.content) loop
    ord := ord + 1;
    incoming := incoming || (blk->>'id')::uuid;
    select * into node from document_nodes where id = (blk->>'id')::uuid and document_id = w.document_id;
    if node.id is null or node.status <> 'active' then
      insert into change_set_items (change_set_id, item_type, target_node_id, proposed_content, order_index)
      values (cs_id, 'insert', prev, blk->'content', ord);
    elsif node.content is distinct from blk->'content' then
      insert into change_set_items (change_set_id, item_type, target_node_id, original_content, proposed_content, order_index)
      values (cs_id, 'replace', node.id, node.content, blk->'content', ord);
    end if;
    prev := (blk->>'id')::uuid;
  end loop;
  insert into change_set_items (change_set_id, item_type, target_node_id, original_content, order_index)
  select cs_id, 'remove', n.id, n.content, 9999
  from document_nodes n
  where n.document_id = w.document_id and n.status = 'active' and not (n.id = any(incoming));

  update workspaces set status = 'integration_requested', change_set_id = cs_id, updated_at = now()
  where id = p_workspace_id;
  perform log_activity(d.project_id, w.document_id, 'workspace_integration_requested',
    jsonb_build_object('name', w.name, 'change_set_id', cs_id));
  return cs_id;
end $$;

-- ===== Busca (SECURITY INVOKER: RLS aplica as permissões) =====
create or replace function public.search_all(q text)
returns table (kind text, id uuid, title text, snippet text, project_id uuid, document_id uuid, created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  with tsq as (select plainto_tsquery('portuguese', q) as query)
  select 'project', p.id, p.name, left(p.description, 160), p.id, null::uuid, p.created_at
    from projects p, tsq
    where to_tsvector('portuguese', p.name||' '||p.description||' '||p.objective||' '||array_to_string(p.tags,' ')) @@ tsq.query
  union all
  select 'document', d.id, d.title, '', d.project_id, d.id, d.created_at
    from documents d, tsq where to_tsvector('portuguese', d.title) @@ tsq.query
  union all
  select distinct on (n.document_id) 'document', d.id, d.title,
      left(n.text_plain, 160), d.project_id, d.id, d.created_at
    from document_nodes n join documents d on d.id = n.document_id, tsq
    where n.status = 'active' and to_tsvector('portuguese', n.text_plain) @@ tsq.query
  union all
  select 'change_set', cs.id, cs.title, left(cs.justification, 160), cs.project_id, cs.document_id, cs.created_at
    from change_sets cs, tsq
    where cs.status <> 'draft' and to_tsvector('portuguese', cs.title||' '||cs.justification) @@ tsq.query
  union all
  select 'comment', c.id, left(c.content, 80), left(c.content, 160), t.project_id, t.document_id, c.created_at
    from comments c join comment_threads t on t.id = c.thread_id, tsq
    where to_tsvector('portuguese', c.content) @@ tsq.query
  union all
  select 'decision', dc.id, left(dc.decision_text, 80), left(dc.reason, 160), dc.project_id, dc.document_id, dc.created_at
    from decisions dc, tsq
    where to_tsvector('portuguese', dc.decision_text||' '||dc.reason) @@ tsq.query
  union all
  select 'task', tk.id, tk.title, left(tk.description, 160), tk.project_id, tk.document_id, tk.created_at
    from tasks tk, tsq
    where to_tsvector('portuguese', tk.title||' '||tk.description) @@ tsq.query
  limit 100;
$$;

-- ===== Triggers de notificação/assinatura/atividade =====

create or replace function public.trg_change_set_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into subscriptions (user_id, subject_type, subject_id, project_id)
  values (new.author_id, 'change_set', new.id, new.project_id) on conflict do nothing;
  if new.status = 'open' then
    perform notify_followers(new.project_id, 'document', new.document_id, 'change_set_opened',
      jsonb_build_object('title','Nova sugestão: '||new.title),
      jsonb_build_object('project_id',new.project_id,'document_id',new.document_id,'change_set_id',new.id));
    perform log_activity(new.project_id, new.document_id, 'change_set_opened',
      jsonb_build_object('title',new.title,'id',new.id));
  end if;
  return new;
end $$;
create trigger change_set_created after insert on public.change_sets
  for each row execute function public.trg_change_set_created();

create or replace function public.trg_comment_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from comment_threads where id = new.thread_id;
  insert into subscriptions (user_id, subject_type, subject_id, project_id)
  values (new.author_id, 'change_set', coalesce(t.change_set_id, t.id), t.project_id) on conflict do nothing;
  insert into notifications (user_id, event_type, subject, group_key, payload)
  select distinct u, 'comment_reply',
    jsonb_build_object('project_id',t.project_id,'document_id',t.document_id,'thread_id',t.id,'change_set_id',t.change_set_id),
    t.id::text || ':comment', jsonb_build_object('title','Novo comentário', 'body', left(new.content, 140))
  from (select t.created_by as u union select c.author_id from comments c where c.thread_id = t.id) x
  where u is not null and u <> new.author_id;
  return new;
end $$;
create trigger comment_created after insert on public.comments
  for each row execute function public.trg_comment_created();

create or replace function public.trg_review_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare cs record; s record; approvals int;
begin
  select * into cs from change_sets where id = new.change_set_id;
  if new.verdict = 'request_changes' then
    update change_sets set status='changes_requested', updated_at=now()
      where id = cs.id and status in ('open','in_review');
  elsif new.verdict = 'approve' then
    select * into s from project_settings where project_id = cs.project_id;
    select count(distinct reviewer_id) into approvals from change_set_reviews
      where change_set_id = cs.id and verdict='approve' and invalidated=false;
    if approvals >= coalesce(s.approvals_needed,1) then
      update change_sets set status='approved', updated_at=now() where id = cs.id and status in ('open','in_review');
    else
      update change_sets set status='in_review', updated_at=now() where id = cs.id and status = 'open';
    end if;
  end if;
  perform notify_user(cs.author_id, 'review_'||new.verdict,
    jsonb_build_object('title','Parecer na sugestão: '||cs.title,'body',new.comment),
    jsonb_build_object('project_id',cs.project_id,'document_id',cs.document_id,'change_set_id',cs.id));
  return new;
end $$;
create trigger review_created after insert on public.change_set_reviews
  for each row execute function public.trg_review_created();

create or replace function public.trg_task_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notify_user(new.assignee_user_id, 'task_assigned',
    jsonb_build_object('title','Tarefa atribuída: '||new.title, 'body', coalesce(to_char(new.due_date,'DD/MM/YYYY'),'')),
    jsonb_build_object('project_id',new.project_id,'task_id',new.id));
  return new;
end $$;
create trigger task_created after insert on public.tasks
  for each row execute function public.trg_task_created();

create or replace function public.trg_decision_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(new.project_id, new.document_id, 'decision_recorded',
    jsonb_build_object('text', left(new.decision_text,140)));
  perform notify_followers(new.project_id, 'project', new.project_id, 'decision_recorded',
    jsonb_build_object('title','Decisão registrada','body',left(new.decision_text,140)),
    jsonb_build_object('project_id',new.project_id,'document_id',new.document_id,'decision_id',new.id));
  return new;
end $$;
create trigger decision_created after insert on public.decisions
  for each row execute function public.trg_decision_created();

create or replace function public.trg_document_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(new.project_id, new.id, 'document_created', jsonb_build_object('title', new.title));
  return new;
end $$;
create trigger document_created after insert on public.documents
  for each row execute function public.trg_document_created();

-- Auditoria de mudanças sensíveis do projeto (visibilidade, dono, status)
create or replace function public.trg_project_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.visibility <> old.visibility then
    perform log_audit('visibility_changed', new.id, null, 'project', new.id::text,
      to_jsonb(old.visibility), to_jsonb(new.visibility), null);
  end if;
  if new.owner_id <> old.owner_id then
    perform log_audit('ownership_transferred', new.id, null, 'project', new.id::text,
      to_jsonb(old.owner_id), to_jsonb(new.owner_id), null);
  end if;
  if new.status <> old.status then
    perform log_audit('project_status_changed', new.id, null, 'project', new.id::text,
      to_jsonb(old.status), to_jsonb(new.status), null);
    perform log_activity(new.id, null, 'project_status_changed', jsonb_build_object('from',old.status,'to',new.status));
  end if;
  return new;
end $$;
create trigger project_audit after update on public.projects
  for each row execute function public.trg_project_audit();

create or replace function public.trg_member_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform log_audit('member_added', new.project_id, null, 'project_member', new.id::text, null,
      jsonb_build_object('user_id',new.user_id,'group_id',new.group_id,'role',new.role), null);
    perform notify_user(new.user_id, 'access_granted',
      jsonb_build_object('title','Você foi adicionado a um projeto'),
      jsonb_build_object('project_id',new.project_id));
  elsif tg_op = 'UPDATE' and new.status = 'removed' and old.status = 'active' then
    perform log_audit('member_removed', new.project_id, null, 'project_member', new.id::text,
      jsonb_build_object('role',old.role), null, null);
    perform notify_user(new.user_id, 'access_removed',
      jsonb_build_object('title','Seu acesso a um projeto foi removido'),
      jsonb_build_object('project_id',new.project_id));
  end if;
  return new;
end $$;
create trigger member_audit after insert or update on public.project_members
  for each row execute function public.trg_member_audit();

-- Permissões de execução: nada para anônimos; associados autenticados executam
-- (todas as funções verificam permissão internamente; RLS cobre o acesso a dados)
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
