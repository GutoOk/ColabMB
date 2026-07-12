# Registro de Decisões — ColabMB

> Decisões técnicas e de produto, com status. Formato: contexto → decisão → consequência. **Pendências reais ficam marcadas como ABERTAS — não inventar respostas.** Nenhum agente altera regra central sem atualizar este arquivo e o documento correspondente.

## Decisões firmadas (pela especificação do produto)

### D-001 — Construção direta rumo ao produto final
**Status:** Firmada. Sem MVP simplificado, piloto ou arquitetura temporária; fases = blocos técnicos ([implementation-plan.md](implementation-plan.md)). **Consequência:** schema completo no Bloco 1; nenhum componente descartável.

### D-002 — PostgreSQL como banco único, com RLS
**Status:** Firmada. **Consequência:** autorização centralizada em funções SQL; RLS em toda tabela de conteúdo; FTS nativo para busca.

### D-003 — Editor ProseMirror/Tiptap, documento em JSON por blocos
**Status:** Firmada. Documento = árvore de blocos com UUID permanente; nunca HTML solto. **Consequência:** âncoras e referências apontam para ids; numeração derivada.

### D-004 — CRDT (Yjs) para colaboração simultânea, no Bloco 7
**Status:** Firmada. **Consequência:** desde o Bloco 2, o log de operações e o schema devem acomodar a projeção de updates Yjs; realtime nunca é sistema paralelo.

### D-005 — Versionamento por operações + snapshots + versões publicadas
**Status:** Firmada. Nada de cópia integral por tecla; sessões viram revisões; snapshots imutáveis; publicadas imutáveis e reconstruíveis.

### D-006 — Sugestões nunca alteram o texto principal antes da integração
**Status:** Firmada (princípio 5 do produto).

### D-007 — Conflito exige decisão humana registrada
**Status:** Firmada. Texto final gravado literalmente; nenhuma resolução silenciosa.

### D-008 — Reações identificadas e sem efeito deliberativo
**Status:** Firmada. Uma substantiva por pessoa/item; nenhuma automação condicionada a contagem.

### D-009 — Login exclusivo "@mensa" via OIDC
**Status:** Firmada (produto). Implementação depende de P-001.

### D-010 — Precedência de permissões em 6 níveis
**Status:** Firmada ([permissions.md](permissions.md) §2); documento restringe, nunca amplia sem o dono.

### D-011 — Vocabulário sem jargão Git na interface
**Status:** Firmada. "Versão de trabalho", "Sugestão de alteração", "Integrar".

### D-012 — Recursos privados respondem 404 (não 403)
**Status:** Firmada (derivada de "não localizar ou inferir"). Nenhuma superfície confirma existência de conteúdo privado.

## Decisões técnicas tomadas nesta documentação (revisáveis)

### D-101 — Monólito modular com contratos internos
**Status:** Adotada. Serviços como módulos lógicos num deploy único, extraíveis depois. **Motivo:** menos infraestrutura sem sacrificar os contratos de [api-contracts.md](api-contracts.md).

### D-102 — Node.js + TypeScript no backend; React no frontend
**Status:** Adotada. **Motivo:** validação/transformação ProseMirror no servidor exige JS; tipo único ponta a ponta. Revisável antes do início do Bloco 1.

### D-103 — Ordenação de blocos por chave fracionária
**Status:** Adotada. Inserções sem renumerar irmãos; simplifica merge e realtime.

### D-104 — Outbox transacional para eventos de domínio
**Status:** Adotada. Consistência entre mutação e efeitos (atividade, notificações, busca, auditoria).

### D-105 — Integrações serializadas por documento (fila/lock)
**Status:** Adotada. Elimina corrida entre integrações concorrentes ([merge-conflicts.md](merge-conflicts.md) §6).

### D-106 — Busca em Postgres FTS (dicionário português) + pg_trgm
**Status:** Adotada. Sem motor externo no escopo inicial; `search_index` com RLS espelhada.

### D-107 — Autoaprovação vedada
**Status:** Adotada. Autor de sugestão não conta como revisor dela (regra fixa de integridade).

