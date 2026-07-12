# ColabMB — guia para agentes de IA

Plataforma da Mensa Brasil para construção coletiva de documentos.
React + Vite + TypeScript + Tiptap em `web/`; banco Supabase (Postgres + RLS + RPCs
`security definer`) com migrations em `supabase/migrations/`.

## Leia antes de mexer

1. `docs/README.md` — índice da documentação (fonte de verdade; 21 documentos).
2. `PLANO-IMPLANTACAO.md` (raiz) — trabalho em andamento, checklist e diário.
   **Continue dali se houver itens pendentes e marque o que concluir.**
3. `AGENTS.md` — restrições de acesso ao Supabase (leia e respeite).

## Regras do repositório

- Banco de produção: projeto Supabase `cyemkwhlcnrewxebxxus` (ver `web/.env`).
  **Agentes não aplicam migrations remotamente** — escreva o `.sql` em
  `supabase/migrations/` (idempotente, com `drop policy if exists` etc.) e o
  operador cola no SQL Editor ou roda `npx supabase db push`.
- Toda mutação complexa vai em RPC `security definer` com checagem interna de
  permissão; RLS em todas as tabelas; negação por padrão.
- Nada é apagado fisicamente (soft delete / estados); auditoria em `audit_logs`.
- UI em português do Brasil; sem MVP descartável — sempre rumo ao produto final.
- Validação mínima: `cd web && npm run build` (tsc + vite) sem erros.

## Mapa rápido do frontend (`web/src`)

- `App.tsx` rotas · `components/Layout.tsx` shell/sidebar · `auth/` login e contexto
  (inclui `isAdmin` e o TEMPORÁRIO gmail) · `lib/api.ts` RPCs · `lib/types.ts` tipos
- Páginas: projetos (`ProjectPage` com abas Documentos/Sugestões/**Anexos**/…),
  editor (`DocumentPage` + `UnifiedPanel`), mensagens (`MessagesPage`),
  perfil (`ProfilePage`, com Pessoas bloqueadas e botão do admin),
  administração (`AdminPage`, rota `/admin`, só admin geral)
- `components/UserActions.tsx` — menu "⋯" (mensagem privada / bloquear)
- `components/AttachmentsTab.tsx` + `lib/links.ts` — aba Anexos (links em pastas)

## Recursos transversais (2026-07-12)

- **Admin geral**: e-mail em `system_settings.admin_emails`; funções `admin_*`;
  ban via `auth.users.banned_until` (dados preservados).
- **Acesso @gmail TEMPORÁRIO**: blocos marcados `TEMPORÁRIO (gmail)` no SQL
  (migration 15) e em `LoginPage.tsx`; remoção documentada em `PLANO-IMPLANTACAO.md`.
- **Bloqueio entre usuários**: `user_blocks` + `is_blocked_pair()` nas policies;
  mútuo; não afeta projetos/participação.
- **Anexos**: `link_folders`/`project_links`, soft delete, admin vê/restaura apagados;
  Edge Function opcional `link-preview` (fallback local em `lib/links.ts`).
