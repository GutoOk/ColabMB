-- ColabMB — Migration 16: bloqueio entre usuários
-- Idempotente: pode ser colada no SQL Editor ou aplicada via CLI.
--
-- Semântica (pedido de 2026-07-12):
--   * Bloqueio é MÚTUO para conteúdo social: nenhum dos dois vê chat/comentários/
--     sugestões do outro, nem troca mensagens privadas, nem recebe @menção do outro.
--   * Projetos continuam visíveis: ambos veem projetos um do outro, participação
--     (dono/colaborador) e podem colaborar no texto normalmente.
--   * O conteúdo NÃO é apagado: continua existindo e visível para terceiros.

-- ===== 1. Tabela =====
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;
-- cada pessoa vê e gerencia apenas a própria lista (quem foi bloqueado não fica sabendo)
drop policy if exists ub_select on public.user_blocks;
create policy ub_select on public.user_blocks for select to authenticated
  using (blocker_id = auth.uid());
drop policy if exists ub_insert on public.user_blocks;
create policy ub_insert on public.user_blocks for insert to authenticated
  with check (blocker_id = auth.uid() and blocked_id <> auth.uid());
drop policy if exists ub_delete on public.user_blocks;
create policy ub_delete on public.user_blocks for delete to authenticated
  using (blocker_id = auth.uid());

-- ===== 2. Funções =====
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_blocks ub
    where (ub.blocker_id = a and ub.blocked_id = b)
       or (ub.blocker_id = b and ub.blocked_id = a)
  );
$$;
revoke execute on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

-- "há bloqueio entre mim e esta pessoa?" (em qualquer direção)
create or replace function public.is_blocked_pair(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.blocked_between(auth.uid(), other);
$$;
revoke execute on function public.is_blocked_pair(uuid) from public, anon;
grant execute on function public.is_blocked_pair(uuid) to authenticated;

-- ===== 3. RLS: conteúdo social invisível entre o par bloqueado =====
-- Comentários (chat de projeto, texto, sugestões e tarefas)
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
  using (not public.is_blocked_pair(author_id)
         and exists (select 1 from comment_threads t where t.id = thread_id
                     and public.can_view_project(t.project_id)
                     and (t.document_id is null or public.can_view_document(t.document_id))));

-- Conversas iniciadas pela pessoa bloqueada somem por inteiro para o par
drop policy if exists threads_select on public.comment_threads;
create policy threads_select on public.comment_threads for select to authenticated
  using (not public.is_blocked_pair(created_by)
         and public.can_view_project(project_id)
         and (document_id is null or public.can_view_document(document_id)));

-- Sugestões
drop policy if exists cs_select on public.change_sets;
create policy cs_select on public.change_sets for select to authenticated
  using (not public.is_blocked_pair(author_id)
         and public.can_view_document(document_id)
         and (status <> 'draft' or author_id = auth.uid()));
-- (change_set_items/reviews herdam: as policies deles consultam change_sets)

-- Mensagens privadas: nem histórico, nem envio
drop policy if exists dm_select on public.direct_messages;
create policy dm_select on public.direct_messages for select to authenticated
  using ((sender_id = auth.uid() or recipient_id = auth.uid())
         and not public.is_blocked_pair(
               case when sender_id = auth.uid() then recipient_id else sender_id end));
drop policy if exists dm_insert on public.direct_messages;
create policy dm_insert on public.direct_messages for insert to authenticated
  with check (sender_id = auth.uid() and not public.is_blocked_pair(recipient_id));

-- ===== 4. Lista de conversas ignora pares bloqueados =====
create or replace function public.dm_conversations()
returns table (peer_id uuid, peer_name text, peer_photo text, last_content text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  with mine as (
    select case when sender_id = auth.uid() then recipient_id else sender_id end as peer,
           content, created_at,
           (recipient_id = auth.uid() and read_at is null)::int as is_unread
    from direct_messages
    where sender_id = auth.uid() or recipient_id = auth.uid()
  ), agg as (
    select peer, max(created_at) as last_at, sum(is_unread) as unread
    from mine group by peer
  )
  select a.peer, p.display_name, p.photo_url,
         (select m.content from mine m where m.peer = a.peer order by m.created_at desc limit 1),
         a.last_at, a.unread
  from agg a join profiles p on p.id = a.peer
  where not public.blocked_between(auth.uid(), a.peer)
  order by a.last_at desc;
$$;
revoke execute on function public.dm_conversations() from public, anon;
grant execute on function public.dm_conversations() to authenticated;

-- ===== 5. Notificações e @menções respeitam o bloqueio =====
create or replace function public.notify_user(p_user uuid, p_event text, p_payload jsonb, p_deep_link jsonb)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, event_type, subject, payload)
  select p_user, p_event, coalesce(p_deep_link,'{}'), coalesce(p_payload,'{}')
  where p_user is not null and p_user <> auth.uid()
    and not public.blocked_between(p_user, auth.uid());
$$;
revoke execute on function public.notify_user(uuid, text, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.notify_cs_author(p_user uuid, p_event text, p_payload jsonb, p_deep jsonb, p_group text)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, event_type, subject, payload, group_key)
  select p_user, p_event, coalesce(p_deep,'{}'), coalesce(p_payload,'{}'), p_group
  where p_user is not null and p_user <> auth.uid()
    and not public.blocked_between(p_user, auth.uid());
$$;
revoke execute on function public.notify_cs_author(uuid, text, jsonb, jsonb, text) from public, anon, authenticated;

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
      if uid <> p_author and not blocked_between(uid, p_author) then
        insert into notifications (user_id, event_type, subject, group_key, payload)
        values (uid, 'mention',
          jsonb_build_object('project_id',p_project,'document_id',p_document,'change_set_id',p_change_set,'task_id',p_task),
          null, jsonb_build_object('title','Você foi mencionado','body',left(p_content,140)));
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public.notify_mentions(uuid, uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