### D-109 — Escopo da versão 0.1 implementada (2026-07-03)
**Status:** Registrada. A primeira implementação completa cobre os Blocos 1–6 essenciais: autenticação @mensa.org.br, projetos/contrato/papéis, editor por blocos com sessões/revisões/snapshots/publicação/restauração, comentários ancorados com reancoragem, sugestões com integração seletiva e resolução visual de conflitos, versões de trabalho com diff→sugestão, reações, decisões, tarefas, busca FTS com RLS, notificações no app, caixa de entrada, auditoria. **Simplificações da UI (schema já suporta o completo):** sugestão criada pela interface tem 1 item (multi-item existe via versões de trabalho); sem UI para proteção de blocos e publicação externa; exportação via impressão (DOCX pendente); e-mails/digest pendentes; tempo real (Bloco 7/Yjs) pendente. Detalhes no [README.md](../README.md).

### D-110 — Redesign v0.2: o texto é a interface (2026-07-03)
**Status:** Implementada. Plano em [redesign-plan.md](redesign-plan.md). Design system "tinta sobre papel" (Source Serif 4 no documento, Inter na interface, hairlines, sem caixas em volta do texto); documento como página contínua com coluna de leitura de ~72ch; **hover por bloco** com ações na margem esquerda (comentar/sugerir/destacar) e **indicadores permanentes na margem direita** (nº de comentários/sugestões/cadeado por bloco, clicáveis); painel lateral em abas (Trecho/Sugestões/Atividade); **barra de formatação** (Corpo de texto/Nível 1-3/Citação, negrito/itálico/sublinhado, cor, fonte e tamanho por seleção, listas, níveis de recuo, desfazer/refazer); **zoom 90–150%** e preferências de leitura persistidas; contagem de palavras/tempo de leitura; **cesta de sugestão multi-mudanças** (Camada 3 pela interface); **UI de proteção de bloco**; **publicação externa** com página pública `/publicado/:slug`. Correção do bug `projects_owner_id_fkey` (perfis ausentes de contas pré-migration) via backfill + `ensure_profile()` (migration 6 + autocorreção no login).

### D-111 — Refinamento v0.3 pós-teste ao vivo (2026-07-03)
**Status:** Implementada e verificada no navegador com usuário de teste. (1) **Texto amplo**: página do documento usa a largura total, painel lateral recolhível (toggle no cabeçalho), estrutura visível só em telas ≥1440px; (2) **cabeçalho reorganizado**: título grande em serif, uma linha de meta (status/modo/revisão/salvamento), ações consolidadas em menu ⋯; (3) **faixa de acompanhamento da construção coletiva**: avatares dos participantes, nº de sugestões abertas, nº de comentários em aberto e última atividade — tudo clicável abrindo a aba correspondente do painel; (4) ícones SVG de linha no lugar de emojis (gutter, chips de margem, botões); (5) cartões de sugestão com borda colorida por estado. **Bug crítico corrigido** (encontrado testando a integração ao vivo): `CASE` sem cast para enum em `integrate_change_set`/`resolve_conflict` quebrava a integração — corrigido na migration 6. Fluxos verificados no navegador: login, projeto, documento, edição+autosave, comentário ancorado (chip de margem e contadores atualizando), sugestão criada; integração/conflito dependem da migration 6.

### D-112 — Colaboração dinâmica v0.4 (2026-07-03, verificada ponta a ponta em produção)
**Status:** Implementada (Fase G do [redesign-plan.md](redesign-plan.md)). (G1) **Popover de seleção** — selecionar texto exibe menu flutuante: Comentar · Sugerir · Destacar · Copiar referência; (G2) **referências a trechos** — link `/documentos/:id#b=<bloco>` rola até o bloco e o realça; links internos em comentários viram chips "→ trecho do documento"; (G3) **propostas no texto** — clicar no chip ✎ abre cartão flutuante com o diff (riscado→verde) de cada mudança proposta no bloco, com autor e link; (G4) **histórico por trecho** — aba Trecho mostra quem criou/editou o bloco e em qual revisão; (G5) **"Comparar com o atual"** em um clique no Histórico; (G6) comentários com links clicáveis. **Migration 6 aplicada ao banco de produção** (com a correção do enum). **Ciclo verificado ao vivo**: sugestão → detecção de conflito (bloco mudou) → tela de resolução → "Integrar o texto final" → status Integrada, item "Aceita com edição, entrou na revisão 5", texto atualizado no documento.

