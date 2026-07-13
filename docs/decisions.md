# Decisões vigentes e perguntas abertas

Este arquivo registra decisões que orientam trabalho futuro. Detalhes de versões já
entregues foram movidos para [archive/release-history.md](archive/release-history.md)
para evitar reler changelog ao procurar uma regra.

## Decisões de produto

| ID | Decisão | Estado |
|---|---|---|
| D-001 | Construção direta rumo ao produto final; etapas técnicas não são produtos descartáveis | vigente |
| D-002 | PostgreSQL é a fonte relacional única, protegido por RLS | vigente |
| D-003 | Documento em JSON ProseMirror/Tiptap com blocos identificados | vigente |
| D-004 | Colaboração simultânea futura usa Yjs sobre o mesmo modelo | planejada |
| D-005 | Versionamento combina operações, revisões, snapshots e versões publicadas | vigente |
| D-006 | Sugestão nunca altera o principal antes da integração | vigente |
| D-007 | Conflito exige decisão humana registrada | vigente |
| D-008 | Reações são identificadas e não têm efeito deliberativo automático | vigente |
| D-009 | Acesso normal é restrito ao domínio Mensa; Gmail é exceção temporária controlada | vigente com exceção temporária |
| D-010 | Permissões obedecem à precedência definida em `permissions.md` | vigente |
| D-011 | Interface evita jargão Git como branch, fork e pull request | vigente |
| D-012 | Conteúdo privado não deve revelar existência a quem não tem acesso | vigente |

## Decisões técnicas

| ID | Decisão | Estado/observação |
|---|---|---|
| D-101 | Módulos lógicos com contratos internos | vigente; implementados principalmente em banco/frontend |
| D-102 | React no frontend | vigente; a parte “backend Node” original foi superada por D-108 |
| D-103 | Ordenação de blocos deve preservar identidade e permitir inserções | vigente; confirme implementação antes de ampliar |
| D-104 | Eventos relevantes devem alimentar atividade/auditoria de modo consistente | vigente; outbox geral ainda é alvo, não realidade completa |
| D-105 | Integrações concorrentes do mesmo documento devem ser serializadas | vigente |
| D-106 | Busca usa PostgreSQL FTS, `unaccent` e `pg_trgm` | implementada |
| D-107 | Autor não autoaprova a própria sugestão | vigente |
| D-108 | SPA fala diretamente com Supabase; autorização por RLS/RPC; Edge Functions pontuais | implementada |

### D-108 — consequência arquitetural

Não existe API Node intermediária. “Endpoints” em `api-contracts.md` são contratos
lógicos equivalentes a queries/RPCs. Mutações complexas validam autorização dentro
do PostgreSQL; frontend nunca decide permissão sozinho.

## Marcos entregues

D-109 a D-122 são registros de implementação, não decisões a reler em cada tarefa.
Resumo e migrations: [archive/release-history.md](archive/release-history.md).

## Decisões resolvidas

### P-001 — identidade [resolvida em 2026-07-03]

Supabase Auth por e-mail do domínio `@mensa.org.br`, com senha/magic link e Google.
MB é campo opcional autodeclarado. O acesso Gmail de testes é exceção temporária
posterior, documentada em `admin-and-moderation.md`.

### P-010 — hospedagem/backend [resolvida em 2026-07-03]

Supabase (`cyemkwhlcnrewxebxxus`) fornece PostgreSQL, Auth, Storage e Realtime.
Frontend Vite é estático e hospedável em CDN.

## Perguntas ainda abertas

### P-002 — governança do administrador [parcialmente resolvida]

`augusto.okada@mensa.org.br` é o administrador geral inicial. Pode suspender login,
operar Gmail temporário, consultar usuários/atividade e restaurar anexos apagados;
isso não concede leitura geral de projetos privados. Falta definir órgão responsável,
substituição formal e tratamento institucional de projeto órfão.

### P-003 — acesso à auditoria completa [aberta]

Definir quais eventos completos dono/responsável veem no projeto e quais eventos
globais o admin pode consultar sem violar privacidade. A visão agregada atual de
atividade de usuário não resolve essa política.

### P-004 — prazo e sugestões já abertas [aberta]

Ao vencer o prazo, sugestões existentes continuam tramitando ou congelam? Isso será
configurável por contrato?

### P-005 — aprovações após atualizar sugestão [aberta]

O comportamento proposto é invalidar aprovações anteriores, preservando o histórico.
Decidir se poderá ser configurável.

### P-006 — conteúdo de e-mail privado [aberta]

Definir se e-mails sempre mostram apenas mensagem genérica/link ou se haverá opção
por sensibilidade do projeto.

### P-007 — retenção [aberta]

Validar institucional/juridicamente prazos para notificações e logs com dados pessoais.

### P-008 — nome e identidade visual [aberta]

Definir nome público entre “ColabMB” e “Mensa Colabora”, domínio e identidade.

### P-009 — limites operacionais [aberta]

Definir cotas de anexo, documento, projeto e uso antes de operação ampla.

## Como registrar nova decisão

Use novo ID, data, autor da decisão, contexto, decisão e consequência. Mudança de
decisão vigente deve marcar a anterior como superada; nunca reescreva o passado.
Entrega de versão vai para `archive/release-history.md`, não para este arquivo.
