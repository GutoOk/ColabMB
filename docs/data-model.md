# Modelo de Dados — ColabMB (PostgreSQL)

> **Tipo:** modelo conceitual original com adendos implementados. Não é catálogo
> físico confiável: `users`/`member_profiles`, por exemplo, viraram
> `auth.users`/`profiles`. Para SQL use migrations e
> [ai/DATABASE-MAP.md](ai/DATABASE-MAP.md); não crie tabela porque aparece aqui.

O banco já nasce prevendo: projeto com múltiplos documentos; documento com múltiplas versões e múltiplas versões de trabalho; sugestão com múltiplas alterações e parcialmente integrada; comentário ligado a trecho mutável; bloco protegido; múltiplos revisores; conflito entre versões; decisão vinculada a sugestão ou trecho; referência entre documentos; visibilidade diferente por documento; auditoria completa.

## 1. Identidade e organização

### `users`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| email | citext UNIQUE | institucional "@mensa"; nunca exposto a outros usuários |
| auth_subject | text UNIQUE | subject do provedor OIDC |
| status | enum `user_status` | active \| suspended \| deactivated |
| notification_mode | enum | immediate \| daily_digest |
| notification_prefs | jsonb | por tipo de evento e por projeto |
| created_at / updated_at | timestamptz | |

### `member_profiles`
| Coluna | Tipo | Notas |
|---|---|---|
| user_id | uuid PK FK→users | 1:1 |
| display_name | text NOT NULL | |
| mb_number | text UNIQUE | número de membro |
| photo_url | text NULL | opcional |
| affiliations | jsonb | grupos/SIGs/áreas exibíveis |

### `groups`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| name | text | |
| kind | enum `group_kind` | grupo_local \| sig \| diretoria \| comissao |

### `group_members`
`group_id FK`, `user_id FK`, `joined_at`, `status (active|removed)` — PK (group_id, user_id).

## 2. Projetos e governança

### `projects`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| name / description / objective | text | |
| owner_id | uuid FK→users | **único dono** |
| successor_id | uuid FK→users NULL | responsável substituto |
| visibility | enum `project_visibility` | private \| shared \| internal_public |
| status | enum `project_status` | draft \| open \| in_review \| frozen \| published \| archived |
| status_labels | jsonb | nomes de exibição por estado |
| tags | text[] | GIN index |
| deadline | date NULL | prazo geral |
| created_at / updated_at | timestamptz | |

### `project_settings` (Contrato de Colaboração)
| Coluna | Tipo | Notas |
|---|---|---|
| project_id | uuid PK FK→projects | 1:1 |
| capability_matrix | jsonb | capacidade → quem ([project-contract.md](project-contract.md) §2.2) |
| allow_direct_edit | boolean | |
| suggestions_only | boolean | |
| allow_workspaces | boolean | |
| min_discussion_days | int NULL | |
| suggestions_deadline | timestamptz NULL | |
| comments_deadline | timestamptz NULL | |
| comments_closable | boolean | |
| approval_required | boolean | |
| approvals_needed | int NULL | |
| approval_mode | enum | none \| individual \| joint \| staged |
| approval_stages | jsonb NULL | sequência de revisores/grupos |
| docs_can_restrict | boolean | |

### `project_members`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| project_id | uuid FK | |
| user_id | uuid FK NULL | pessoa **ou** grupo (exatamente um) |
| group_id | uuid FK NULL | CHECK (user XOR group) |
| role | enum `project_role` | owner \| steward(responsável) \| editor \| reviewer \| collaborator \| reader |
| capability_overrides | jsonb NULL | ajustes finos por participante |
| invited_by | uuid FK→users | |
| status | enum | active \| removed |
| created_at / removed_at | timestamptz | remoção preserva histórico |

UNIQUE parcial (project_id, user_id) e (project_id, group_id) para status=active.

### `project_roles`
Definições de capacidade por papel/projeto (matriz padrão + ajustes): `project_id`, `role`, `capabilities jsonb`.

### `project_guides`
`project_id PK FK`, `content jsonb` (doc ProseMirror), `updated_by`, `updated_at`.

