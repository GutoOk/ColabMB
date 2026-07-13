# Catálogo da documentação do ColabMB

Não leia esta pasta em sequência. Ela contém requisitos, desenho futuro, descrição
técnica, histórico e memória de execução — categorias que não são intercambiáveis.

## Entrada rápida

- Retomar tarefa: [ai/CURRENT.md](ai/CURRENT.md)
- Localizar código: [ai/SYSTEM-MAP.md](ai/SYSTEM-MAP.md)
- Saber o que existe: [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md)
- Entender banco real: [ai/DATABASE-MAP.md](ai/DATABASE-MAP.md)
- Confirmar decisão/pendência: [decisions.md](decisions.md)

## Autoridade por pergunta

| Pergunta | Fonte |
|---|---|
| O que o usuário pediu agora? | conversa + arquivo da tarefa |
| Qual comportamento o produto deve ter? | documentos normativos + decisões |
| O que já funciona? | código/migrations + `ai/PROJECT-STATE.md` |
| O que está sendo executado? | `ai/CURRENT.md` + tarefa |
| Qual é o schema real? | migrations + `ai/DATABASE-MAP.md` |
| O que é futuro? | roadmaps e seções explicitamente planejadas |

## Documentos normativos

Alteração de regra central exige atualização correspondente.

| Documento | Leia quando |
|---|---|
| [product-specification.md](product-specification.md) | escopo e princípios funcionais globais |
| [non-goals.md](non-goals.md) | avaliar se algo deve existir |
| [permissions.md](permissions.md) | visibilidade, papéis, precedência e segurança |
| [project-contract.md](project-contract.md) | regras configuráveis de projeto |
| [workflow-rules.md](workflow-rules.md) | estados, prazos, aprovação e publicação |
| [legal-terms.md](legal-terms.md) | termos, privacidade e aceite versionado |

## Desenho de domínio e comportamento

Estes documentos incluem alvo de produto. Não prove implementação por eles.

| Documento | Leia quando |
|---|---|
| [domain-model.md](domain-model.md) | entidades e invariantes conceituais |
| [document-engine.md](document-engine.md) | blocos, âncoras, proteção, anexos e exportação |
| [editor-versioning.md](editor-versioning.md) | revisões, snapshots, publicação e restauração |
| [collaboration-engine.md](collaboration-engine.md) | sugestões, comentários, tarefas, decisões e reações |
| [merge-conflicts.md](merge-conflicts.md) | integração, conflitos e atualização de sugestões |
| [notifications.md](notifications.md) | eventos, agrupamento e privacidade |
| [search-and-references.md](search-and-references.md) | busca e referências entre documentos |
| [audit-and-security.md](audit-and-security.md) | segurança, auditoria, privacidade e continuidade |
| [ux-flows.md](ux-flows.md) | fluxos/telas alvo e linguagem da interface |

## Técnica e contratos

| Documento | Natureza |
|---|---|
| [technical-architecture.md](technical-architecture.md) | arquitetura Supabase atual + evolução planejada |
| [data-model.md](data-model.md) | modelo conceitual misto; migrations vencem no SQL real |
| [api-contracts.md](api-contracts.md) | contratos lógicos; implementação efetiva usa queries/RPCs |

## Recursos acrescentados

| Documento | Conteúdo |
|---|---|
| [admin-and-moderation.md](admin-and-moderation.md) | admin, Gmail temporário, bans e bloqueio bilateral |
| [attachments-links.md](attachments-links.md) | anexos por links, pastas e soft delete |

## Decisão, roadmap e histórico

| Documento | Natureza |
|---|---|
| [decisions.md](decisions.md) | decisões vigentes e perguntas abertas |
| [implementation-plan.md](implementation-plan.md) | roadmap histórico de longo prazo; não é tarefa ativa |
| [redesign-plan.md](redesign-plan.md) | registro histórico do redesign v0.2–v0.4 |
| [archive/release-history.md](archive/release-history.md) | marcos implementados e migrations associadas |

## Regras de manutenção

- Requisito e estado implementado são atualizados separadamente.
- Não crie documento novo se uma seção curta em documento existente resolver.
- Não copie contexto entre arquivos; use links e uma autoridade clara.
- Decisão aberta não é preenchida por suposição.
- Roadmap nunca recebe checkpoint de sessão; tarefas vivem em `ai/tasks/`.
- Documentação grande deve ter cabeçalho que indique se é normativa, descritiva,
  implementação atual ou histórica.
