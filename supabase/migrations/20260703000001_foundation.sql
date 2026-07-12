-- ColabMB — Migration 1: fundação (identidade, grupos, projetos, contrato)
-- Fonte de verdade: docs/data-model.md, docs/permissions.md, docs/project-contract.md

create extension if not exists pg_trgm;

-- ===== Enums =====
create type public.group_kind as enum ('grupo_local','sig','diretoria','comissao');
create type public.project_visibility as enum ('private','shared','internal_public');
create type public.project_status as enum ('draft','open','in_review','frozen','published','archived');
create type public.project_role as enum ('owner','steward','editor','reviewer','collaborator','reader');
create type public.document_status as enum ('drafting','open_suggestions','in_review','awaiting_approval','published','superseded','archived');
create type public.edit_mode as enum ('direct','suggestions_only','frozen');
create type public.node_protection as enum ('free','guided','protected');
create type public.node_status as enum ('active','deleted','merged');
create type public.change_set_status as enum ('draft','open','in_review','changes_requested','approved','integrated','partially_integrated','rejected','withdrawn','superseded','in_conflict','obsolete');
create type public.change_item_type as enum ('replace','insert','remove','move','split','merge','new_section');
create type public.change_item_status as enum ('proposed','accepted','accepted_edited','rejected','conflicted','withdrawn');
create type public.review_verdict as enum ('approve','request_changes','recommend_reject');
create type public.conflict_status as enum ('open','resolved','returned','obsolete');
create type public.resolution_strategy as enum ('keep_current','accept_proposed','combine','third_text','partial','return_to_author');
create type public.thread_kind as enum ('comment','question');
create type public.thread_scope as enum ('anchored','block','document','change_set');
create type public.thread_status as enum ('open','resolved','reopened','obsolete');
create type public.anchor_status as enum ('attached','needs_repositioning','converted_to_section','obsolete');
create type public.highlight_type as enum ('controversial','needs_source','needs_legal_review','needs_simplification','possible_duplicate','well_written','conflict_risk','pending_decision');
create type public.task_status as enum ('open','in_progress','done','cancelled');
create type public.reaction_type as enum ('apoio','boa_redacao','util','tenho_ressalvas','precisa_revisao','quero_discutir','discordo','concordo_justificativa');
create type public.reaction_subject as enum ('document','change_set','comment','decision');
create type public.workspace_status as enum ('active','integration_requested','integrated','closed');
create type public.notification_mode as enum ('immediate','daily_digest');

-- ===== Identidade =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  mb_number text,                          -- autodeclarado, opcional (P-001)
  photo_url text,
  affiliations jsonb not null default '[]',
  notification_mode public.notification_mode not null default 'immediate',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Restrição de domínio @mensa.org.br (P-001): aplicada no servidor
create or replace function public.enforce_mensa_domain()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or new.email !~* '@mensa\.org\.br$' then
    raise exception 'Cadastro permitido apenas para contas @mensa.org.br';
  end if;
  return new;
end $$;

create trigger enforce_mensa_domain before insert on auth.users
  for each row execute function public.enforce_mensa_domain();

-- Perfil criado automaticamente no cadastro
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== Grupos =====
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind public.group_kind not null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id),
  user_id uuid not null references public.profiles(id),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ===== Projetos =====
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  objective text not null default '',
  owner_id uuid not null references public.profiles(id),
  successor_id uuid references public.profiles(id),
  visibility public.project_visibility not null default 'private',
  status public.project_status not null default 'draft',
  status_labels jsonb not null default '{}',
  tags text[] not null default '{}',
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.projects using gin(tags);
create index on public.projects (owner_id);

-- Contrato de Colaboração (docs/project-contract.md)
create table public.project_settings (
  project_id uuid primary key references public.projects(id) on delete cascade,
  -- capability_matrix: capacidade -> nível ('owner'|'stewards'|'editors'|'reviewers'|'collaborators'|'all_participants'|'all_associates'|'nobody')
  capability_matrix jsonb not null default '{}',
  allow_direct_edit boolean not null default true,
  suggestions_only boolean not null default false,
  allow_workspaces boolean not null default true,
  min_discussion_days int,
  suggestions_deadline timestamptz,
  comments_deadline timestamptz,
  comments_closable boolean not null default true,
  approval_required boolean not null default false,
  approvals_needed int not null default 1,
  updated_at timestamptz not null default now()
);

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references public.profiles(id),
  group_id uuid references public.groups(id),
  role public.project_role not null default 'collaborator',
  invited_by uuid references public.profiles(id),
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  check ((user_id is null) <> (group_id is null))
);
create unique index project_members_user_uq on public.project_members(project_id, user_id) where status='active' and user_id is not null;
create unique index project_members_group_uq on public.project_members(project_id, group_id) where status='active' and group_id is not null;
create index on public.project_members (user_id) where status='active';

-- Alvos de visibilidade "compartilhado"
create table public.project_shares (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references public.profiles(id),
  group_id uuid references public.groups(id),
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);

create table public.project_guides (
  project_id uuid primary key references public.projects(id) on delete cascade,
  content jsonb not null default '{"type":"doc","content":[]}',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

-- Feed de atividade (subconjunto legível da auditoria)
create table public.project_activity (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.project_activity (project_id, created_at desc);

-- Auditoria append-only (docs/audit-and-security.md)
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  project_id uuid,
  document_id uuid,
  entity_type text,
  entity_id text,
  before jsonb,
  after jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (project_id, created_at desc);

revoke update, delete on public.audit_logs from anon, authenticated;

create or replace function public.forbid_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Registro imutável (%.%)', tg_table_schema, tg_table_name;
end $$;

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.forbid_mutation();