### `project_shares`
Alvos de visibilidade "compartilhado": `project_id`, `user_id NULL`, `group_id NULL` (XOR), `granted_by`, `created_at`.

### `project_activity`
Feed legível: `id`, `project_id`, `document_id NULL`, `actor_id`, `event_type`, `payload jsonb`, `created_at`. Índice (project_id, created_at desc).

## 3. Documentos e blocos

### `documents`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| project_id | uuid FK | |
| title | text | |
| status | enum `document_status` | drafting \| open_suggestions \| in_review \| awaiting_approval \| published \| superseded \| archived |
| status_labels | jsonb | nomes amigáveis |
| edit_mode | enum | direct \| suggestions_only \| frozen |
| rules | jsonb NULL | regras próprias, sempre ≥ restritivas que o projeto |
| superseded_by | uuid FK→documents NULL | |
| is_guide | boolean default false | Guia do Projeto é documento especial |
| created_by / created_at / updated_at | | |

### `document_permissions`
Restrições próprias do documento: `document_id`, `capability`, `subject_type (user|group|role|all_members|all_associates)`, `subject_id NULL`, `allowed boolean`. Só restringe; ampliação exige `granted_by_owner boolean` + auditoria.

### `document_nodes` (blocos — estado atual)
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | **identificador permanente do bloco** |
| document_id | uuid FK | |
| parent_id | uuid FK→document_nodes NULL | árvore |
| position | text | chave fracionária de ordenação |
| node_type | enum `node_type` | title, subtitle, paragraph, list_item, checklist_item, table, table_cell, article, clause, subclause, quote, image, caption, attachment, notice, doc_reference, section |
| content | jsonb | nó ProseMirror |
| text_plain | text | derivado, para busca |
| protection | enum | free \| guided \| protected |
| protection_rules | jsonb NULL | condições (orientado) / quem edita (protegido) |
| status | enum | active \| deleted \| merged |
| split_from / merged_into | uuid NULL | rastreio de divisão/união |
| created_at / updated_at | | |

Índices: (document_id, parent_id, position); GIN em text_plain (tsvector em search_index).

### `document_operations` (log append-only)
| Coluna | Tipo | Notas |
|---|---|---|
| id | bigserial PK | ordem total por documento |
| document_id | uuid FK | |
| workspace_id | uuid FK NULL | NULL = documento principal |
| revision_id | uuid FK NULL | preenchido ao fechar a sessão |
| session_id | uuid | sessão de edição |
| actor_id | uuid FK→users | |
| op_type | enum | insert_block, update_content, move_block, split_block, merge_blocks, change_type, delete_block, set_protection, restore_block |
| payload | jsonb | delta/steps + alvos |
| origin | jsonb NULL | ex. {kind:'integration', change_set_id} |
| created_at | timestamptz | |

### `edit_sessions`
`id`, `document_id`, `workspace_id NULL`, `actor_id`, `started_at`, `ended_at NULL`, `summary jsonb` (derivado ao fechar).

### `document_revisions`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| document_id | uuid FK | |
| workspace_id | uuid FK NULL | revisões da versão de trabalho |
| number | text | ex. "1.0.15" |
| seq | int | ordem por documento/workspace |
| session_id | uuid FK NULL | |
| author_id | uuid FK | |
| origin | enum | edit_session \| integration \| restore \| undo_integration \| workspace_update |
| origin_ref | uuid NULL | change_set_id etc. |
| summary | jsonb | "4 parágrafos modificados; 1 seção criada" |
| created_at | timestamptz | |

### `document_snapshots`
`id`, `document_id`, `revision_id FK`, `kind (auto|milestone|published)`, `label NULL` (nome do marco), `content jsonb` (árvore completa), `created_by`, `created_at`. **Imutável** (trigger bloqueia UPDATE/DELETE).

### `published_versions`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| document_id | uuid FK | |
| version_label | text | "1.0", "1.2", "2.0" — UNIQUE por documento |
| snapshot_id | uuid FK | |
| summary | text | resumo das mudanças |
| changelog | jsonb | derivado (revisões + sugestões integradas) |
| pending_notes | jsonb NULL | comentários registrados como pendências |
| published_by | uuid FK | |
| approvals | jsonb | aprovações coletadas |
| external | boolean default false | publicação externa |
| external_slug | text UNIQUE NULL | URL pública |
| published_at | timestamptz | |

