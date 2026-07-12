-- ColabMB — Migration 4: RLS (funções de autorização + políticas)
-- Fonte de verdade: docs/permissions.md. Negação por padrão; o banco é a última linha de defesa.

-- ===== Funções de autorização (SECURITY DEFINER: fonte única de decisão) =====

-- Papel efetivo do usuário no projeto (direto ou via grupo); null = não participante
create or replace function public.user_role(pid uuid)
returns public.project_role language sql stable security definer set search_path = public as $$
  select role from (
    select 'owner'::public.project_role as role, 0 as ord
      from projects p where p.id = pid and p.owner_id = auth.uid()
    union all
    select pm.role, array_position(array['owner','steward','editor','reviewer','collaborator','reader'], pm.role::text)
      from project_members pm
      where pm.project_id = pid and pm.status = 'active'
        and (pm.user_id = auth.uid()
             or pm.group_id in (select gm.group_id from group_members gm where gm.user_id = auth.uid()))
  ) r order by ord limit 1;
$$;

create or replace function public.can_view_project(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from projects p
    where p.id = pid
      and (
        p.visibility = 'internal_public'
        or public.user_role(pid) is not null
        or (p.visibility = 'shared' and exists (
          select 1 from project_shares s
          where s.project_id = pid
            and (s.user_id = auth.uid()
                 or s.group_id in (select gm.group_id from group_members gm where gm.user_id = auth.uid()))
        ))
      )
  );
$$;

-- Nível exigido para uma capacidade: matriz do contrato com defaults (docs/permissions.md §5)
create or replace function public.cap_level(pid uuid, cap text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.capability_matrix->>cap from project_settings s where s.project_id = pid),
    case cap
      when 'comment' then 'collaborators'
      when 'react' then 'collaborators'
      when 'suggest' then 'collaborators'
      when 'workspace' then 'editors'
      when 'edit' then 'editors'
      when 'review' then 'reviewers'
      when 'merge' then 'stewards'
      when 'publish' then 'owner'
      when 'manage_rules' then 'owner'
      when 'invite' then 'stewards'
      else 'nobody'
    end);
$$;

create or replace function public.has_capability(pid uuid, cap text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare lvl text; r public.project_role;
begin
  if auth.uid() is null then return false; end if;
  lvl := public.cap_level(pid, cap);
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

-- Visão de documento: projeto + regra própria mais restritiva (docs/permissions.md §6)
create or replace function public.can_view_document(did uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare d record; r public.project_role; lvl text;
begin
  select project_id, rules into d from documents where id = did;
  if d.project_id is null then return false; end if;
  if not public.can_view_project(d.project_id) then return false; end if;
  lvl := d.rules->>'restrict_view_to';
  if lvl is null then return true; end if;
  r := public.user_role(d.project_id);
  if r is null then return false; end if;
  return case lvl
    when 'all_participants' then true
    when 'collaborators' then r in ('owner','steward','editor','reviewer','collaborator')
    when 'reviewers' then r in ('owner','steward','reviewer')
    when 'editors' then r in ('owner','steward','editor')
    when 'stewards' then r in ('owner','steward')
    when 'owner' then r = 'owner'
    else true end;
end $$;

create or replace function public.doc_project(did uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select project_id from documents where id = did;
$$;

-- Prazos do contrato (docs/workflow-rules.md §3)
create or replace function public.suggestions_open(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.suggestions_deadline is null or now() <= s.suggestions_deadline
                   from project_settings s where s.project_id = pid), true);
$$;

create or replace function public.comments_open(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.comments_deadline is null or now() <= s.comments_deadline
                   from project_settings s where s.project_id = pid), true);
$$;

-- ===== Habilitar RLS em todas as tabelas =====
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_settings enable row level security;
alter table public.project_members enable row level security;
alter table public.project_shares enable row level security;
alter table public.project_guides enable row level security;
alter table public.project_activity enable row level security;
alter table public.audit_logs enable row level security;
alter table public.documents enable row level security;
alter table public.document_nodes enable row level security;
alter table public.document_revisions enable row level security;
alter table public.document_operations enable row level security;
alter table public.document_snapshots enable row level security;
alter table public.published_versions enable row level security;
alter table public.document_references enable row level security;
alter table public.document_attachments enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.exports enable row level security;
alter table public.change_sets enable row level security;
alter table public.change_set_items enable row level security;
alter table public.change_set_reviews enable row level security;
alter table public.merge_conflicts enable row level security;
alter table public.merge_resolutions enable row level security;
alter table public.comment_threads enable row level security;
alter table public.comments enable row level security;
alter table public.comment_anchors enable row level security;
alter table public.annotations enable row level security;
alter table public.highlights enable row level security;
alter table public.tasks enable row level security;
alter table public.decisions enable row level security;
alter table public.reactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.notifications enable row level security;

-- ===== Políticas =====
-- Identidade
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid());

create policy groups_select on public.groups for select to authenticated using (true);
create policy group_members_select on public.group_members for select to authenticated using (true);

