-- ColabMB — Migration 12: prazos de documento, tarefas com chat/visibilidade,
-- pastas (projetos e documentos) e notificações mínimas.

-- ===== 1. Prazos e pastas de documento =====
alter table public.documents add column if not exists deadline date;
alter table public.documents add column if not exists folder_id uuid;

create table if not exists public.document_folders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'documents_folder_fk') then
    alter table public.documents add constraint documents_folder_fk
      foreign key (folder_id) references public.document_folders(id) on delete set null;
  end if;
end $$;

-- ===== 2. Pastas de projeto por usuário =====
create table if not exists public.user_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.project_placements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  folder_id uuid references public.user_folders(id) on delete set null,
  primary key (user_id, project_id)
);

-- ===== 3. Tarefas: visibilidade, âncora, chat =====
alter table public.tasks add column if not exists public boolean not null default false;
alter table public.tasks add column if not exists node_id uuid;
alter table public.comment_threads add column if not exists task_id uuid references public.tasks(id) on delete cascade;

-- ===== 4. RLS das novas tabelas =====
alter table public.document_folders enable row level security;
alter table public.user_folders enable row level security;
alter table public.project_placements enable row level security;

create policy df_select on public.document_folders for select to authenticated
  using (public.can_view_project(project_id));
create policy df_write on public.document_folders for all to authenticated
  using (public.user_role(project_id) in ('owner','steward'))
  with check (public.user_role(project_id) in ('owner','steward'));

create policy uf_all on public.user_folders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pp_all on public.project_placements for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- documentos: mover para pasta é ato de dono/responsável (já coberto por documents_update)

-- tarefas: visíveis a participantes ou, se públicas, a qualquer associado
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_project(project_id) or (public = true and auth.uid() is not null));

-- threads de tarefa herdam a regra do projeto/documento
drop policy if exists threads_insert on public.comment_threads;
create policy threads_insert on public.comment_threads for insert to authenticated
  with check (created_by = auth.uid() and public.comments_open(project_id)
              and (
                (task_id is not null and exists (select 1 from tasks t where t.id = task_id and (public.can_view_project(t.project_id) or t.public)))
                or (task_id is null and document_id is not null and public.doc_cap_ok(document_id,'comment'))
                or (task_id is null and document_id is null and public.has_capability(project_id,'comment'))
              )
              and (document_id is null or public.can_view_document(document_id)));

-- ===== 5. Notificações mínimas =====
-- 5a. Menções @primeironome → notifica membros do projeto (individual)
create or replace function public.notify_mentions(p_project uuid, p_document uuid, p_change_set uuid, p_task uuid, p_content text, p_author uuid)
returns void language plpgsql security definer set search_path = public as $$
declare tok text; uid uuid;
begin
  for tok in select distinct m[1] from regexp_matches(coalesce(p_content,''), '@([[:alnum:]À-ÿ_]+)', 'g') as m loop
    for uid in
      select distinct u from (
        select coalesce(pm.user_id, gm.user_id) as u
          from project_members pm
          left join group_members gm on gm.group_id = pm.group_id
          where pm.project_id = p_project and pm.status = 'active'
        union select owner_id from projects where id = p_project
      ) x join profiles pr on pr.id = x.u
      where x.u is not null and lower(split_part(pr.display_name,' ',1)) = lower(tok)
    loop
      if uid <> p_author then
        insert into notifications (user_id, event_type, subject, group_key, payload)
        values (uid, 'mention',
          jsonb_build_object('project_id',p_project,'document_id',p_document,'change_set_id',p_change_set,'task_id',p_task),
          null, jsonb_build_object('title','Você foi mencionado','body',left(p_content,140)));
      end if;
    end loop;
  end loop;
end $$;

-- 5b. Comentário: NÃO notifica comentário comum. Notifica: resposta a sugestão (autor),
-- resposta a tarefa (responsável/criador) e @menções.
create or replace function public.trg_comment_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare t record; cs record; tk record;
begin
  select * into t from comment_threads where id = new.thread_id;
  -- assinatura do autor ao próprio contexto
  if t.change_set_id is not null then
    insert into subscriptions (user_id, subject_type, subject_id, project_id)
    values (new.author_id, 'change_set', t.change_set_id, t.project_id) on conflict do nothing;
    select * into cs from change_sets where id = t.change_set_id;
    if cs.author_id is not null and cs.author_id <> new.author_id then
      perform notify_user(cs.author_id, 'suggestion_replied',
        jsonb_build_object('title','Responderam sua sugestão','body',left(new.content,140)),
        jsonb_build_object('project_id',t.project_id,'document_id',t.document_id,'change_set_id',t.change_set_id));
    end if;
  elsif t.task_id is not null then
    select * into tk from tasks where id = t.task_id;
    if tk.created_by <> new.author_id then
      perform notify_user(tk.created_by, 'task_replied',
        jsonb_build_object('title','Responderam uma tarefa sua','body',left(new.content,140)),
        jsonb_build_object('project_id',t.project_id,'document_id',t.document_id,'task_id',t.task_id));
    end if;
    if tk.assignee_user_id is not null and tk.assignee_user_id <> new.author_id then
      perform notify_user(tk.assignee_user_id, 'task_replied',
        jsonb_build_object('title','Responderam uma tarefa','body',left(new.content,140)),
        jsonb_build_object('project_id',t.project_id,'document_id',t.document_id,'task_id',t.task_id));
    end if;
  end if;
  perform notify_mentions(t.project_id, t.document_id, t.change_set_id, t.task_id, new.content, new.author_id);
  return new;
end $$;

-- 5c. Sugestão aberta: notifica dono + responsáveis ("recebeu sugestão"), agrupado por documento
create or replace function public.trg_change_set_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into subscriptions (user_id, subject_type, subject_id, project_id)
  values (new.author_id, 'change_set', new.id, new.project_id) on conflict do nothing;
  if new.status = 'open' then
    insert into notifications (user_id, event_type, subject, group_key, payload)
    select distinct u, 'suggestion_received',
      jsonb_build_object('project_id',new.project_id,'document_id',new.document_id,'change_set_id',new.id),
      new.document_id::text, jsonb_build_object('title','Nova sugestão','body',new.justification)
    from (
      select owner_id as u from projects where id = new.project_id
      union
      select pm.user_id from project_members pm where pm.project_id = new.project_id and pm.status='active' and pm.role in ('steward')
    ) x where u is not null and u <> new.author_id;
    perform log_activity(new.project_id, new.document_id, 'change_set_opened', jsonb_build_object('id',new.id));
  end if;
  return new;
end $$;

-- 5d. change_set_integrated / rejected também agrupam por documento (group_key)
create or replace function public.notify_cs_author(p_user uuid, p_event text, p_payload jsonb, p_deep jsonb, p_group text)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, event_type, subject, payload, group_key)
  select p_user, p_event, coalesce(p_deep,'{}'), coalesce(p_payload,'{}'), p_group
  where p_user is not null and p_user <> auth.uid();
$$;

grant execute on function public.notify_mentions(uuid,uuid,uuid,uuid,text,uuid) to authenticated;
grant execute on function public.notify_cs_author(uuid,text,jsonb,jsonb,text) to authenticated;
