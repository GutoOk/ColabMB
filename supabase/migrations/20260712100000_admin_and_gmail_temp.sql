-- ColabMB — Migration 15: administrador geral + acesso temporário @gmail.com
-- Idempotente: pode ser colada no SQL Editor ou aplicada via CLI.
--
-- Conteúdo:
--   1. system_settings (chave/valor) com RLS restrita a admin
--   2. is_admin(): admin geral definido por e-mail (augusto.okada@mensa.org.br)
--   3. TEMPORÁRIO (gmail): trigger de domínio aceita @gmail.com enquanto
--      system_settings.gmail_signup_enabled = true  ← remover depois dos testes
--   4. admin_user_flags: banimento individual (não apaga dados; usa auth.users.banned_until)
--   5. RPCs de administração: listar usuários, banir/desbanir, ligar/desligar acesso
--      @gmail, atividades por usuário, estatísticas do sistema

-- ===== 1. Configurações do sistema =====
create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.system_settings enable row level security;

insert into public.system_settings (key, value) values
  ('admin_emails', '["augusto.okada@mensa.org.br"]'),
  ('gmail_signup_enabled', 'true'),   -- TEMPORÁRIO (gmail): novos cadastros @gmail.com
  ('gmail_access_enabled', 'true')    -- TEMPORÁRIO (gmail): login das contas @gmail.com
on conflict (key) do nothing;

-- ===== 2. Admin geral =====
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u
    join public.system_settings s on s.key = 'admin_emails'
    where u.id = auth.uid() and s.value ? lower(u.email)
  );
$$;
grant execute on function public.is_admin() to authenticated;

-- o app usa este nome para decidir se mostra o botão de ferramentas administrativas
create or replace function public.am_i_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin();
$$;
revoke execute on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

-- Uma sessão já aberta pode continuar válida até o JWT expirar. O frontend consulta
-- esta função ao carregar/renovar a sessão e encerra o acesso imediatamente.
create or replace function public.am_i_access_blocked()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and u.banned_until is not null and u.banned_until > now()
  );
$$;
revoke execute on function public.am_i_access_blocked() from public, anon;
grant execute on function public.am_i_access_blocked() to authenticated;

drop policy if exists settings_admin_select on public.system_settings;
create policy settings_admin_select on public.system_settings for select to authenticated
  using (public.is_admin());
-- escrita apenas via RPCs security definer

-- ===== 3. TEMPORÁRIO (gmail): domínio de cadastro =====
-- Para REMOVER o acesso @gmail.com depois dos testes, recrie esta função sem o
-- bloco marcado abaixo (ou aplique uma migration que restaure a versão da migration 14).
create or replace function public.enforce_mensa_domain()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and new.email ~* '@mensa\.org\.br$' then
    return new;
  end if;
  -- ===== TEMPORÁRIO (gmail) — início: remover este bloco após os testes =====
  if new.email is not null and new.email ~* '@gmail\.com$'
     and coalesce((select value = to_jsonb(true) from public.system_settings
                   where key = 'gmail_signup_enabled'), false) then
    return new;
  end if;
  -- ===== TEMPORÁRIO (gmail) — fim =====
  raise exception 'Cadastro permitido apenas para contas @mensa.org.br';
end $$;
drop trigger if exists enforce_mensa_domain on auth.users;
create trigger enforce_mensa_domain before insert on auth.users
  for each row execute function public.enforce_mensa_domain();
revoke execute on function public.enforce_mensa_domain() from public, anon, authenticated;