**Imutável** após inserção (exceto flag `external`, auditada).

### `document_references`
`id`, `source_document_id`, `source_node_id NULL`, `target_document_id`, `target_node_id NULL`, `target_version_id NULL` (fixada em versão), `label text`, `status (ok|target_changed|broken)`, `created_by`, `created_at`, `checked_at`.

### `document_attachments`
`id`, `document_id FK`, `node_id NULL`, `file_key` (storage), `file_name`, `mime_type`, `size_bytes`, `uploaded_by`, `created_at`, `status (active|removed)`. **Permissões herdadas do documento (RLS via document).**

## 4. Versões de trabalho

### `workspaces`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| document_id | uuid FK | |
| name | text | ex. "Reforma completa do Capítulo III" |
| base_revision_id | uuid FK | |
| status | enum | active \| integration_requested \| integrated \| closed |
| change_set_id | uuid FK NULL | quando vira proposta de integração |
| created_by / created_at / closed_at | | |

### `workspace_members`
`workspace_id`, `user_id`, `added_by`, `created_at` — PK composto.

### `workspace_nodes`
Estado atual dos blocos **dentro da workspace** (mesma forma de `document_nodes`, + `workspace_id`). Blocos preservam os ids do principal; novos blocos ganham uuids definitivos (sobrevivem à integração).

*(Revisões e operações de workspace vivem em `document_revisions`/`document_operations` com `workspace_id` preenchido.)*

## 5. Sugestões, integração e conflitos

### `change_sets` (sugestões / conjuntos de alterações)
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| document_id | uuid FK | |
| author_id | uuid FK | |
| title | text | |
| justification | text | |
| base_revision_id | uuid FK | versão-base |
| status | enum `change_set_status` | draft \| open \| in_review \| changes_requested \| approved \| integrated \| partially_integrated \| rejected \| withdrawn \| superseded \| in_conflict \| obsolete |
| superseded_by | uuid FK→change_sets NULL | |
| duplicate_of | uuid FK NULL | |
| decision_id | uuid FK NULL | decisão final |
| source_workspace_id | uuid FK NULL | quando origina de versão de trabalho |
| rebase_history | jsonb | atualizações de base (de X para Y) |
| created_at / updated_at / closed_at | | |

### `change_set_items`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| change_set_id | uuid FK | |
| item_type | enum | replace \| insert \| remove \| move \| split \| merge \| new_section |
| target_node_ids | uuid[] | blocos-alvo |
| selection | jsonb NULL | offsets + texto citado + contexto |
| original_content | jsonb | trecho original (na base) |
| proposed_content | jsonb | trecho proposto |
| status | enum | proposed \| accepted \| accepted_edited \| rejected \| conflicted \| withdrawn |
| integrated_revision_id | uuid FK NULL | **rastreio: qual item entrou em qual revisão** |
| resolution_id | uuid FK NULL | quando passou por conflito |
| order_index | int | |

### `change_set_reviews`
`id`, `change_set_id`, `reviewer_id`, `verdict (approve|request_changes|recommend_reject)`, `comment`, `reviewed_revision jsonb` (versão da sugestão avaliada), `stage int NULL` (aprovação por etapas), `created_at`, `invalidated boolean` (sugestão atualizada depois).

### `change_set_approvals`
Visão consolidada da política: `change_set_id`, `policy jsonb` (cópia da regra vigente), `satisfied boolean`, `computed_at`.

### `merge_conflicts`
`id`, `change_set_id FK NULL`, `workspace_id FK NULL` (um dos dois), `node_id`, `current_content jsonb`, `proposed_content jsonb`, `detected_at`, `status (open|resolved|returned|obsolete)`.

### `merge_resolutions`
`id`, `conflict_id FK`, `strategy (keep_current|accept_proposed|combine|third_text|partial|return_to_author)`, `final_content jsonb`, `resolved_by`, `decision_id NULL`, `resolved_at`. **Texto final sempre gravado literalmente.**

## 6. Interações