### D-113 — Importação de textos com detecção de estrutura (2026-07-04, verificada em produção)
**Status:** Implementada. Botão **"Importar texto"** ao lado de "Criar documento": modal com editor rich — colar de Word/Google Docs/web preserva títulos e listas nativamente; texto puro passa pelo **detector de estrutura** (`web/src/editor/detectStructure.ts`): identifica capítulos/partes/seções (Nível 1), CAIXA ALTA, numeração hierárquica (1 → Nível 1, 2.1 → Nível 2), linhas curtas antes de parágrafos longos (Nível 2), listas de tópicos (-, •, *) e listas numeradas sequenciais; padrões jurídicos (Art., §, inciso) são preservados como parágrafos. Detecção roda automática na primeira colagem sem formatação + botão manual; contadores (palavras/títulos/parágrafos/listas) e preview totalmente editável antes de criar. **Migration 7 aplicada em produção**: corrige bug de RLS em que `INSERT..RETURNING` em `documents` falhava porque a policy de SELECT (`can_view_document`) relia a própria tabela com função STABLE (linha nova invisível no snapshot do comando) — a policy agora avalia `project_id`/`rules` da própria linha (`doc_view_allowed`). Lição registrada: **policies de SELECT nunca devem reler a própria tabela** quando há INSERT..RETURNING no fluxo.

### D-114 — Comentários por revisão, chat aninhado e sugestões com resumo (2026-07-04, verificada em produção)
**Status:** Implementada (migration 8: `comment_anchors.anchored_rev`, `change_sets.summary`). (1) **Trecho selecionado** ganha marca sutil (fundo claro + filete lateral). (2) **Comentários vinculados a revisões**: cada conversa registra a revisão do trecho; se o bloco mudar (comparação com a última revisão que alterou o conteúdo, via `document_operations`), a conversa exibe "rev. N · texto anterior" e fica em leitura — novos comentários valem sempre para o texto atual (a caixa indica "no texto atual (rev. X)"); filtro **Texto atual | Todos** (Todos = ordem cronológica com badges de revisão). (3) **Chat com aninhamento único**: mensagens em bolhas com avatar; "Responder" aninha um nível; responder a uma resposta não aninha — vira resposta ao pai com `@menção` destacada. (4) **Sugestões**: campo **resumo** abaixo do título (exibido nos cartões); ao enviar, **permanece na tela do texto** (toast de confirmação); cartões mostram ícones com nº de comentários e reações. (5) **Reações simplificadas com ícones**: Concordo (👍) · Discordo (👎) · Tenho ressalvas (⚠), mapeadas nos valores existentes do enum (`apoio`/`discordo`/`tenho_ressalvas`; demais valores permanecem válidos no banco).

### D-115 — Navegação em árvore, conversas em 3 níveis e microinterações (2026-07-04)
**Status:** Implementada. (1) **Lateral em árvore**: "Meus projetos" expansível → projetos → textos (carregados sob demanda); seção **"Participo e sigo"** lista projetos de terceiros onde o usuário é participante, autor de sugestão, autor de comentário ou seguidor. (2) **Conversas sobre texto desatualizado** identificadas pelo **fundo âmbar do card** (o atual permanece branco) — a tag "texto atual" foi removida; mantido o selo "rev. N · texto anterior" nos desatualizados. (3) **Estrutura de comentários em 3 níveis**: comentário ao texto (raiz) → respostas de 1º nível (caixa fixa "Responder comentário…" ao final) → subnível (aberto pelo link fino "responder"; respostas a subnível não aninham — recebem `@menção`); mensagens com subnível têm "ver respostas (n)/ocultar respostas" (recolhido por padrão); conversas ordenadas pela movimentação mais recente; envio por **botão-ícone** ou Enter. (4) Removido o tipo "Pergunta" (só Comentário — sem seletor nem tag). (5) **Tooltips em todos os botões de ação** (seguir/deixar de seguir, publicar, resolver, reabrir, reposicionar, marcar obsoleto, integrar, recusar, aprovar, filtros, árvore etc.).

