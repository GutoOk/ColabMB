begin;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@mensa.org.br', '', '{}', '{"display_name":"RLS A"}', now(), now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@mensa.org.br', '', '{}', '{"display_name":"RLS B"}', now(), now()),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@mensa.org.br', '', '{}', '{"display_name":"RLS C"}', now(), now());

insert into public.projects (id, name, owner_id, visibility, status) values
  ('20000000-0000-0000-0000-000000000001', 'Projeto privado A', '10000000-0000-0000-0000-000000000001', 'private', 'open'),
  ('20000000-0000-0000-0000-000000000002', 'Projeto público A', '10000000-0000-0000-0000-000000000001', 'internal_public', 'open');
insert into public.documents (id, project_id, title, created_by)
values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Documento', '10000000-0000-0000-0000-000000000001');
insert into public.comment_threads (id, project_id, document_id, created_by)
values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002');
insert into public.comments (id, thread_id, author_id, content)
values ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'comentário de B');
insert into public.change_sets (id, document_id, project_id, author_id, title, justification)
values ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'sugestão de B', 'teste');
insert into public.direct_messages (id, sender_id, recipient_id, content)
values ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'mensagem privada');
insert into public.user_blocks (blocker_id, blocked_id)
values ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select results_eq($$ select count(*)::bigint from public.projects where id='20000000-0000-0000-0000-000000000001' $$,
  array[0::bigint], 'B não enxerga projeto privado de A');
select results_eq($$ select count(*)::bigint from public.projects where id='20000000-0000-0000-0000-000000000002' $$,
  array[1::bigint], 'bloqueio não oculta o projeto público de A para B');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select results_eq($$ select count(*)::bigint from public.comments $$, array[0::bigint], 'A não vê comentários de B bloqueado');
select results_eq($$ select count(*)::bigint from public.change_sets $$, array[0::bigint], 'A não vê sugestões de B bloqueado');
select results_eq($$ select count(*)::bigint from public.direct_messages $$, array[0::bigint], 'A não vê DMs após bloqueio');

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select results_eq($$ select count(*)::bigint from public.comments $$, array[1::bigint], 'C continua vendo o comentário de B');
select results_eq($$ select count(*)::bigint from public.change_sets $$, array[1::bigint], 'C continua vendo a sugestão de B');
select results_eq($$ select count(*)::bigint from public.direct_messages $$, array[0::bigint], 'C nunca vê DM alheia');

select * from finish();
rollback;
