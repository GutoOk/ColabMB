# docs/ — Fonte de Verdade do ColabMB (Mensa Colabora)

Documentação técnica completa, criada antes de qualquer código. **Nenhum agente pode alterar regras centrais sem atualizar o documento correspondente aqui.**

## Ordem de leitura sugerida

| # | Documento | Conteúdo |
|---|---|---|
| 1 | [product-specification.md](product-specification.md) | Especificação funcional consolidada (conceito, princípios, fluxos, critérios de sucesso) |
| 2 | [non-goals.md](non-goals.md) | O que o sistema deliberadamente não faz |
| 3 | [domain-model.md](domain-model.md) | Entidades, relacionamentos e invariantes |
| 4 | [permissions.md](permissions.md) | Visibilidade, papéis, capacidades, precedência, RLS |
| 5 | [project-contract.md](project-contract.md) | Contrato de Colaboração do Projeto + Guia do Projeto |
| 6 | [document-engine.md](document-engine.md) | Árvore de blocos, ids permanentes, âncoras, proteções, anexos |
| 7 | [editor-versioning.md](editor-versioning.md) | Operações, sessões, revisões, snapshots, publicação, restauração, versões de trabalho |
| 8 | [collaboration-engine.md](collaboration-engine.md) | Sugestões, comentários, tarefas, decisões, reações, seguidores |
| 9 | [merge-conflicts.md](merge-conflicts.md) | Detecção e resolução de conflitos; atualização de sugestões antigas |
| 10 | [workflow-rules.md](workflow-rules.md) | Estados, prazos, aprovações, congelamento, arquivamento, publicação |
| 11 | [notifications.md](notifications.md) | Assinaturas, eventos, agrupamento, privacidade |
| 12 | [search-and-references.md](search-and-references.md) | Busca com permissões; referências entre documentos |
| 13 | [audit-and-security.md](audit-and-security.md) | Regras de segurança, auditoria, privacidade, continuidade |
| 14 | [ux-flows.md](ux-flows.md) | Telas, navegação, fluxos ponta a ponta, responsividade, acessibilidade |
| 15 | [technical-architecture.md](technical-architecture.md) | Stack, módulos, fluxos técnicos, restrições |
| 16 | [data-model.md](data-model.md) | Schema PostgreSQL completo + estratégia de RLS |
| 17 | [api-contracts.md](api-contracts.md) | Contratos REST/WS entre frontend, backend e banco |
| 18 | [decisions.md](decisions.md) | Decisões firmadas, adotadas e **pendências abertas** |
| 19 | [implementation-plan.md](implementation-plan.md) | Blocos 1–7, papéis de agente, testes, sequência prática |
| 20 | [admin-and-moderation.md](admin-and-moderation.md) | Administrador geral (/admin), acesso temporário @gmail, ban de login, bloqueio entre usuários |
| 21 | [attachments-links.md](attachments-links.md) | Aba Anexos do projeto: links em pastas (árvore), miniaturas, soft delete |

> Trabalho em andamento mais recente: ver `PLANO-IMPLANTACAO.md` na **raiz** do
> repositório (checklist com o que já foi aplicado e o que falta).

## Regras do repositório de documentação

- Construção **direta rumo ao produto final** — sem MVP simplificado, piloto ou arquitetura temporária.
- Nenhuma fase pode exigir refazer o banco: o schema completo nasce no Bloco 1.
- Decisões realmente abertas ficam marcadas em [decisions.md](decisions.md) — não inventar respostas.
- Não criar recursos fora da especificação.
