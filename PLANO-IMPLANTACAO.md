# Plano de Implantação — Admin, Bloqueios e Anexos (2026-07-12)

> **Para qualquer IA continuando este trabalho:** leia primeiro `docs/README.md` (índice da
> documentação) e depois este arquivo. Marque `[x]` em cada item concluído e adicione notas
> na seção "Diário" ao final. O banco é Supabase (projeto `cyemkwhlcnrewxebxxus`), migrations
> em `supabase/migrations/` — cada migration aplicada no banco DEVE ter o arquivo `.sql`
> correspondente no repositório. Frontend React+Vite em `web/` (rodar `npm run build` em
> `web/` para validar).

## Escopo pedido pelo usuário

1. **Acesso temporário @gmail.com** — cadastro/login aceita `@gmail.com` além de
   `@mensa.org.br`. É TEMPORÁRIO e deve ser fácil de remover (ver seção "Como remover").
2. **Administrador geral** — `augusto.okada@mensa.org.br`. No "Meu perfil" dele aparece
   botão para a página de Ferramentas Administrativas (`/admin`).
3. **Página administrativa** — ativar/desativar contas @gmail (impedir login sem apagar
   dados), listar todos os usuários, bloquear/desbloquear qualquer usuário (ban),
   ver atividades de um usuário, estatísticas do sistema, exibir/ocultar material
   apagado (soft delete) nos Anexos, e outras funções úteis.
4. **Bloqueio entre usuários** — menu "⋯" ao lado de nomes com "Mensagem privada" e
   "Bloquear". Bloqueio é mútuo para chat/comentários/sugestões/DMs/@menções;
   projetos e participação continuam visíveis para ambos. Caixa "Pessoas bloqueadas"
   no perfil com opção de desbloquear.
5. **Anexos do projeto** — nova aba "Anexos" (após "Sugestões") na página do projeto.
   Dono/responsáveis cadastram links (Drive, YouTube, imagens, docs, sites) com
   miniatura/resumo automáticos + descrição manual. Pastas em árvore na barra lateral
   esquerda (recolhível), drag & drop de links entre pastas. Apagar pasta → links voltam
   à raiz. Apagar link = soft delete (admin pode ver apagados com marca).
6. **Documentação** — atualizar `docs/` para refletir tudo.

## Checklist de execução

### Banco (migrations)
- [x] M15 `20260712100000_admin_and_gmail_temp.sql` — `system_settings`, `is_admin()`,
      acesso @gmail temporário no trigger de domínio, RPCs de admin (listar usuários,
      banir/desbanir, ativar/desativar gmail, atividades de usuário, estatísticas).
- [x] M16 `20260712100001_user_blocks.sql` — tabela `user_blocks`, função
      `is_blocked_pair()`, filtros de RLS em comments/threads/change_sets/DMs,
      `dm_conversations` filtrado, `notify_mentions` ignora bloqueados, RPC de
      bloquear/desbloquear + lista de bloqueados.
- [x] M17 `20260712100002_project_links.sql` — `link_folders` (árvore) e
      `project_links` (soft delete), RLS (ver = quem vê o projeto; gerir = dono/
      responsável; apagados visíveis só a admin), RPC apagar pasta (links → raiz).

### Backend (Edge Function)
- [x] `link-preview` — busca título/descrição/imagem (Open Graph) de um link para a aba
      Anexos. Com fallback: se falhar, o cliente usa heurísticas locais (YouTube etc.).

### Frontend (`web/src`)
- [x] `auth/LoginPage.tsx` — aceitar @gmail.com (marcado TEMPORÁRIO).
- [x] `auth/AuthContext.tsx` — expor `isAdmin`; se conta banida, deslogar com aviso.
- [x] `components/UserActions.tsx` — menu "⋯" (mensagem privada / bloquear / desbloquear).
- [x] Integrar UserActions: chat (`chat.tsx`), participantes (`MemberManager.tsx`),
      sugestões (`UnifiedPanel.tsx`), página do projeto.
