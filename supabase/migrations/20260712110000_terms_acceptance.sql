-- ColabMB — Migration 18: aceite dos Termos de Uso e Política de Privacidade
-- Idempotente: pode ser colada no SQL Editor ou aplicada via CLI.
--
-- Objetivo jurídico: aceite contratual e ciência do aviso de privacidade de forma
-- EXPRESSA, INFORMADA e COMPROVÁVEL. Cada aceite fica registrado com usuário, versão, data/hora
-- do servidor e user-agent — registro imutável (sem UPDATE/DELETE) + auditoria.
-- O texto vigente fica no app (rota /termos); a VERSÃO vigente fica em
-- system_settings.terms_version — ao publicar novos termos, o admin atualiza a
-- versão e todos os usuários precisam aceitar de novo no próximo acesso.

-- ===== 1. Versão vigente =====
insert into public.system_settings (key, value) values ('terms_version', '"2026-07-13"')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- lida por qualquer um (inclusive na tela de login, sem sessão)
create or replace function public.current_terms_version()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from public.system_settings where key = 'terms_version'), '2026-07-13');
$$;
revoke execute on function public.current_terms_version() from public, anon, authenticated;
grant execute on function public.current_terms_version() to anon, authenticated;

-- ===== 2. Registro de aceites =====
create table if not exists public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text,
  unique (user_id, version)
);
create index if not exists terms_acceptances_user on public.terms_acceptances (user_id);

alter table public.terms_acceptances enable row level security;
drop policy if exists ta_select on public.terms_acceptances;
create policy ta_select on public.terms_acceptances for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
revoke insert, update, delete on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;
-- inserção apenas via RPC (garante data/hora do servidor); sem UPDATE/DELETE: imutável
drop trigger if exists terms_acceptances_immutable on public.terms_acceptances;
create trigger terms_acceptances_immutable before update or delete on public.terms_acceptances
  for each row execute function public.forbid_mutation();

-- ===== 3. RPCs =====
create or replace function public.accept_terms(p_version text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if p_version is distinct from public.current_terms_version() then
    raise exception 'Versão dos termos desatualizada — recarregue a página';
  end if;
  perform public.ensure_profile();
  insert into public.terms_acceptances (user_id, version, user_agent)
  values (auth.uid(), p_version, left(coalesce(p_user_agent,''), 300))
  on conflict (user_id, version) do nothing;
  perform public.log_audit('terms_accepted', null, null, 'terms', p_version, null,
    jsonb_build_object('user_id', auth.uid()), null);
end $$;
revoke execute on function public.accept_terms(text, text) from public, anon, authenticated;
grant execute on function public.accept_terms(text, text) to authenticated;

create or replace function public.has_accepted_terms()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.terms_acceptances
    where user_id = auth.uid() and version = public.current_terms_version()
  );
$$;
revoke execute on function public.has_accepted_terms() from public, anon, authenticated;
grant execute on function public.has_accepted_terms() to authenticated;
