begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@mensa.org.br', '', '{}', '{"display_name":"RLS A"}', now(), now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@mensa.org.br', '', '{}', '{"display_name":"RLS B"}', now(), now()),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@mensa.org.br', '', '{}', '{"display_name":"RLS C"}', now(), now());

insert into public.projects (id, name, owner_id, visibility, status) values
  ('20000000-0000-0000-0000-000000000001', 'Projeto privado A', '10000000-0000-0000-0000-000000000001', 'private', 'open'),
  ('20000000-0000-0000-0000-000000000002', 'Projeto público A', '10000000-0000-0000-0000-000000000001', 'internal_public', 'open');
insert into public.projects (id, name, owner_id, visibility, status, orphaned_at)
values ('20000000-0000-0000-0000-000000000003', 'Projeto órfão', null, 'internal_public', 'archived', now());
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
do $$
begin
  if exists (select 1 from public.projects where id='20000000-0000-0000-0000-000000000001') then
    raise exception 'B enxergou projeto privado de A';
  end if;
  if not exists (select 1 from public.projects where id='20000000-0000-0000-0000-000000000002') then
    raise exception 'bloqueio ocultou o projeto público de A para B';
  end if;
  if exists (select 1 from public.projects where id='20000000-0000-0000-0000-000000000003') then
    raise exception 'B enxergou projeto órfão';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
do $$
begin
  if exists (select 1 from public.comments) then
    raise exception 'A enxergou comentário de B bloqueado';
  end if;
  if exists (select 1 from public.comment_threads) then
    raise exception 'contador de conversas de A incluiu conversa iniciada por B bloqueado';
  end if;
  if exists (select 1 from public.change_sets) then
    raise exception 'A enxergou sugestão de B bloqueado';
  end if;
  if exists (select 1 from public.direct_messages) then
    raise exception 'A enxergou DM após bloqueio';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
do $$
begin
  if (select count(*) from public.comments) <> 1 then
    raise exception 'C não enxergou o comentário de B';
  end if;
  if (select count(*) from public.comment_threads) <> 1 then
    raise exception 'contador de conversas de C não incluiu a conversa visível de B';
  end if;
  if (select count(*) from public.change_sets) <> 1 then
    raise exception 'C não enxergou a sugestão de B';
  end if;
  if exists (select 1 from public.direct_messages) then
    raise exception 'C enxergou DM alheia';
  end if;
end;
$$;

reset role;
update public.system_settings
set value = value || '"rls-c@mensa.org.br"'::jsonb
where key = 'admin_emails';
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
do $$
begin
  if not exists (select 1 from public.projects where id='20000000-0000-0000-0000-000000000003') then
    raise exception 'admin não enxergou projeto órfão preservado';
  end if;
end;
$$;

reset role;
select 'rls_isolation_test: ok' as result;
rollback;
