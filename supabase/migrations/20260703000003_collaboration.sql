-- ColabMB — Migration 3: colaboração (sugestões, conflitos, comentários, tarefas, decisões, reações, notificações)
-- Fonte de verdade: docs/collaboration-engine.md, docs/merge-conflicts.md, docs/notifications.md

-- ===== Sugestões (conjuntos de alterações) =====
create table public.change_sets (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  title text not null,
  justification text not null default '',
  base_revision_seq int not null default 0,
  status public.change_set_status not null default 'open',
  superseded_by uuid references public.change_sets(id),
  duplicate_of uuid references public.change_sets(id),
  decision_id uuid,
  source_workspace_id uuid references public.workspaces(id),
  rebase_history jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index on public.change_sets (document_id, status);
create index on public.change_sets (project_id, status);

create table public.change_set_items (
  id uuid primary key default gen_random_uuid(),
  change_set_id uuid not null references public.change_sets(id) on delete cascade,
  item_type public.change_item_type not null,
  target_node_id uuid,                   -- bloco-alvo (replace/remove) ou âncora (insert: inserir após)
  selection jsonb,                       -- {quoted, before, after} quando parcial
  original_content jsonb,                -- conteúdo do bloco na versão-base
  proposed_content jsonb,                -- conteúdo proposto
  status public.change_item_status not null default 'proposed',
  integrated_revision_seq int,           -- rastreio: qual item entrou em qual revisão
  resolution_id uuid,
  order_index int not null default 0
);
create index on public.change_set_items (change_set_id);

create table public.change_set_reviews (
  id uuid primary key default gen_random_uuid(),
  change_set_id uuid not null references public.change_sets(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id),
  verdict public.review_verdict not null,
  comment text not null default '',
  invalidated boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.change_set_reviews (change_set_id);

-- ===== Conflitos e resoluções =====
create table public.merge_conflicts (
  id uuid primary key default gen_random_uuid(),
  change_set_id uuid references public.change_sets(id) on delete cascade,
  item_id uuid references public.change_set_items(id) on delete cascade,
  node_id uuid not null,
  current_content jsonb,
  proposed_content jsonb,
  status public.conflict_status not null default 'open',
  detected_at timestamptz not null default now()
);

create table public.merge_resolutions (
  id uuid primary key default gen_random_uuid(),
  conflict_id uuid not null references public.merge_conflicts(id),
  strategy public.resolution_strategy not null,
  final_content jsonb,                   -- texto final SEMPRE gravado literalmente
  resolved_by uuid not null references public.profiles(id),
  decision_id uuid,
  resolved_at timestamptz not null default now()
);

-- ===== Comentários =====
create table public.comment_threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  change_set_id uuid references public.change_sets(id) on delete cascade,
  kind public.thread_kind not null default 'comment',
  scope public.thread_scope not null default 'block',
  status public.thread_status not null default 'open',
  closed_by uuid references public.profiles(id),
  closed_reason text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.comment_threads (document_id);
create index on public.comment_threads (change_set_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.comment_threads(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  content text not null,
  reply_to uuid references public.comments(id),
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index on public.comments (thread_id, created_at);

-- Âncoras: comentário acompanha o texto (docs/document-engine.md §7)
create table public.comment_anchors (
  thread_id uuid primary key references public.comment_threads(id) on delete cascade,
  node_id uuid not null,
  quoted_text text not null default '',
  context_before text not null default '',
  context_after text not null default '',
  anchor_status public.anchor_status not null default 'attached',
  updated_at timestamptz not null default now()
);
create index on public.comment_anchors (node_id);

-- Anotações e destaques
create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  node_id uuid not null,
  author_id uuid not null references public.profiles(id),
  content text not null,
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now()
);

create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  node_id uuid not null,
  highlight_type public.highlight_type not null,
  author_id uuid not null references public.profiles(id),
  status text not null default 'active' check (status in ('active','removed')),
  created_at timestamptz not null default now()
);

-- ===== Tarefas e decisões =====
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id),
  origin jsonb,
  title text not null,
  description text not null default '',
  assignee_user_id uuid references public.profiles(id),
  assignee_group_id uuid references public.groups(id),
  due_date date,
  status public.task_status not null default 'open',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.tasks (project_id, status);
create index on public.tasks (assignee_user_id) where status in ('open','in_progress');

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_id uuid references public.documents(id),
  subject jsonb not null default '{}',   -- {change_set_id|node_id|thread_id}
  decision_text text not null,
  reason text not null default '',
  responsible text not null default '',
  recorded_by uuid not null references public.profiles(id),
  supersedes uuid references public.decisions(id),
  created_at timestamptz not null default now()
);
create index on public.decisions (project_id, created_at desc);
create trigger decisions_immutable before update or delete on public.decisions
  for each row execute function public.forbid_mutation();

-- ===== Reações (identificadas; uma substantiva por pessoa por item) =====
create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  subject_type public.reaction_subject not null,
  subject_id uuid not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  reaction public.reaction_type not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_type, subject_id, user_id)
);
create index on public.reactions (subject_type, subject_id);

-- ===== Assinaturas e notificações =====
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_type text not null check (subject_type in ('project','document','node','change_set','task')),
  subject_id uuid not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  mode text not null default 'follow' check (mode in ('follow','favorite','updates')),
  muted boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, subject_type, subject_id, mode)
);
create index on public.subscriptions (subject_type, subject_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null,
  subject jsonb not null default '{}',   -- deep link: {project_id, document_id, change_set_id, thread_id, ...}
  group_key text,
  payload jsonb not null default '{}',   -- {title, body}
  status text not null default 'unread' check (status in ('unread','read')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (user_id, status, created_at desc);
