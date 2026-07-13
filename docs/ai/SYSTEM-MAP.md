# Mapa de navegação técnica do ColabMB

Use este arquivo para chegar ao ponto certo sem ler o projeto inteiro. Estado de
funcionalidades: [PROJECT-STATE.md](PROJECT-STATE.md). Banco:
[DATABASE-MAP.md](DATABASE-MAP.md).

## Arquitetura real

SPA React/Vite/TypeScript com Tiptap. O frontend acessa Supabase Auth, PostgREST,
RPCs, Realtime e Storage diretamente. Regras de autorização vivem em RLS/RPCs;
Edge Functions são pontuais. Não há backend Node intermediário.

## Entradas e convenções

- Rotas/gates: `web/src/App.tsx`
- Sessão/perfil/admin: `web/src/auth/AuthContext.tsx`
- Login/cadastro: `web/src/auth/LoginPage.tsx`
- Navegação global: `web/src/components/Layout.tsx`
- RPCs compartilhadas: `web/src/lib/api.ts`
- Cliente Supabase: `web/src/lib/supabase.ts`
- Tipos: `web/src/lib/types.ts`
- Permissões/rótulos: `web/src/lib/permissions.ts`, `labels.ts`
- CSS global: `web/src/styles.css`
- Schema e RLS: `supabase/migrations/`
- Projeto Supabase esperado: `supabase/config.toml`

## Roteamento por assunto

| Assunto | Comece por | Código principal | Banco/docs |
|---|---|---|---|
| Auth, sessão, Gmail | `auth/` | `LoginPage`, `AuthContext` | M1, M14, M15; `admin-and-moderation.md` |
| Projetos e membros | `ProjectPage`, `NewProjectPage` | `MemberManager` | `projects`, `project_*`; `project-contract.md` |
| Editor/autosave | `DocumentPage` | `editor/`, `FormatBar` | `save_document`; `document-engine.md` |
| Comentários/sugestões/tarefas | `UnifiedPanel` | `chat.tsx`, `ReactionBar` | `comment_*`, `change_*`, `tasks` |
| Conflitos | `ChangeSetPage` | `UnifiedPanel` | `merge_*`, `integrate_change_set` |
| Versões de trabalho | `WorkspacePage` | `lib/api.ts` | `workspaces`, `workspace_members` |
| Busca | `SearchPage` | `searchAll` | `search_all_v2`; `search-and-references.md` |
| Notificações/calendário | páginas homônimas | `Layout` badge | `notifications`, `subscriptions`, `tasks` |
| Mensagens/bloqueio | `MessagesPage` | `UserActions` | `direct_messages`, `user_blocks` |
| Admin | `AdminPage` | `ProfilePage` | M15, funções `admin_*` |
| Anexos por link | `AttachmentsTab` | `lib/links.ts` | M17, Edge Function `link-preview` |
| Termos | `TermsPage`, `TermsGate` | `content/TermsContent` | M18 aplicada; aceite versionado |

## Rotas atuais

Públicas: `/publicado/:slug`, `/termos`. Autenticadas: `/`, `/projetos`,
`/publicos`, `/projetos/novo`, `/projetos/:id`, `/documentos/:id`,
`/sugestoes/:id`, `/versoes-de-trabalho/:id`, `/busca`, `/notificacoes`,
`/calendario`, `/mensagens`, `/perfil`, `/admin`.

## Busca econômica

- RPC/tabela: `rg -n "nome" supabase/migrations web/src/lib/api.ts`.
- Componente/rota: `rg -n "Nome|/rota" web/src`.
- Regra de produto: `rg -n "termo" docs -g '*.md'` e abra só o documento indicado
  no catálogo `docs/README.md`.
- Trabalho anterior: `rg -n "palavra" docs/ai/tasks docs/ai/CURRENT.md`.
- Não leia `node_modules`, `dist`, lockfiles ou todas as migrations por padrão.

## Pontos de atenção

- `docs/data-model.md` é parcialmente conceitual; SQL real está nas migrations.
- `docs/api-contracts.md` descreve contratos lógicos, não endpoints implementados.
- Roadmaps não comprovam implementação. Confira `PROJECT-STATE.md` e o código.
- Muitas funções são redefinidas em migrations posteriores; a última definição vence.
- Blocos `TEMPORÁRIO (gmail)` e a tarefa de Termos têm ciclo próprio.

## Validação

- Frontend: `cd web && npm run build`.
- UI/auth/RPC: navegador, caminho feliz e erro relevante.
- SQL: projeto correto, migration nova/idempotente, grants/RLS e advisors.
- Markdown: `powershell -File scripts/validate-ai-docs.ps1` + `git diff --check`.