### `comment_threads`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| project_id | uuid FK | desnormalizado p/ RLS rápida |
| document_id | uuid FK NULL | |
| change_set_id | uuid FK NULL | threads em sugestões |
| kind | enum | comment \| question |
| scope | enum | anchored \| block \| document \| change_set |
| status | enum | open \| resolved \| reopened \| obsolete |
| closed_by / closed_reason | | encerramento (se contrato permite) |
| created_by / created_at | | |

### `comments`
`id`, `thread_id FK`, `author_id`, `content jsonb`, `reply_to uuid NULL`, `created_at`, `edited_at NULL`, `status (active|removed)`.

### `comment_anchors`
| Coluna | Tipo | Notas |
|---|---|---|
| thread_id | uuid PK FK | |
| node_id | uuid FK→document_nodes | |
| start_offset / end_offset | int | seleção |
| quoted_text | text | texto citado |
| context_before / context_after | text | reancoragem |
| anchor_status | enum | attached \| needs_repositioning \| converted_to_section \| obsolete |
| last_verified_revision | uuid FK | |

### `annotations`
`id`, `project_id`, `document_id`, `node_id`, `selection jsonb NULL`, `author_id`, `content text`, `created_at`, `status`. *(Anotação = contextualização sem thread.)*

### `highlights` (destaques)
`id`, `document_id`, `node_id`, `selection jsonb NULL`, `highlight_type` enum (controversial \| needs_source \| needs_legal_review \| needs_simplification \| possible_duplicate \| well_written \| conflict_risk \| pending_decision), `author_id`, `created_at`, `status`.

### `tasks`
`id`, `project_id`, `document_id NULL`, `origin (thread_id|node_id|change_set_id) jsonb NULL`, `title`, `description`, `assignee_user_id NULL`, `assignee_group_id NULL` (XOR), `due_date NULL`, `status (open|in_progress|done|cancelled)`, `created_by`, `created_at`, `history jsonb`.

### `decisions`
`id`, `project_id`, `document_id NULL`, `subject (change_set_id|node_id|thread_id|project) jsonb`, `decision_text`, `reason`, `responsible text` (pessoas/órgãos), `recorded_by uuid`, `created_at`, `supersedes uuid FK NULL`. **Imutável** (correção = nova linha com `supersedes`).

### `reactions`
| Coluna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| subject_type | enum | document \| change_set \| comment \| decision |
| subject_id | uuid | |
| user_id | uuid FK | |
| reaction | enum `reaction_type` | apoio \| boa_redacao \| util \| tenho_ressalvas \| precisa_revisao \| quero_discutir \| discordo \| concordo_justificativa |
| created_at / updated_at | | alterável |

UNIQUE (subject_type, subject_id, user_id) — **uma reação substantiva por pessoa por item**.

## 7. Notificações, assinaturas, auditoria

### `subscriptions`
`id`, `user_id`, `subject_type (project|document|node|change_set|task)`, `subject_id`, `mode (follow|favorite|updates)`, `muted boolean`, `created_at`. UNIQUE (user, subject_type, subject_id, mode).

### `notifications`
`id`, `user_id`, `event_type`, `subject jsonb` (deep link), `group_key text` (agregação), `payload jsonb`, `status (unread|read)`, `delivered_via jsonb`, `created_at`, `read_at NULL`. Índices (user_id, status), (user_id, group_key).

### `audit_logs` (append-only, particionada por mês)
`id bigserial`, `actor_id`, `actor_role text`, `action text`, `project_id NULL`, `document_id NULL`, `entity_type`, `entity_id`, `before jsonb NULL`, `after jsonb NULL`, `reason text NULL`, `created_at`. Sem UPDATE/DELETE (revogado + trigger).

### `exports`
`id`, `user_id`, `document_id`, `published_version_id NULL`, `revision_id NULL`, `format (pdf|docx)`, `file_key`, `created_at`.

### `search_index`
`entity_type`, `entity_id`, `project_id`, `document_id NULL`, `node_id NULL`, `title`, `body text`, `tsv tsvector` (GIN), `filters jsonb` (status, tags, autor, datas). Atualizada por trigger/outbox; RLS espelha a entidade-fonte.