### D-116 — Layout enxuto do editor (2026-07-04, verificado em produção)
**Status:** Implementada, a partir de mockup do usuário. (1) **Cabeçalho em uma linha**: participantes/sugestões/comentários resumidos a ícones compactos com contagem (removida "última atividade"); "/" após o nome do projeto; título grande em serif. (2) **Botão único de cor** na barra de formatação → abre popover com a paleta (a barra cabe na largura do texto). (3) **Fundo branco** na coluna do texto e na caixa de busca. (4) **Rolagens independentes**: a página do documento ocupa a altura da tela; o texto rola dentro de `.doc-scroll` e o painel lateral rola por conta própria — cabeçalho, barra e rodapé ficam fixos. (5) **Estrutura removida do editor** e movida para a **árvore da lateral**: cada texto expande mostrando seus títulos (Nível 1–3, fonte pequena, sem corpo de texto); clicar rola até o trecho e o realça (via hash `#b=` + listener `hashchange`). **Migration 9**: corrigido `pm_text` que duplicava o texto (`$.**.text` em modo lax emitia o nó duas vezes) — voltou à extração recursiva; `text_plain` recalculado em 26 blocos (afetava a estrutura e a busca).

### D-117 — Painel unificado, permissões por texto e moderação (2026-07-04, verificado em produção)
**Status:** Implementada (migration 10). (1) **Painel lateral unificado** (`UnifiedPanel`) substitui as abas Trecho/Sugestões/Atividade: um **compositor no topo** (trecho selecionado com “✕” para virar comentário geral; seletor Comentário/Sugestão; sugestão = justificativa + check “Substituição” que revela o texto proposto pré-preenchido; sem título/resumo/tipo) e um **feed único** de comentários e sugestões ordenado pela **atividade mais recente**. (2) **Cards de sugestão**: justificativa com “ver mais”, reações **só ícone** (Concordo/Discordo/Ressalvas, texto no hover), “ver proposta”, e ações do gestor **Aceitar** (integra; resolve conflito inline) + menu **Editar antes de integrar / Recusar**; recusa com justificativa **opcional** que entra como **comentário destacado** (fundo âmbar). (3) **Editar** próprios comentários e sugestões (mostra “editado em …”); **moderação**: responsáveis apagam comentários (RLS). (4) **Marca de tempo inteligente** (`fmtSmart`): hora no mesmo dia, data em dias anteriores. (5) **Permissões por texto** (`documents.rules.caps` + `doc_cap_ok`): modal “Permissões do texto” (ver/comentar/sugerir/editar, herdar ou restringir) — só restringe, nunca amplia; enforced no `save_document` e nas RLS de sugerir/comentar. (6) **Poderes do projeto editáveis** na aba Regras (matriz de capacidades). (7) Removidos: tipo “Pergunta”, histórico do trecho, título/resumo de sugestão. Chat em 3 níveis mantido (raiz → respostas → subnível com @menção, “ver respostas”).

