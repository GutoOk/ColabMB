# Contratos lógicos de API — ColabMB

> **Classificação:** especificação lógica original. O sistema real não expõe estas
> rotas por um backend Node: o frontend usa Supabase queries e RPCs equivalentes.
> Antes de implementar, procure o contrato efetivo em `web/src/lib/api.ts` e nas
> migrations. Toda autorização continua no banco por RLS/RPC.

## Convenções

- Base: `/api/v1`. IDs: UUID. Datas: ISO-8601 UTC.
- Erros: `{ "error": { "code": string, "message": string, "details"?: object } }` — códigos: `unauthorized` (401), `not_found` (404), `validation_failed` (422), `conflict` (409), `rule_violation` (422, regra do contrato), `rate_limited` (429).
- Listagens: paginação por cursor (`?cursor=&limit=`), envelope `{ items, next_cursor }`.
- Mutações relevantes aceitam header `Idempotency-Key`.
- Campos de autor sempre expandidos como perfil público (`display_name`, `mb_number`, `photo_url`) — nunca e-mail.

## 1. Identidade

```
GET  /me                          → usuário atual + perfil + preferências
PATCH /me/profile                 → nome de exibição, foto, vínculos exibíveis
PATCH /me/notification-settings   → modo (immediate|daily_digest) + prefs finas
GET  /users/search?q=             → busca de pessoas (nome/MB) p/ convites e menções
GET  /groups / GET /groups/:id    → grupos, SIGs, diretorias, comissões
```

## 2. Projetos

```
POST   /projects                          → cria projeto + contrato (payload do wizard)
GET    /projects/:id                      → visão geral (contrato legível, docs, contagens)
PATCH  /projects/:id                      → básicas (nome, descrição, tags, prazo)
PATCH  /projects/:id/status               → mudança de estado (audita)
PATCH  /projects/:id/visibility           → dono; confirmação explícita ao ampliar
PUT    /projects/:id/contract             → contrato de colaboração (manage_rules)
GET/PUT /projects/:id/guide               → Guia do Projeto
POST   /projects/:id/transfer-ownership   → processo formal (dono)
POST   /projects/:id/archive | /unarchive → dono

GET    /projects?filter=mine|following|internal_public&tag=&group=&status=
```

### Participantes

```
GET    /projects/:id/members
POST   /projects/:id/members              → convidar pessoa ou grupo + papel
PATCH  /projects/:id/members/:memberId    → mudar papel/overrides
DELETE /projects/:id/members/:memberId    → remover (bloqueia futuro, preserva histórico)
```

## 3. Documentos

```
POST   /projects/:id/documents            → criar (em branco)
GET    /documents/:id                     → metadados + regras + estado
GET    /documents/:id/content?revision=   → árvore de blocos (padrão: atual; lazy por seção)
PATCH  /documents/:id                     → título, status, status_labels, edit_mode
PUT    /documents/:id/rules               → regras próprias (valida "só restringe")
PATCH  /documents/:id/nodes/:nodeId/protection → livre|orientado|protegido + condições
```

### Edição (Modo 1)

```
POST /documents/:id/operations
  body: { session_hint, operations: [{op_type, payload}] }
  → valida capacidade+proteção+schema; apensa ao log; retorna revisão corrente
GET  /documents/:id/sessions/current      → sessão de edição ativa
```

### Histórico e versões

```
GET  /documents/:id/revisions             → lista (sessões consolidadas, resumos)
GET  /documents/:id/revisions/:revId      → reconstrução daquele estado
GET  /documents/:id/diff?from=&to=        → diff por bloco (ver §Diff)
POST /documents/:id/milestones            → criar marco { label }
POST /documents/:id/restore               → { scope: document|node|subtree, target, from_revision } → nova revisão
POST /documents/:id/publish               → { version_label, summary, pending_notes } (pré-condições de workflow-rules.md §5)
GET  /documents/:id/published-versions
GET  /published-versions/:id              → página da versão (changelog, aprovações, comparação)
POST /published-versions/:id/external     → marcar publicação externa (dono)
GET  /public/:external_slug               → versão externa, sem autenticação, conteúdo isolado
POST /documents/:id/export                → { format: pdf|docx, version? } → registro + download
```

**Formato do diff:** `{ blocks: [{ node_id, change: modified|inserted|removed|moved|split|merged, before?, after?, from_position?, to_position?, text_diff? }] }`.

## 4. Versões de trabalho

```
POST  /documents/:id/workspaces           → { name } (base = revisão atual)
GET   /documents/:id/workspaces
GET   /workspaces/:id                     → estado, membros, base, defasagem
POST  /workspaces/:id/operations          → edição dentro da workspace
GET   /workspaces/:id/diff                → workspace × principal
POST  /workspaces/:id/sync                → atualizar com o principal (conflitos → 409 + lista)
POST  /workspaces/:id/request-integration → vira change_set
POST  /workspaces/:id/close
POST  /workspaces/:id/members / DELETE …/:userId
```