### `outbox_events`
`id bigserial`, `event_type`, `payload jsonb`, `created_at`, `processed_at NULL` — consistência transacional entre mutações e efeitos (atividade, notificações, busca).

## 8. RLS — estratégia

- Funções `SECURITY DEFINER` estáveis: `is_associate()`, `can_view_project(pid)`, `can_view_document(did)`, `has_capability(did, cap)` — únicas fontes de decisão.
- Políticas por tabela derivam da cadeia projeto → documento → entidade (colunas `project_id`/`document_id` desnormalizadas onde preciso para evitar joins profundos).
- `SELECT` filtrado por visibilidade; `INSERT/UPDATE` por capacidade; tabelas imutáveis sem política de UPDATE/DELETE.
- Testes de RLS automatizados por perfil (associado sem vínculo, leitor, colaborador, editor, revisor, responsável, dono, anônimo) — [audit-and-security.md](audit-and-security.md) §9.

## 9. Integridade

- FKs com `ON DELETE RESTRICT` (fluxo normal nunca deleta); estados fazem o papel de remoção.
- CHECKs: XOR pessoa/grupo; dono único (projeto); versão publicada UNIQUE por documento; reação única por pessoa/item.
- Triggers: imutabilidade (snapshots, published_versions, decisions, audit_logs); `text_plain` derivado; outbox.

## 10. Extensões de 2026-07-12 (migrations 15–17)

Detalhes funcionais em [admin-and-moderation.md](admin-and-moderation.md) e
[attachments-links.md](attachments-links.md).

### Administração geral
- `system_settings (key pk, value jsonb, updated_by, updated_at)` — configurações
  globais: `admin_emails` (lista de e-mails do administrador geral),
  `gmail_signup_enabled` e `gmail_access_enabled` (TEMPORÁRIO gmail). SELECT só admin.
- `admin_user_flags (user_id pk, banned, note, updated_by, updated_at)` — ban
  individual; efeito aplicado em `auth.users.banned_until` por `admin_apply_ban()`.
- Funções: `is_admin()`, `am_i_admin()`, `admin_list_users(q)`,
  `admin_set_user_banned(u, b, note)`, `admin_set_gmail_access(b)`,
  `admin_set_setting(k, v)`, `admin_user_activity(u, n)`, `admin_stats()`.
- Trigger `enforce_mensa_domain` passou a aceitar `@gmail.com` condicionado a
  `gmail_signup_enabled` (bloco marcado `-- TEMPORÁRIO (gmail)`).

### Bloqueio entre usuários
- `user_blocks (blocker_id, blocked_id, created_at, pk(blocker_id, blocked_id))` —
  SELECT/INSERT/DELETE apenas do próprio `blocker_id`.
- Funções `blocked_between(a, b)` e `is_blocked_pair(other)` usadas nas policies de
  `comments`, `comment_threads`, `change_sets`, `direct_messages`, em
  `dm_conversations()` e nas funções de notificação (`notify_user`,
  `notify_cs_author`, `notify_mentions`).

### Anexos do projeto
- `link_folders (id, project_id, parent_id → link_folders, name, position,
  created_by, created_at, deleted_at, deleted_by)` — árvore de pastas, soft delete.
- `project_links (id, project_id, folder_id → link_folders, url, kind, title,
  description, preview jsonb, thumbnail_url, position, created_by, created_at,
  updated_at, deleted_at, deleted_by)` — soft delete; sem policy de DELETE.
- Funções: `can_manage_links(pid)` (dono/responsável), `delete_link_folder(f)`
  (links voltam à raiz), `delete_project_link(l)`, `restore_project_link(l)` (admin).
- Itens com `deleted_at` só são visíveis quando `is_admin()`.

### Termos de uso (migration 18)
- `terms_acceptances (id, user_id, version, accepted_at, user_agent, unique(user_id, version))`
  — registro imutável do aceite (prova de consentimento, LGPD art. 8º); INSERT só
  via RPC `accept_terms(version, user_agent)`; leitura própria ou admin.
- `system_settings.terms_version` — versão vigente; funções
  `current_terms_version()` (anon+auth) e `has_accepted_terms()`.
- Detalhes em [legal-terms.md](legal-terms.md).