### D-118 — Reload após integração, sugestão no trecho exato e resolução empilhada (2026-07-04, verificado em produção)
**Status:** Implementada (migration 11 habilita Realtime em `document_nodes`). (1) **Atualização automática do texto**: após integrar/resolver conflito, o editor recarrega o conteúdo em memória (`reloadDocument` + `setContent(false)`), sem sair do documento; além disso, uma assinatura **Supabase Realtime** em `document_nodes` recarrega o texto quando outra pessoa altera — só quando o editor não está focado e não há salvamento em curso, para não atropelar a digitação. (2) **Sugestão no trecho exato**: quando há sub-seleção num bloco de texto simples (parágrafo/título, `$from.depth===1`), a proposta pré-preenche e substitui **apenas o trecho selecionado** via splice (`texto.slice(0,start)+proposto+texto.slice(end)`), preservando o resto do parágrafo; em listas/tabelas cai para o bloco inteiro. O `original_content` guarda o bloco completo, então qualquer mudança concorrente vira **conflito** (decisão humana) — **nunca há perda silenciosa de texto**. O card exibe "trocar "X" por "Y"". (3) **Tela de resolução empilhada**: Texto atual (em cima) → Texto sugerido (embaixo) → caixa de Texto final com **6 linhas**, tanto no painel unificado quanto na página da sugestão. Verificado ao vivo: "documento"→"regimento" trocou só a palavra e o parágrafo atualizou sozinho; resolver de conflito empilhado com textarea de 6 linhas.

### D-119 — Gestão de pessoas, tarefas, notificações mínimas, calendário e pastas (2026-07-04, verificado em produção)
**Status:** Implementada (migration 12). (1) **Gerenciador de membros reutilizável** (`MemberManager`): busca por nome/MB, define papel com **tooltips descritivos** (`roleDescriptions`), remove; usado na aba Participantes, em "Configurações do texto" e no **wizard de criar projeto** (modo rascunho → insere na criação). (2) **Tarefas no painel**: compositor ganha aba **Tarefa** (descrição, responsável, prazo, visível a todos os associados ou só participantes); card de tarefa com status, prazo e **chat interno** (threads com `task_id`), exibido junto a comentários e sugestões, ordenado por atividade. (3) **Filtro** fino de links no topo do feed: Tudo · Tarefas · Comentários · Sugestões. (4) **Notificações mínimas**: comentários comuns **não** notificam; notifica-se sugestão recebida (dono+responsáveis), aceita/rejeitada/respondida, tarefa atribuída/respondida e **@menções** (match do primeiro nome contra membros). Central agrupa por documento; **menções aparecem individualmente**. (5) **Prazos**: `documents.deadline` (em Configurações do texto) + prazo geral do projeto + prazos de tarefas, todos num **calendário mensal** (`/calendario`) com cores por tipo; datas puras tratadas como locais (sem deslize de fuso). (6) **Pastas na lateral**: `user_folders`/`project_placements` (projetos, por usuário) e `document_folders` + `documents.folder_id` (textos, por projeto — dono/responsáveis); criar/renomear/apagar e **arrastar para mover**; apagar pasta manda o conteúdo para a raiz via `on delete set null` (nada é excluído).

### D-120 — Calendário completo, projeto modernizado, mensagens privadas e home de descoberta (2026-07-08, verificado em produção)
**Status:** Implementada (migration 13: `documents.description` + `direct_messages` com RLS/imutabilidade/Realtime + `dm_conversations()`). (1) **Calendário**: visões **Mês | Semana** (semana com células altas), navegação por período, "+N" para dias cheios, e **lista de tarefas em aberto** abaixo (responsável, prazo com atraso em vermelho, mudança de situação inline). (2) **Tela do projeto modernizada**: título serif, stats no cabeçalho (participantes/sugestões/comentários/tarefas), aba Documentos em **grade de cards** com **descrição breve editável inline** (dono/responsáveis), contadores por texto (✎/💬/✓), prazo e última atualização; aba Sugestões corrigida (mostra a justificativa — o título fixo era legado); aba Tarefas removida (tarefas vivem no painel do texto e no calendário). (3) **Mensagens privadas** (`/mensagens`, substitui a caixa de entrada): conversas com últimas mensagens e não-lidas, chat em bolhas (minhas à direita), busca de pessoa para iniciar conversa, envio por Enter/ícone, "lida", **tempo real** via Realtime, badge de não-lidas na lateral; mensagens imutáveis (trigger permite só marcar leitura). (4) **Pendências** consolidadas na página de Notificações (conflitos, sugestões aguardando, versões de trabalho, suas tarefas). (5) **Home de descoberta**: busca em destaque, tags populares, **carrossel de projetos públicos** (com stats), atividade da comunidade; lateral sem seção Explorar e com **botão "+ Criar projeto"** no lugar da caixa de busca.

