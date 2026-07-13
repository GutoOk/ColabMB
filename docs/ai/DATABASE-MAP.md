# Mapa do banco e migrations

Resumo do schema para evitar reler todas as migrations. O SQL versionado continua
sendo a autoridade física; funções redefinidas usam a versão da migration mais nova.

## Migrations por evolução

| Faixa | Conteúdo |
|---|---|
| M1 `20260703000001` | perfis, grupos, projetos, membros, guia, atividade, auditoria |
| M2 `20260703000002` | documentos, blocos, revisões, operações, snapshots, versões, workspaces, exportações |
| M3 `20260703000003` | sugestões, conflitos, comentários, tarefas, decisões, reações, notificações |
| M4–M5 | RLS/funções de permissão e RPCs principais |
| M6–M13 | correções, publicação externa, busca, comentários, Realtime, pastas, calendário e DMs |
| M14 `20260709000000` | segurança, concorrência `p_base_seq`, busca e avatar |
| M15 `20260712100000` | admin global e Gmail temporário |
| M16 `20260712100001` | bloqueio bilateral entre usuários |
| M17 `20260712100002` | anexos por links e pastas |
| M18 `20260712110000` | termos e aceite versionado; aplicada |
| `20260713042226` | compatibilidade inerte para aplicar M19 sem reescrever migration versionada |
| M19 `20260713042227` | menor privilégio, search_path, extensões, RLS, órfãos, admin privado e busca v2 |
| `20260713045111` | remove compatibilidade e restaura assinatura real de `save_document` |
| `20260713045933` | grants mínimos dos helpers chamados pelas policies RLS |

## Tabelas reais agrupadas

- Identidade/governança: `profiles`, `groups`, `group_members`, `projects`,
  `project_settings`, `project_members`, `project_shares`, `project_guides`,
  `project_activity`, `audit_logs`.
- Documento/versionamento: `documents`, `document_nodes`, `document_revisions`,
  `document_operations`, `document_snapshots`, `published_versions`,
  `document_references`, `document_attachments`, `workspaces`, `workspace_members`,
  `exports`, `document_folders`.
- Colaboração: `change_sets`, `change_set_items`, `change_set_reviews`,
  `merge_conflicts`, `merge_resolutions`, `comment_threads`, `comments`,
  `comment_anchors`, `annotations`, `highlights`, `tasks`, `decisions`, `reactions`,
  `subscriptions`, `notifications`.
- Organização pessoal: `user_folders`, `project_placements`.
- Social/admin: `direct_messages`, `user_blocks`, `system_settings`,
  `admin_user_flags`.
- Anexos por links: `link_folders`, `project_links`.
- Termos: `terms_acceptances` (M18).

## RPCs de negócio usadas pelo frontend

- Projetos/documentos: `create_project`, `save_document`, `take_snapshot`,
  `create_milestone`, `publish_document`, `restore_snapshot`.
- Sugestões/conflitos: `change_set_action`, `rebase_change_set`,
  `integrate_change_set`, `resolve_conflict`.
- Workspaces/publicação: `create_workspace`, `save_workspace`,
  `request_workspace_integration`, `set_external_publication`, `get_public_version`.
- Permissão/busca: `user_role`, `has_capability`, `can_view_project`,
  `can_view_document`, `doc_cap_ok`, `search_all`, `search_all_v2`.
- Admin/social: `am_i_admin`, `am_i_access_blocked`, `admin_*`,
  `dm_conversations`, `is_blocked_pair`.
- Anexos: `delete_link_folder`, `delete_project_link`, `restore_project_link`.
- Termos: `current_terms_version`, `accept_terms`, `has_accepted_terms`.
- Consulta administrativa sensível: `admin_user_private_data` (admin e acesso auditado).

## Regras de manutenção

- Nunca editar migration aplicada; nova mudança = novo arquivo timestampado.
- Antes de nova tabela/RPC, procure nomes e definições posteriores com `rg`.
- Atualize este mapa apenas para mudança estrutural; não copie SQL nem policies.
- Estado de aplicação remota pertence à tarefa e a `PROJECT-STATE.md`, com data.