-- Projetos
create policy projects_select on public.projects for select to authenticated
  using (public.can_view_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check (owner_id = auth.uid());
create policy projects_update on public.projects for update to authenticated
  using (owner_id = auth.uid() or public.has_capability(id,'manage_rules'));

create policy settings_select on public.project_settings for select to authenticated
  using (public.can_view_project(project_id));
create policy settings_insert on public.project_settings for insert to authenticated
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));
create policy settings_update on public.project_settings for update to authenticated
  using (public.has_capability(project_id,'manage_rules'));

create policy members_select on public.project_members for select to authenticated
  using (public.can_view_project(project_id));
create policy members_insert on public.project_members for insert to authenticated
  with check (public.has_capability(project_id,'invite'));
create policy members_update on public.project_members for update to authenticated
  using (public.has_capability(project_id,'invite'));

create policy shares_select on public.project_shares for select to authenticated
  using (public.can_view_project(project_id));
create policy shares_write on public.project_shares for insert to authenticated
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));
create policy shares_delete on public.project_shares for delete to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

create policy guides_select on public.project_guides for select to authenticated
  using (public.can_view_project(project_id));
create policy guides_insert on public.project_guides for insert to authenticated
  with check (public.has_capability(project_id,'manage_rules') or public.user_role(project_id) in ('owner','steward'));
create policy guides_update on public.project_guides for update to authenticated
  using (public.has_capability(project_id,'manage_rules') or public.user_role(project_id) in ('owner','steward'));

create policy activity_select on public.project_activity for select to authenticated
  using (public.can_view_project(project_id)
         and (document_id is null or public.can_view_document(document_id)));

create policy audit_select on public.audit_logs for select to authenticated
  using (project_id is not null and public.user_role(project_id) in ('owner','steward'));

-- Documentos (escrita de conteúdo APENAS via RPCs security definer)
create policy documents_select on public.documents for select to authenticated
  using (public.can_view_document(id));
create policy documents_insert on public.documents for insert to authenticated
  with check (public.has_capability(project_id,'edit') and created_by = auth.uid());
create policy documents_update on public.documents for update to authenticated
  using (public.user_role(project_id) in ('owner','steward'));

create policy nodes_select on public.document_nodes for select to authenticated
  using (public.can_view_document(document_id));
create policy revisions_select on public.document_revisions for select to authenticated
  using (public.can_view_document(document_id));
create policy operations_select on public.document_operations for select to authenticated
  using (public.can_view_document(document_id));
create policy snapshots_select on public.document_snapshots for select to authenticated
  using (public.can_view_document(document_id));
create policy published_select on public.published_versions for select to authenticated
  using (public.can_view_document(document_id));

create policy refs_select on public.document_references for select to authenticated
  using (public.can_view_document(source_document_id));
create policy refs_insert on public.document_references for insert to authenticated
  with check (public.has_capability(public.doc_project(source_document_id),'edit')
              and public.can_view_document(target_document_id) and created_by = auth.uid());

create policy attachments_select on public.document_attachments for select to authenticated
  using (public.can_view_document(document_id));
create policy attachments_insert on public.document_attachments for insert to authenticated
  with check (public.has_capability(public.doc_project(document_id),'edit') and uploaded_by = auth.uid());

-- Versões de trabalho
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.can_view_document(document_id));
create policy workspaces_insert on public.workspaces for insert to authenticated
  with check (public.has_capability(public.doc_project(document_id),'workspace') and created_by = auth.uid());
create policy workspaces_update on public.workspaces for update to authenticated
  using (created_by = auth.uid()
         or exists (select 1 from workspace_members wm where wm.workspace_id = id and wm.user_id = auth.uid())
         or public.user_role(public.doc_project(document_id)) in ('owner','steward'));

create policy wm_select on public.workspace_members for select to authenticated
  using (exists (select 1 from workspaces w where w.id = workspace_id and public.can_view_document(w.document_id)));
create policy wm_insert on public.workspace_members for insert to authenticated
  with check (exists (select 1 from workspaces w where w.id = workspace_id
              and (w.created_by = auth.uid() or public.user_role(public.doc_project(w.document_id)) in ('owner','steward'))));

create policy exports_select on public.exports for select to authenticated
  using (user_id = auth.uid() or public.user_role(public.doc_project(document_id)) in ('owner','steward'));
create policy exports_insert on public.exports for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_document(document_id));

-- Sugestões: nunca alteram o texto principal; rascunho visível só ao autor
create policy cs_select on public.change_sets for select to authenticated
  using (public.can_view_document(document_id) and (status <> 'draft' or author_id = auth.uid()));
create policy cs_insert on public.change_sets for insert to authenticated
  with check (public.has_capability(project_id,'suggest') and author_id = auth.uid()
              and public.suggestions_open(project_id));
create policy cs_update_author on public.change_sets for update to authenticated
  using (author_id = auth.uid() and status in ('draft','open','changes_requested'));

create policy csi_select on public.change_set_items for select to authenticated
  using (exists (select 1 from change_sets cs where cs.id = change_set_id
                 and public.can_view_document(cs.document_id)
                 and (cs.status <> 'draft' or cs.author_id = auth.uid())));