## Pendências — decisões ABERTAS (não implementar por suposição)

### P-001 — Provedor de identidade "@mensa" [RESOLVIDA em 2026-07-03]
**Decisão do responsável pelo produto:** login por e-mail com domínio **@mensa.org.br** via Supabase Auth (senha e/ou magic link). **Inicialmente não há verificação de número de MB** — o MB é campo opcional do perfil, autodeclarado. A restrição de domínio é aplicada no servidor (trigger no cadastro) e no cliente. Migração futura para OIDC institucional ou verificação de MB contra base de associados permanece possível sem mudança de schema.

### P-002 — Papel de administrador da plataforma [ABERTA]
Quem opera a plataforma acima dos projetos (designar dono em projeto órfão, reverter transferência, suspender conta)? Que órgão da Mensa detém isso e com quais limites de leitura sobre conteúdo privado? A especificação exige "regras administrativas claras", mas não as define.

### P-003 — Acesso à trilha de auditoria completa [ABERTA]
Dono/responsável veem a trilha completa do próprio projeto ou um subconjunto? Auditoria global é acessível a quem, e com que salvaguardas? ([audit-and-security.md](audit-and-security.md) §4)

### P-004 — Efeito do prazo de sugestões sobre sugestões já abertas [ABERTA]
Vencido o prazo: sugestões abertas continuam tramitando (assumido como padrão nesta docs) ou também são congeladas? Configurável por contrato?

### P-005 — Reinício de aprovações após atualização da sugestão [ABERTA]
Atualização da sugestão invalida aprovações anteriores (assumido como padrão) — deve ser configurável por contrato?

### P-006 — Conteúdo de e-mails de notificação em projetos privados [ABERTA]
Minimizar sempre (só título genérico + link) ou permitir preferência por projeto? ([notifications.md](notifications.md) §5)

### P-007 — Política de retenção de notificações e logs técnicos [ABERTA]
Prazos default propostos (90 dias notificações lidas; auditoria indefinida) precisam de validação institucional/legal (LGPD: dados pessoais em logs).

### P-008 — Identidade visual e nome público [ABERTA]
"ColabMB" vs "Mensa Colabora" (a especificação usa ambos). Definir nome de exibição, domínio e identidade antes do Bloco 6. Nesta documentação, o sistema é referido como ColabMB.

### P-009 — Limites operacionais [ABERTA]
Cotas: tamanho máximo de anexo, nº de documentos por projeto, tamanho de documento. Propostas técnicas serão trazidas no Bloco 1; validação pendente.

### P-010 — Hospedagem e operação [RESOLVIDA em 2026-07-03]
**Decisão do responsável pelo produto:** **Supabase** como plataforma (PostgreSQL + Auth + Storage + Realtime), projeto `cyemkwhlcnrewxebxxus` (`https://cyemkwhlcnrewxebxxus.supabase.co`). Frontend estático (Vite/React) hospedável em qualquer CDN.

### D-108 — Arquitetura de aplicação sobre Supabase
**Status:** Adotada (decorrência de P-010). O frontend fala **diretamente com o Supabase** via `@supabase/supabase-js`; a autorização é 100% no banco (RLS + funções SQL), cumprindo "todas as permissões verificadas pelo servidor". Mutações complexas (salvar documento, integrar sugestão, publicar, restaurar, resolver conflito) são **RPCs PostgreSQL** (`SECURITY DEFINER` com verificação interna de permissão) — não há servidor Node intermediário. Isso substitui a camada "API de aplicação" de [technical-architecture.md](technical-architecture.md) pelo par PostgREST+RPCs; os contratos de [api-contracts.md](api-contracts.md) valem como especificação lógica (endpoints ⇔ RPCs/queries equivalentes).

---

**Processo:** para fechar uma pendência, registrar aqui a decisão (quem decidiu, quando, o quê), atualizar os documentos afetados e comunicar no projeto. Para propor mudança em decisão firmada: registrar proposta, impacto e obter aprovação do responsável pelo produto antes de qualquer código.
