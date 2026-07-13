# Arquitetura Técnica — ColabMB

> Arquitetura adotada após a decisão D-108. O frontend fala diretamente com o
> Supabase; não existe API Node intermediária. Trechos sobre Yjs, jobs e exportação
> server-side descrevem evolução planejada, não componentes já implantados.

## 1. Visão geral

```
React/Vite/Tiptap SPA
  ├─ Supabase Auth
  ├─ PostgREST + RPCs PostgreSQL
  ├─ Supabase Realtime
  ├─ Supabase Storage
  └─ Edge Functions pontuais (ex.: link-preview)
                │
                ▼
PostgreSQL: dados, RLS, regras de negócio, FTS, histórico e auditoria
```

Os “serviços” citados na documentação são módulos lógicos implementados hoje por
tabelas, policies, triggers, funções/RPCs e componentes do frontend. Os contratos de
[api-contracts.md](api-contracts.md) são especificação lógica, não rotas HTTP reais.

## 2. Stack

| Camada | Escolha | Justificativa |
|---|---|---|
| Frontend | React + TypeScript | ecossistema do Tiptap/Yjs; produtividade |
| Editor | **Tiptap (ProseMirror)** | exigência da especificação; schema custom com `blockId` |
| Realtime | Supabase Realtime hoje; Yjs/CRDT planejado | recarga segura atual, colaboração simultânea futura |
| API | Supabase PostgREST + RPCs PostgreSQL | acesso direto com autorização por RLS e validação interna nas mutações complexas |
| Banco | **PostgreSQL** | exigência; RLS, FTS, JSONB, integridade |
| Storage | Supabase Storage | avatar hoje; anexos documentais completos ainda parciais |
| Backend pontual | Supabase Edge Functions | somente integrações que não cabem com segurança no cliente/banco |
| Filas/jobs | planejado; ainda não há serviço geral de filas | introduzir apenas para caso concreto |
| Exportação | impressão/PDF pelo navegador atualmente; DOCX nativo planejado | estado real registrado no README |

*(Tiptap/ProseMirror, JSON e PostgreSQL estão adotados. Yjs permanece planejado para
colaboração simultânea; React e Supabase estão registrados em [decisions.md](decisions.md).)*

## 3. Princípios arquiteturais

1. **Autorização única e central**: funções `can_view` / `can(capability)` implementadas no banco (SQL) e expostas à API; RLS ativa em todas as tabelas de conteúdo; API opera com o contexto do usuário (nunca role que bypassa RLS para ações do usuário).
2. **Documento = árvore de blocos em JSON** com ids permanentes ([document-engine.md](document-engine.md)); nada persistido como HTML.
3. **Versionamento por operações + snapshots** ([editor-versioning.md](editor-versioning.md)); logs append-only.
4. **Nenhum sistema paralelo**: sugestões, versões de trabalho e realtime operam sobre o mesmo modelo de blocos/revisões/permissões.
5. **Eventos de domínio**: mutações relevantes devem alimentar atividade,
   notificações, busca e auditoria; outbox geral permanece evolução planejada.
6. **Evolução sem sistema paralelo**: Yjs futuro deve reutilizar blocos, histórico e
   permissões atuais.

## 4. Fluxo de uma edição (Modo 1)

1. Editor converte o documento Tiptap em blocos e chama `save_document`.
2. A RPC valida sessão, capacidade, proteção e concorrência (`p_base_seq`).
3. A transação registra operações/revisão e atualiza `document_nodes`.
4. Triggers/RPCs relacionados atualizam atividade, busca e notificações aplicáveis.

## 5. Fluxo de uma sugestão (Modo 2)

1. Cliente cria `change_set` + `change_set_items` referenciando blocos e a revisão-base — **sem tocar `document_nodes`**.
2. Revisões/aprovações conforme contrato.
3. Integração: serializada por documento (advisory lock); reavaliação de aplicabilidade; conflitos → `merge_conflicts` + tela de resolução; aplicação dos itens aceitos como operações numa revisão com origem rastreada.

## 6. Realtime atual e evolução planejada

- Hoje, Supabase Realtime avisa mudanças em tabelas selecionadas e o cliente recarrega
  com proteção contra sobrescrever edição local.
- Yjs, presença, cursores e edição simultânea real continuam planejados no Bloco 7.
- Uma implementação futura deve reutilizar o modelo de blocos e histórico existente.

## 7. Módulos × blocos de implementação

| Módulo | Bloco ([implementation-plan.md](implementation-plan.md)) |
|---|---|
| Identidade, projetos, contrato, permissões, RLS, auditoria, notificações-base, busca-base | 1 |
| Motor documental, revisões, snapshots, comparação, restauração, exportação | 2 |
| Comentários, âncoras, tarefas, decisões, reações, atividade | 3 |
| Sugestões, versões de trabalho, merge, conflitos | 4 |
| Regras avançadas (prazos, aprovações, proteções, publicação externa) | 5 |
| Páginas de gestão, caixa de entrada, busca avançada, relatórios, responsividade | 6 |
| Realtime/CRDT, presença, robustez | 7 |

## 8. Ambientes e operação

- Ambientes: desenvolvimento (dados fictícios), homologação técnica (testes de agente/integração), produção.
- Validação atual: build TypeScript/Vite e testes manuais focais; suíte/CI completos
  são evolução planejada ([implementation-plan.md](implementation-plan.md) §Testes).
- Migrations versionadas e imutáveis (ferramenta única desde o Bloco 1).
- Observabilidade: logs estruturados (sem dados sensíveis), métricas de API e de fila, rastreio de erros.
- Backups: PITR + diários; teste de restauração periódico ([audit-and-security.md](audit-and-security.md) §6).

## 9. Metas de desempenho

- Documento carregado por seções (árvore preguiçosa) para abrir instantaneamente.
- Diffs computados no servidor com cache por par de revisões.
- Snapshots periódicos limitam replay de operações.
- Índices e RLS revisados com `EXPLAIN` nos caminhos quentes (listagens, busca, abertura de documento).
- Agrupamento de notificações e digest para reduzir fan-out.

## 10. Restrições não negociáveis

- PostgreSQL como fonte de verdade única.
- RLS não pode ser desligada em produção.
- Nenhum recurso fora da especificação ([non-goals.md](non-goals.md)).
- Evolução do banco ocorre por migrations incrementais, sem reconstrução destrutiva.
