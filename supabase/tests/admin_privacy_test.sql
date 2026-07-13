begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('12000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-test@mensa.org.br', '', '{}', '{"display_name":"Admin Test"}', now(), now()),
  ('12000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'private-test@mensa.org.br', '', '{}', '{"display_name":"Private Test"}', now(), now());

update public.system_settings
set value = value || '"admin-test@mensa.org.br"'::jsonb
where key = 'admin_emails';

insert into public.direct_messages (sender_id, recipient_id, content)
values ('12000000-0000-0000-0000-000000000002', '12000000-0000-0000-0000-000000000001', 'conteúdo privado de teste');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '12000000-0000-0000-0000-000000000002', true);
do $$
declare rejected boolean := false;
begin
  begin
    perform public.admin_user_private_data('12000000-0000-0000-0000-000000000002');
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'usuário comum consultou dados privados administrativos';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '12000000-0000-0000-0000-000000000001', true);
do $$
declare payload jsonb;
begin
  payload := public.admin_user_private_data('12000000-0000-0000-0000-000000000002');
  if payload #>> '{account,email}' is distinct from 'private-test@mensa.org.br' then
    raise exception 'consulta administrativa não retornou a conta-alvo';
  end if;
  if not (payload ?& array['account','terms_acceptances','direct_messages','blocks','notifications','subscriptions']) then
    raise exception 'consulta administrativa não retornou todas as seções privadas';
  end if;
  if jsonb_array_length(payload->'direct_messages') <> 1 then
    raise exception 'consulta administrativa não retornou a mensagem privada';
  end if;
  if not exists (
    select 1 from public.audit_logs
    where action='admin_private_data_viewed'
      and entity_id='12000000-0000-0000-0000-000000000002'
  ) then
    raise exception 'consulta administrativa não foi auditada';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '12000000-0000-0000-0000-000000000002', true);
do $$
begin
  if exists (
    select 1 from public.audit_logs
    where action='admin_private_data_viewed'
      and entity_id='12000000-0000-0000-0000-000000000002'
  ) then
    raise exception 'usuário comum enxergou auditoria administrativa global';
  end if;
end;
$$;

reset role;
select 'admin_privacy_test: ok' as result;
rollback;
