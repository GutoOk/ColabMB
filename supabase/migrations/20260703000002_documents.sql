-- ColabMB — Migration 2: núcleo documental (blocos, revisões, snapshots, versões, workspaces)
-- Fonte de verdade: docs/document-engine.md, docs/editor-versioning.md

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  status public.document_status not null default 'drafting',
  status_labels jsonb not null default '{}',
  edit_mode public.edit_mode not null default 'direct',
  rules jsonb,                      -- regras próprias (sempre mais restritivas)
  superseded_by uuid references public.documents(id),
  is_guide boolean not null default false,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.documents (project_id);

-- Blocos: id permanente é a identidade de tudo (âncoras, sugestões, referências)
create table public.document_nodes (
  id uuid primary key,              -- gerado no cliente (blockId do editor), permanente
  document_id uuid not null references public.documents(id) on delete cascade,
  node_type text not null,
  content jsonb not null,           -- nó ProseMirror completo
  text_plain text not null default '',
  position int not null default 0,  -- ordem entre blocos de topo
  protection public.node_protection not null default 'free',
  protection_rules jsonb,
  status public.node_status not null default 'active',
  split_from uuid,
  merged_into uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.document_nodes (document_id, position) where status='active';
create index document_nodes_fts on public.document_nodes using gin (to_tsvector('portuguese', text_plain));

-- Sessões de edição -> revisões internas (docs/editor-versioning.md §3)
create table public.document_revisions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  workspace_id uuid,
  seq int not null,
  author_id uuid not null references public.profiles(id),
  origin text not null default 'edit_session',  -- edit_session|integration|restore|undo_integration|workspace_update
  origin_ref uuid,
  summary jsonb not null default '{}',           -- {modified:n, inserted:n, removed:n}
  started_at timestamptz not null default now(),
  last_activity timestamptz not null default now(),
  closed boolean not null default false,
  unique (document_id, seq)
);
create index on public.document_revisions (document_id, seq desc);

-- Log de operações (append-only)
create table public.document_operations (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  workspace_id uuid,
  revision_id uuid references public.document_revisions(id),
  actor_id uuid not null references public.profiles(id),
  op_type text not null,            -- insert_block|update_content|move_block|delete_block|set_protection|restore_block
  node_id uuid,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.document_operations (document_id, id desc);

-- Snapshots imutáveis (estado completo)
create table public.document_snapshots (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  revision_id uuid references public.document_revisions(id),
  kind text not null default 'auto' check (kind in ('auto','milestone','published','pre_restore','pre_integration')),
  label text,
  content jsonb not null,           -- [{id,node_type,content,position,protection}]
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.document_snapshots (document_id, created_at desc);
create trigger snapshots_immutable before update or delete on public.document_snapshots
  for each row execute function public.forbid_mutation();

-- Versões oficiais publicadas (imutáveis)
create table public.published_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  version_label text not null,
  snapshot_id uuid not null references public.document_snapshots(id),
  summary text not null default '',
  changelog jsonb not null default '[]',
  pending_notes jsonb,
  published_by uuid not null references public.profiles(id),
  approvals jsonb not null default '[]',
  external boolean not null default false,
  external_slug text unique,
  published_at timestamptz not null default now(),
  unique (document_id, version_label)
);

create or replace function public.published_versions_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Versão publicada é imutável';
  end if;
  -- única alteração permitida: marcação de publicação externa
  if new.document_id <> old.document_id or new.version_label <> old.version_label
     or new.snapshot_id <> old.snapshot_id or new.summary <> old.summary
     or new.published_by <> old.published_by or new.published_at <> old.published_at then
    raise exception 'Versão publicada é imutável (exceto publicação externa)';
  end if;
  return new;
end $$;
create trigger published_versions_immutable before update or delete on public.published_versions
  for each row execute function public.published_versions_guard();

-- Referências entre documentos
create table public.document_references (
  id uuid primary key default gen_random_uuid(),
  source_document_id uuid not null references public.documents(id) on delete cascade,
  source_node_id uuid,
  target_document_id uuid not null references public.documents(id),
  target_node_id uuid,
  target_version_id uuid references public.published_versions(id),
  label text not null default '',
  status text not null default 'ok' check (status in ('ok','target_changed','broken')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.document_references (source_document_id);
create index on public.document_references (target_document_id);

-- Anexos (herdam permissão do documento; arquivos no bucket 'attachments')
create table public.document_attachments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  node_id uuid,
  file_key text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,
  uploaded_by uuid not null references public.profiles(id),
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now()
);

-- Versões de trabalho (docs/editor-versioning.md §8) — nunca "branch" na interface
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  name text not null,
  base_revision_seq int not null default 0,
  content jsonb not null default '[]',   -- cópia de trabalho: [{id,node_type,content,position}]
  status public.workspace_status not null default 'active',
  change_set_id uuid,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index on public.workspaces (document_id);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  added_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- Exportações (registro obrigatório: quem exportou, qual versão)
create table public.exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  document_id uuid not null references public.documents(id),
  published_version_id uuid references public.published_versions(id),
  revision_seq int,
  format text not null check (format in ('pdf','docx','print')),
  created_at timestamptz not null default now()
);