## 5. Sugestões (change sets)

```
POST  /documents/:id/change-sets          → { title, justification, items[], draft? }
GET   /documents/:id/change-sets?status=
GET   /change-sets/:id                    → itens + diffs + discussão + reações + pareceres + timeline
PATCH /change-sets/:id                    → autor: título/justificativa/itens (gera versão da sugestão)
POST  /change-sets/:id/submit             → rascunho → aberta
POST  /change-sets/:id/withdraw           → autor retira
POST  /change-sets/:id/rebase             → atualizar para o texto atual (preserva discussão)
GET   /change-sets/:id/applicability      → válida | trecho_mudou | em_conflito (por item)

POST  /change-sets/:id/reviews            → { verdict: approve|request_changes|recommend_reject, comment }
POST  /change-sets/:id/integrate          → { items: [{item_id, action: accept|accept_edited|reject, edited_content?}] }
    → 200 integrada/parcial · 409 conflitos → /conflicts
POST  /change-sets/:id/reject             → { reason } (obrigatório)
POST  /change-sets/:id/mark-duplicate     → { duplicate_of }
POST  /change-sets/:id/defer | /to-workspace | /combine {other_id}
POST  /change-sets/:id/undo-integration   → revisão inversa; status volta a aprovada
```

## 6. Conflitos

```
GET  /documents/:id/conflicts?status=open
GET  /conflicts/:id                        → texto atual + proposto + contexto
POST /conflicts/:id/resolve                → { strategy, final_content, decision? }
POST /conflicts/:id/return-to-author
```

## 7. Comentários e interações

```
POST /documents/:id/threads      → { kind: comment|question, scope, anchor?, content }
POST /change-sets/:id/threads    → threads em sugestões
GET  /documents/:id/threads?status=&node=
POST /threads/:id/comments       → responder (menções @ dentro do content)
POST /threads/:id/resolve | /reopen | /close (se contrato permite) | /mark-obsolete
POST /threads/:id/anchor/reposition        → { node_id, start, end } (manual)
POST /threads/:id/anchor/convert-to-section

POST /documents/:id/annotations  · POST /documents/:id/highlights
POST /projects/:id/tasks         · PATCH /tasks/:id (status, assignee, prazo)
POST /projects/:id/decisions     → { subject, decision_text, reason, responsible } (imutável)
GET  /projects/:id/decisions
```

## 8. Reações e acompanhamento

```
PUT    /reactions        → { subject_type, subject_id, reaction }  (troca a existente)
DELETE /reactions        → remove a reação do usuário no item
GET    /reactions?subject_type=&subject_id=   → agregado + lista identificada

PUT    /subscriptions    → { subject_type, subject_id, mode: follow|favorite|updates }
DELETE /subscriptions    → deixar de seguir
```

## 9. Notificações

```
GET   /notifications?status=&cursor=      → agrupadas (group_key)
POST  /notifications/mark-read            → { ids | all: true }
```

## 10. Busca

```
GET /search?q=&types=&project=&tag=&group=&author=&status=&from=&to=&published_only=&include_archived=
  → { items: [{type, id, title, snippet, project, author, date, status, link}] }
```

Snippets e contagens já filtrados por permissão (RLS). Autocomplete: `GET /search/suggest?q=` (mesmas regras).

## 11. Caixa de entrada do responsável

```
GET /inbox   → filas: open_change_sets, unanswered_threads, pending_tasks,
               open_conflicts, workspaces_awaiting_review, upcoming_deadlines,
               ready_to_publish — cada uma com contagem + itens paginados
```

## 12. Atividade e auditoria

```
GET /projects/:id/activity?cursor=        → feed (respeita permissões por documento)
GET /documents/:id/activity
GET /projects/:id/audit?actor=&action=&from=&to=   → dono/responsável; completo p/ admin
```

## 13. Referências

```
POST   /documents/:id/references          → { source_node, target_document, target_node?, target_version? }
GET    /documents/:id/references?direction=out|in
POST   /references/:id/resolve            → { action: keep_historical|update_to_current|manual }
```

## 14. Realtime (Bloco 7)

```
WS /realtime/documents/:id
  → autenticação por token; autorização na entrada e revalidada
  Mensagens: sync Yjs (update/awareness), presença, eventos do documento
  (nova sugestão, thread, integração) para atualização ao vivo dos painéis
```

## 15. Regras transversais

1. Nenhum endpoint devolve entidade de projeto invisível ao usuário (nem em erro).
2. Toda mutação relevante grava outbox → atividade/notificação/busca/auditoria.
3. Regras do contrato aplicadas com erro `rule_violation` explicativo (ex.: "prazo de sugestões encerrado em 20/08/2026").
4. Versionamento da API por prefixo (`/v1`); mudanças incompatíveis exigem novo prefixo e registro em [decisions.md](decisions.md).