- [x] `pages/ProfilePage.tsx` — botão "Ferramentas administrativas" (só admin) +
      caixa "Pessoas bloqueadas" com desbloquear.
- [x] `pages/AdminPage.tsx` — página completa de administração.
- [x] `pages/MessagesPage.tsx` — abrir conversa via `?para=<userId>`; respeitar bloqueios.
- [x] `pages/ProjectPage.tsx` — aba "Anexos" após "Sugestões".
- [x] `components/AttachmentsTab.tsx` — árvore de pastas (recolhível) + cards de links
      com miniatura, drag & drop, soft delete, visão de admin com apagados marcados.
- [x] `App.tsx` — rota `/admin`.
- [x] `lib/types.ts` + `lib/api.ts` — tipos e chamadas novas.
- [x] CSS necessário em `styles.css`.

### Validação
- [x] `npm run build` sem erros.
- [ ] **Migrations M15/M16/M17 AINDA NÃO APLICADAS no banco remoto** — o MCP/CLI
      desta máquina não tem acesso ao projeto `cyemkwhlcnrewxebxxus` (AGENTS.md
      também veda escrita remota por agentes). O OPERADOR deve colar os 3 arquivos
      `20260712100000/1/2_*.sql`, NESTA ORDEM, no SQL Editor do Supabase
      (ou rodar `npx supabase db push` com a conta certa). São idempotentes.
- [ ] Teste manual no navegador (login, admin, bloqueio, anexos). ← PENDENTE (fazer ao vivo)

### Documentação
- [x] `docs/admin-and-moderation.md` (novo) — admin geral, gmail temporário, bans,
      bloqueio entre usuários.
- [x] `docs/attachments-links.md` (novo) — anexos/links do projeto.
- [x] `docs/README.md` — índice atualizado.
- [x] `docs/data-model.md` — novas tabelas.
- [x] `docs/permissions.md` — regras de bloqueio e admin.
- [x] `CLAUDE.md` na raiz — mapa do projeto para IAs.

## Como remover o acesso @gmail.com (quando acabar o teste)

1. Banco: rodar
   `select public.admin_set_gmail_access(false);` (como admin) para banir os logins, e
   aplicar migration removendo o ramo gmail de `enforce_mensa_domain()` — o trecho está
   marcado com `-- TEMPORÁRIO (gmail)` em `20260712100000_admin_and_gmail_temp.sql`.
2. Frontend: em `web/src/auth/LoginPage.tsx`, remover o bloco marcado
   `// TEMPORÁRIO (gmail)` (volta a validar apenas @mensa.org.br).
3. Opcional: apagar contas @gmail no painel do Supabase (Auth → Users) se quiser
   remover também os dados.

## Diário

- 2026-07-12 (Codex): auditoria pós-implantação. Corrigidos encerramento imediato de
  sessão já aberta após ban, limpeza do estado admin no logout, ocultação de pares
  bloqueados na busca de mensagens, botão de DM desativado em bloqueio bilateral,
  privilégios `EXECUTE` excessivos em funções `SECURITY DEFINER` e validação para
  impedir pastas/links ligados a projetos diferentes. Build validado novamente.
- 2026-07-12 (Claude Fable 5): implementação concluída (banco local + frontend +
  docs; build ok). PENDENTE: operador aplicar as migrations 15–17 no SQL Editor,
  opcionalmente publicar a Edge Function `link-preview`, e teste manual no navegador.
- 2026-07-12 (Claude Fable 5): plano criado; análise completa do código existente.
  Decisões: ban via `auth.users.banned_until` (não apaga dados); admin definido por
  e-mail em `system_settings.admin_emails`; bloqueio mútuo aplicado por RLS com
  `is_blocked_pair()`; anexos com Edge Function `link-preview` + heurística local.