-- ===== 4. Banimento individual (dados preservados) =====
create table if not exists public.admin_user_flags (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  banned boolean not null default false,
  note text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.admin_user_flags enable row level security;
drop policy if exists auf_admin_select on public.admin_user_flags;
create policy auf_admin_select on public.admin_user_flags for select to authenticated
  using (public.is_admin());

-- Ban efetivo = flag individual OU (conta @gmail com acesso global desligado).
-- Implementado via auth.users.banned_until: bloqueia login e renovação de sessão
-- sem tocar em nenhum dado inserido pela pessoa.
create or replace function public.admin_apply_ban(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text; v_flag boolean; v_gmail_ok boolean; eff boolean;
begin
  select lower(email) into v_email from auth.users where id = p_user;
  if v_email is null then return; end if;
  select coalesce(banned, false) into v_flag from admin_user_flags where user_id = p_user;
  select coalesce((select value = to_jsonb(true) from system_settings
                   where key = 'gmail_access_enabled'), true) into v_gmail_ok;
  eff := coalesce(v_flag, false)
         or (v_email ~* '@gmail\.com$' and not v_gmail_ok);
  update auth.users
    set banned_until = case when eff then 'infinity'::timestamptz else null end
    where id = p_user;
end $$;
revoke execute on function public.admin_apply_ban(uuid) from public, anon, authenticated;

-- ===== 5. RPCs de administração =====

-- 5a. Listar usuários (com e-mail, situação e volumes de contribuição)
create or replace function public.admin_list_users(p_query text default null)
returns table (
  id uuid, email text, display_name text, mb_number text, photo_url text,
  created_at timestamptz, last_sign_in_at timestamptz,
  banned_flag boolean, banned_effective boolean, is_gmail boolean,
  projects_owned bigint, memberships bigint, comments_count bigint, suggestions_count bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  return query
  select u.id, u.email::text, p.display_name, p.mb_number, p.photo_url,
    u.created_at, u.last_sign_in_at,
    coalesce(f.banned, false),
    (u.banned_until is not null and u.banned_until > now()),
    (u.email ~* '@gmail\.com$'),
    (select count(*) from projects pr where pr.owner_id = u.id),
    (select count(*) from project_members pm where pm.user_id = u.id and pm.status = 'active'),
    (select count(*) from comments c where c.author_id = u.id),
    (select count(*) from change_sets cs where cs.author_id = u.id)
  from auth.users u
  join profiles p on p.id = u.id
  left join admin_user_flags f on f.user_id = u.id
  where p_query is null or p_query = ''
     or p.display_name ilike '%' || p_query || '%'
     or u.email ilike '%' || p_query || '%'
     or coalesce(p.mb_number, '') ilike '%' || p_query || '%'
  order by u.created_at desc;
end $$;
revoke execute on function public.admin_list_users(text) from public, anon;
grant execute on function public.admin_list_users(text) to authenticated;

-- 5b. Banir / desbanir um usuário (login bloqueado; dados intactos)
create or replace function public.admin_set_user_banned(p_user uuid, p_banned boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  select lower(email) into v_email from auth.users where id = p_user;
  if v_email is null then raise exception 'Usuário não encontrado'; end if;
  if exists (select 1 from system_settings s where s.key = 'admin_emails' and s.value ? v_email) then
    raise exception 'Não é possível banir um administrador geral';
  end if;
  insert into admin_user_flags (user_id, banned, note, updated_by, updated_at)
  values (p_user, p_banned, p_note, auth.uid(), now())
  on conflict (user_id) do update
    set banned = excluded.banned, note = coalesce(excluded.note, admin_user_flags.note),
        updated_by = excluded.updated_by, updated_at = now();
  perform admin_apply_ban(p_user);
  perform log_audit(case when p_banned then 'admin_user_banned' else 'admin_user_unbanned' end,
    null, null, 'user', p_user::text, null, jsonb_build_object('banned', p_banned), p_note);
end $$;
revoke execute on function public.admin_set_user_banned(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_banned(uuid, boolean, text) to authenticated;

-- 5c. Ligar/desligar o acesso das contas @gmail (não apaga nada; só impede login)
create or replace function public.admin_set_gmail_access(p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  insert into system_settings (key, value, updated_by, updated_at)
  values ('gmail_access_enabled', to_jsonb(p_enabled), auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  for r in select id from auth.users where email ~* '@gmail\.com$' loop
    perform admin_apply_ban(r.id);
  end loop;
  perform log_audit('admin_gmail_access_changed', null, null, 'system', 'gmail_access_enabled',
    null, to_jsonb(p_enabled), null);
end $$;
revoke execute on function public.admin_set_gmail_access(boolean) from public, anon;
grant execute on function public.admin_set_gmail_access(boolean) to authenticated;

-- 5d. Alterar uma configuração do sistema (ex.: gmail_signup_enabled)
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  if p_key = 'admin_emails' and (jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) = 0) then
    raise exception 'admin_emails deve ser uma lista com ao menos um e-mail';
  end if;
  insert into system_settings (key, value, updated_by, updated_at)
  values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform log_audit('admin_setting_changed', null, null, 'system', p_key, null, p_value, null);
end $$;
revoke execute on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;

-- 5e. Atividades de um usuário (ou de todos, se p_user for null)
create or replace function public.admin_user_activity(p_user uuid default null, p_limit int default 200)
returns table (kind text, project_id uuid, project_name text, title text, detail text, actor_id uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  return query
  (
    select 'atividade'::text, a.project_id, pr.name, a.event_type,
           coalesce(a.payload->>'title', a.payload->>'label', ''), a.actor_id, a.created_at
    from project_activity a left join projects pr on pr.id = a.project_id
    where p_user is null or a.actor_id = p_user
    union all
    select 'comentário', t.project_id, pr.name, left(c.content, 120), '', c.author_id, c.created_at
    from comments c join comment_threads t on t.id = c.thread_id
    left join projects pr on pr.id = t.project_id
    where p_user is null or c.author_id = p_user
    union all
    select 'sugestão', cs.project_id, pr.name, coalesce(nullif(cs.title,''), left(cs.justification, 120)),
           cs.status::text, cs.author_id, cs.created_at
    from change_sets cs left join projects pr on pr.id = cs.project_id
    where p_user is null or cs.author_id = p_user
    union all
    select 'documento', d.project_id, pr.name, d.title, d.status::text, d.created_by, d.created_at
    from documents d left join projects pr on pr.id = d.project_id
    where d.is_guide = false and (p_user is null or d.created_by = p_user)
    union all
    select 'auditoria', l.project_id, pr.name, l.action, coalesce(l.reason, ''), l.actor_id, l.created_at
    from audit_logs l left join projects pr on pr.id = l.project_id
    where p_user is null or l.actor_id = p_user
  )
  order by created_at desc
  limit coalesce(p_limit, 200);
end $$;
revoke execute on function public.admin_user_activity(uuid, int) from public, anon;
grant execute on function public.admin_user_activity(uuid, int) to authenticated;

-- 5f. Estatísticas gerais
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas o administrador geral'; end if;
  return jsonb_build_object(
    'users_total',        (select count(*) from auth.users),
    'users_gmail',        (select count(*) from auth.users where email ~* '@gmail\.com$'),
    'users_banned',       (select count(*) from auth.users where banned_until is not null and banned_until > now()),
    'projects',           (select count(*) from projects),
    'documents',          (select count(*) from documents where is_guide = false),
    'suggestions_open',   (select count(*) from change_sets where status in ('open','in_review','changes_requested','approved','in_conflict')),
    'suggestions_total',  (select count(*) from change_sets),
    'comments',           (select count(*) from comments),
    'direct_messages',    (select count(*) from direct_messages),
    'published_versions', (select count(*) from published_versions),
    'gmail_access_enabled', coalesce((select value = to_jsonb(true) from system_settings where key = 'gmail_access_enabled'), true),
    'gmail_signup_enabled', coalesce((select value = to_jsonb(true) from system_settings where key = 'gmail_signup_enabled'), true)
  );
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
