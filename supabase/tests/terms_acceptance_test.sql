begin;
select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'terms-test@mensa.org.br', '', '{}',
  '{"display_name":"Terms Test"}', now(), now());

select ok(exists(select 1 from public.profiles where id='11000000-0000-0000-0000-000000000001'), 'cadastro cria o perfil');
select is(public.current_terms_version(), '2026-07-13', 'versão inicial alinhada ao frontend');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);
select is(public.has_accepted_terms(), false, 'primeiro acesso exige aceite');
select lives_ok($$ select public.accept_terms('2026-07-13', 'pgTAP') $$, 'primeiro aceite é registrado');
select is(public.has_accepted_terms(), true, 'versão aceita libera o acesso');

reset role;
update public.system_settings set value='"2099-01-01"'::jsonb where key='terms_version';
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);
select is(public.has_accepted_terms(), false, 'mudança de versão exige reaceite');
select throws_ok($$ select public.accept_terms('2026-07-13', 'pgTAP') $$, 'versão antiga é recusada');
select lives_ok($$ select public.accept_terms('2099-01-01', 'pgTAP') $$, 'nova versão pode ser aceita');
select is(public.has_accepted_terms(), true, 'reaceite libera a nova versão');

reset role;
select is((select count(*)::bigint from public.terms_acceptances where user_id='11000000-0000-0000-0000-000000000001'), 2::bigint, 'histórico preserva os dois aceites');

select * from finish();
rollback;
