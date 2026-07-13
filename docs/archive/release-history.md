# Histórico compacto de entregas

Registro para rastrear por que arquivos/migrations existem. Não é roadmap nem tarefa
ativa. Estado atual consolidado: [../ai/PROJECT-STATE.md](../ai/PROJECT-STATE.md).

| Marco | Data | Entrega principal | Migration |
|---|---|---|---|
| D-109 / v0.1 | 2026-07-03 | fundação, documentos, colaboração, RLS e RPCs | M1–M5 |
| D-110 / v0.2 | 2026-07-03 | redesign “texto é a interface”, proteção e publicação externa | M6 |
| D-111 / v0.3 | 2026-07-03 | refinamento do editor e cartões de colaboração | — |
| D-112 / v0.4 | 2026-07-03 | popover, referências a trechos, propostas e conflito ponta a ponta | M6 verificada |
| D-113 / v0.5 | 2026-07-04 | importação com detecção de estrutura e correção de RLS | M7 |
| D-114 / v0.6 | 2026-07-04 | comentários por revisão, chat e resumo de sugestões | M8 |
| D-115 / v0.7 | 2026-07-04 | árvore lateral e conversas em níveis | — |
| D-116 / v0.8 | 2026-07-04 | layout enxuto, outline e correção `pm_text` | M9 |
| D-117 / v0.9 | 2026-07-04 | painel unificado, permissões por texto e moderação | M10 |
| D-118 / v0.10 | 2026-07-04 | Realtime de recarga, seleção exata e resolução empilhada | M11 |
| D-119 / v0.11 | 2026-07-04 | membros, tarefas, notificações, calendário e pastas | M12 |
| D-120 / v0.12 | 2026-07-08 | calendário completo, cards, DMs e home | M13 |
| D-121 / v0.13 | 2026-07-09 | segurança, concorrência, busca e avatar | M14 |
| D-122 | 2026-07-12 | admin, Gmail temporário, bloqueios e anexos por links | M15–M17 |
| Termos | 2026-07-12 | página, gate e aceite versionado; tarefa ainda ativa | M18 local |

## Lições permanentes

- Policies de `SELECT` que releem a própria tabela podem quebrar
  `INSERT ... RETURNING`; M7 substituiu esse padrão em documentos.
- `save_document(p_base_seq)` impede sobrescrita silenciosa; frontend e schema devem
  evoluir juntos.
- Migrations posteriores redefinem funções; nunca deduza implementação pela primeira
  ocorrência de uma função.
- Verificação “em produção” registrada historicamente não substitui teste atual após
  mudança posterior.

Histórico textual mais detalhado permanece recuperável pelo Git anterior à revisão
documental de 2026-07-13.

