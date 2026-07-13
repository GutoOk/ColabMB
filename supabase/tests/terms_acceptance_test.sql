begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'terms-test@mensa.org.br', '', '{}',
  '{"display_name":"Terms Test"}', now(), now());

do $$
begin
  if not exists (select 1 from public.profiles where id='11000000-0000-0000-0000-000000000001') then
    raise exception 'cadastro não criou o perfil';
  end if;
  if public.current_terms_version() is distinct from '2026-07-13' then
    raise exception 'versão remota dos Termos não está alinhada ao frontend';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);

do $$
begin
  if public.has_accepted_terms() then
    raise exception 'primeiro acesso foi liberado sem aceite';
  end if;
  perform public.accept_terms('2026-07-13', 'SQL focal');
  if not public.has_accepted_terms() then
    raise exception 'primeiro aceite não liberou o acesso';
  end if;
end;
$$;

reset role;
update public.system_settings set value='"2099-01-01"'::jsonb where key='terms_version';
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);

do $$
declare
  old_version_rejected boolean := false;
begin
  if public.has_accepted_terms() then
    raise exception 'mudança de versão não exigiu reaceite';
  end if;
  begin
    perform public.accept_terms('2026-07-13', 'SQL focal');
  exception when others then
    old_version_rejected := true;
  end;
  if not old_version_rejected then
    raise exception 'versão antiga foi aceita';
  end if;
  perform public.accept_terms('2099-01-01', 'SQL focal');
  if not public.has_accepted_terms() then
    raise exception 'reaceite não liberou a nova versão';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.terms_acceptances
      where user_id='11000000-0000-0000-0000-000000000001') <> 2 then
    raise exception 'histórico não preservou os dois aceites';
  end if;
end;
$$;

select 'terms_acceptance_test: ok' as result;
rollback;
