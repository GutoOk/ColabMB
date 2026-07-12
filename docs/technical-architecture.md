# Arquitetura Técnica — ColabMB

> Arquitetura definitiva, desenhada para o produto final desde o início. Nenhum bloco de implementação pode exigir "refazer o banco" ou substituir componentes estruturais.

## 1. Visão geral

```
┌────────────────────────────────────────────────────────┐
│  Frontend Web (SPA/SSR)                                 │
│  React + TypeScript · Editor Tiptap (ProseMirror)       │
│  Colaboração em tempo real: Yjs (Bloco 7)               │
└───────────────┬───────────────────────┬─────────────────┘
                │ HTTPS (REST/JSON)     │ WebSocket (realtime)
┌───────────────▼───────────────────────▼─────────────────┐
│  Backend (API + serviços)                                │
│  - API de aplicação (autorização central)                │
│  - Serviço de documentos (operações, revisões, snapshots)│
│  - Serviço de colaboração (sugestões, merge, comentários)│
│  - Serviço de notificações (fan-out, digest)             │
│  - Serviço de busca (indexação)                          │
│  - Serviço de exportação (PDF/DOCX)                      │
│  - Gateway realtime (presença, sync Yjs — Bloco 7)       │
│  - Jobs agendados (prazos, digests, snapshots)           │
└───────────────┬───────────────────────┬─────────────────┘
                │                       │
┌───────────────▼──────────┐  ┌─────────▼─────────────────┐
│  PostgreSQL (+ RLS)       │  │  Object Storage (anexos,  │
│  dados + FTS + auditoria  │  │  exportações) — URL        │
│                           │  │  assinada pós-autorização  │
└───────────────────────────┘  └───────────────────────────┘
        │
┌───────▼───────────────────┐
│ Provedor de identidade     │
│ institucional "@mensa"     │
│ (OIDC)                     │
└───────────────────────────┘
```

Serviços são **módulos lógicos** — podem iniciar num único deploy (monólito modular) e ser extraídos depois; os contratos entre módulos ([api-contracts.md](api-contracts.md)) valem desde o início.

## 2. Stack

| Camada | Escolha | Justificativa |
|---|---|---|
| Frontend | React + TypeScript | ecossistema do Tiptap/Yjs; produtividade |
| Editor | **Tiptap (ProseMirror)** | exigência da especificação; schema custom com `blockId` |
| Realtime | **Yjs (CRDT)** + y-prosemirror | exigência da especificação (Bloco 7) |
| API | Node.js + TypeScript | tipo único front/back; integração natural com ProseMirror no servidor (validação de schema e transformação de steps server-side) |
| Banco | **PostgreSQL** | exigência; RLS, FTS, JSONB, integridade |
| Storage | S3-compatível | anexos e exportações |
| Filas/jobs | fila interna no Postgres no início (ex. estilo pg-boss); extraível | menos infraestrutura, mesma transação |
| Exportação | render server-side da árvore de blocos → PDF (HTML+print engine) e DOCX (docx lib) | fidelidade à numeração derivada |

*(Escolhas de produto fixas: Tiptap/ProseMirror, JSON, Yjs, PostgreSQL. Escolhas de conveniência — React, Node — registradas como decisões revisáveis em [decisions.md](decisions.md).)*

## 3. Princípios arquiteturais

1. **Autorização única e central**: funções `can_view` / `can(capability)` implementadas no banco (SQL) e expostas à API; RLS ativa em todas as tabelas de conteúdo; API opera com o contexto do usuário (nunca role que bypassa RLS para ações do usuário).
2. **Documento = árvore de blocos em JSON** com ids permanentes ([document-engine.md](document-engine.md)); nada persistido como HTML.
3. **Versionamento por operações + snapshots** ([editor-versioning.md](editor-versioning.md)); logs append-only.
4. **Nenhum sistema paralelo**: sugestões, versões de trabalho e realtime operam sobre o mesmo modelo de blocos/revisões/permissões.
5. **Eventos de domínio**: toda mutação relevante publica evento → alimenta atividade, notificações, indexação de busca e auditoria de forma consistente (outbox transacional).
6. **Preparado para o Bloco 7 desde o Bloco 2**: o log de operações aceita projeção de updates Yjs; o schema ProseMirror é o mesmo; o gateway realtime é aditivo.

## 4. Fluxo de uma edição (Modo 1)

1. Editor gera steps ProseMirror → cliente envia lote de operações tipadas.
2. API valida: sessão → capacidade `edit` → proteção dos blocos → schema do conteúdo.
3. Transação: apensa operações ao log, atualiza estado atual (`document_nodes`), toca a sessão de edição corrente, grava outbox de eventos.
4. Assíncrono: atividade, notificações, `search_index`.
5. Job encerra sessões inativas → consolida revisão interna com resumo derivado.

## 5. Fluxo de uma sugestão (Modo 2)

1. Cliente cria `change_set` + `change_set_items` referenciando blocos e a revisão-base — **sem tocar `document_nodes`**.
2. Revisões/aprovações conforme contrato.
3. Integração: serializada por documento (advisory lock); reavaliação de aplicabilidade; conflitos → `merge_conflicts` + tela de resolução; aplicação dos itens aceitos como operações numa revisão com origem rastreada.

## 6. Realtime (Bloco 7)

- Gateway WebSocket com autenticação por token; salas por documento (autorização na entrada e revalidação periódica).
- Yjs doc por documento em edição; updates persistidos e projetados em operações/sessões para o histórico.
- Presença e cursores; reconexão com fila local; snapshot Yjs periódico.
- Documentos em modo "somente sugestões" não abrem sala de edição do texto principal.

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
- CI: lint, typecheck, testes unitários/integração/permissões obrigatórios por PR ([implementation-plan.md](implementation-plan.md) §Testes).
- Migrations versionadas e imutáveis (ferramenta única desde o Bloco 1).
- Observabilidade: logs estruturados (sem dados sensíveis), métricas de API e de fila, rastreio de erros.
- Backups: PITR + diários; teste de restauração periódico ([audit-and-security.md](audit-and-security.md) §6).

## 9. Desempenho

- Documento carregado por seções (árvore preguiçosa) para abrir instantaneamente.
- Diffs computados no servidor com cache por par de revisões.
- Snapshots periódicos limitam replay de operações.
- Índices e RLS revisados com `EXPLAIN` nos caminhos quentes (listagens, busca, abertura de documento).
- Agrupamento de notificações e digest para reduzir fan-out.

## 10. Restrições não negociáveis

- PostgreSQL como fonte de verdade única.
- RLS não pode ser desligada em produção.
- Nenhum recurso fora da especificação ([non-goals.md](non-goals.md)).
- Nenhuma fase pode exigir reconstrução do banco: o schema completo de [data-model.md](data-model.md) nasce no Bloco 1.