create policy csi_insert on public.change_set_items for insert to authenticated
  with check (exists (select 1 from change_sets cs where cs.id = change_set_id
                      and cs.author_id = auth.uid() and cs.status in ('draft','open','changes_requested')));
create policy csi_update_author on public.change_set_items for update to authenticated
  using (exists (select 1 from change_sets cs where cs.id = change_set_id
                 and cs.author_id = auth.uid() and cs.status in ('draft','open','changes_requested')));

-- Revisões de sugestão: autoaprovação vedada (D-107)
create policy csr_select on public.change_set_reviews for select to authenticated
  using (exists (select 1 from change_sets cs where cs.id = change_set_id and public.can_view_document(cs.document_id)));
create policy csr_insert on public.change_set_reviews for insert to authenticated
  with check (reviewer_id = auth.uid()
              and exists (select 1 from change_sets cs where cs.id = change_set_id
                          and cs.author_id <> auth.uid()
                          and public.has_capability(cs.project_id,'review')));

create policy conflicts_select on public.merge_conflicts for select to authenticated
  using (exists (select 1 from change_sets cs where cs.id = change_set_id and public.can_view_document(cs.document_id)));
create policy resolutions_select on public.merge_resolutions for select to authenticated
  using (exists (select 1 from merge_conflicts c join change_sets cs on cs.id = c.change_set_id
                 where c.id = conflict_id and public.can_view_document(cs.document_id)));

-- Comentários
create policy threads_select on public.comment_threads for select to authenticated
  using (public.can_view_project(project_id) and (document_id is null or public.can_view_document(document_id)));
create policy threads_insert on public.comment_threads for insert to authenticated
  with check (public.has_capability(project_id,'comment') and created_by = auth.uid()
              and public.comments_open(project_id)
              and (document_id is null or public.can_view_document(document_id)));
create policy threads_update on public.comment_threads for update to authenticated
  using (created_by = auth.uid()
         or public.has_capability(project_id,'comment') and status in ('open','reopened','resolved')
         or public.user_role(project_id) in ('owner','steward'));

create policy comments_select on public.comments for select to authenticated
  using (exists (select 1 from comment_threads t where t.id = thread_id
                 and public.can_view_project(t.project_id)
                 and (t.document_id is null or public.can_view_document(t.document_id))));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid()
              and exists (select 1 from comment_threads t where t.id = thread_id
                          and t.status in ('open','reopened')
                          and public.has_capability(t.project_id,'comment')
                          and public.comments_open(t.project_id)));
create policy comments_update on public.comments for update to authenticated
  using (author_id = auth.uid());

create policy anchors_select on public.comment_anchors for select to authenticated
  using (exists (select 1 from comment_threads t where t.id = thread_id
                 and (t.document_id is null or public.can_view_document(t.document_id))));
create policy anchors_insert on public.comment_anchors for insert to authenticated
  with check (exists (select 1 from comment_threads t where t.id = thread_id and t.created_by = auth.uid()));
create policy anchors_update on public.comment_anchors for update to authenticated
  using (exists (select 1 from comment_threads t where t.id = thread_id
                 and (t.created_by = auth.uid() or public.user_role(t.project_id) in ('owner','steward'))));

create policy annotations_select on public.annotations for select to authenticated
  using (public.can_view_document(document_id));
create policy annotations_insert on public.annotations for insert to authenticated
  with check (public.has_capability(project_id,'comment') and author_id = auth.uid());
create policy annotations_update on public.annotations for update to authenticated
  using (author_id = auth.uid());

create policy highlights_select on public.highlights for select to authenticated
  using (public.can_view_document(document_id));
create policy highlights_insert on public.highlights for insert to authenticated
  with check (public.has_capability(project_id,'comment') and author_id = auth.uid());
create policy highlights_update on public.highlights for update to authenticated
  using (author_id = auth.uid());

-- Tarefas e decisões
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_project(project_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.has_capability(project_id,'comment') and created_by = auth.uid());
create policy tasks_update on public.tasks for update to authenticated
  using (created_by = auth.uid() or assignee_user_id = auth.uid()
         or public.user_role(project_id) in ('owner','steward'));

create policy decisions_select on public.decisions for select to authenticated
  using (public.can_view_project(project_id));
create policy decisions_insert on public.decisions for insert to authenticated
  with check (public.has_capability(project_id,'merge') and recorded_by = auth.uid());

-- Reações: identificadas, uma por pessoa por item, alterável
create policy reactions_select on public.reactions for select to authenticated
  using (public.can_view_project(project_id));
create policy reactions_insert on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and public.has_capability(project_id,'react'));
create policy reactions_update on public.reactions for update to authenticated
  using (user_id = auth.uid());
create policy reactions_delete on public.reactions for delete to authenticated
  using (user_id = auth.uid());

-- Assinaturas e notificações (sempre do próprio usuário)
create policy subs_select on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy subs_insert on public.subscriptions for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_project(project_id));
create policy subs_update on public.subscriptions for update to authenticated using (user_id = auth.uid());
create policy subs_delete on public.subscriptions for delete to authenticated using (user_id = auth.uid());

create policy notif_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on public.notifications for update to authenticated using (user_id = auth.uid());
