# Tarefa 2026-07-12-admin-bloqueios-anexos

- **Status:** completed
- **Atualizada em:** 2026-07-12
- **Sessão atual:** nenhuma
- **Pedido:** acesso Gmail temporário, admin geral, moderação, bloqueio bilateral e
  anexos por links organizados em pastas.
- **Critério de conclusão:** implementação, migrations e documentação entregues.

## Resultado final

- Admin geral e controles Gmail implementados; ban preserva dados.
- Bloqueio bilateral filtra conteúdo social/DMs sem ocultar projetos.
- Anexos por link, pastas, previews e soft delete implementados.
- M15, M16 e M17 aplicadas no projeto `cyemkwhlcnrewxebxxus` em 2026-07-12;
  tabelas e RLS verificadas.

## Arquivos centrais

- `supabase/migrations/20260712100000_admin_and_gmail_temp.sql`
- `supabase/migrations/20260712100001_user_blocks.sql`
- `supabase/migrations/20260712100002_project_links.sql`
- `web/src/pages/AdminPage.tsx`, `ProfilePage.tsx`, `MessagesPage.tsx`
- `web/src/components/UserActions.tsx`, `AttachmentsTab.tsx`

## Pendências residuais

- Teste manual amplo com dois usuários antes do uso geral.
- Verificar/publicar `link-preview` se previews externos forem usados.
- Encerrar Gmail temporário conforme `docs/admin-and-moderation.md`.
- Advisors Supabase remanescentes pertencem a auditoria de segurança separada.

