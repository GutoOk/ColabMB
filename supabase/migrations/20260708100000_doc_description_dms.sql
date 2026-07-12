-- ColabMB — Migration 13: descrição do documento + mensagens privadas (DM)

-- ===== 1. Descrição breve do documento (aparece na tela do projeto) =====
alter table public.documents add column if not exists description text not null default '';

-- ===== 2. Mensagens privadas entre dois usuários =====
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id),
  recipient_id uuid not null references public.profiles(id),
  content text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists dm_inbox on public.direct_messages (recipient_id, read_at) where read_at is null;
create index if not exists dm_pair on public.direct_messages (sender_id, recipient_id, created_at desc);
create index if not exists dm_pair2 on public.direct_messages (recipient_id, sender_id, created_at desc);

alter table public.direct_messages enable row level security;

create policy dm_select on public.direct_messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy dm_insert on public.direct_messages for insert to authenticated
  with check (sender_id = auth.uid());
-- destinatário marca como lida (só read_at muda; guard por trigger)
create policy dm_update on public.direct_messages for update to authenticated
  using (recipient_id = auth.uid());

create or replace function public.dm_guard()
returns trigger language plpgsql as $$
begin
  if new.sender_id <> old.sender_id or new.recipient_id <> old.recipient_id
     or new.content <> old.content or new.created_at <> old.created_at then
    raise exception 'Mensagens são imutáveis (apenas leitura pode ser marcada)';
  end if;
  return new;
end $$;
drop trigger if exists dm_guard on public.direct_messages;
create trigger dm_guard before update on public.direct_messages
  for each row execute function public.dm_guard();

-- tempo real do chat
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'direct_messages'
  ) then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end $$;

-- lista de conversas do usuário (última mensagem + não lidas por pessoa)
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
  order by a.last_at desc;
$$;
grant execute on function public.dm_conversations() to authenticated;
