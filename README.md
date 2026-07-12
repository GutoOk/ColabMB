# ColabMB — Sistema de Construção Coletiva de Documentos

Plataforma interna da Mensa Brasil para construir, revisar, discutir, aprovar e publicar documentos coletivamente. Especificação completa em [docs/](docs/README.md).

## Estrutura

```
docs/        Fonte de verdade (19 documentos técnicos)
supabase/    Migrations SQL (schema completo + RLS + RPCs) e config da CLI
web/         Aplicativo web (Vite + React + TypeScript + Tiptap + Supabase)
```

## O que está implementado

- **Autenticação** exclusiva `@mensa.org.br` (senha ou link por e-mail), com restrição de domínio aplicada no servidor (trigger no cadastro). MB é campo opcional do perfil.
- **Projetos** com Contrato de Colaboração (wizard em 4 passos): visibilidade (privado/compartilhado/público interno), matriz de capacidades por papel, regras de funcionamento (aprovação obrigatória, nº de revisores, prazos de sugestões/comentários, discussão mínima), Guia do Projeto, participantes e papéis (dono, responsável, editor, revisor, colaborador, leitor).
- **Documentos por blocos** com id permanente (Tiptap/ProseMirror): edição rica, salvamento automático agrupado em sessões → revisões internas com resumo; snapshots; marcos; comparação por bloco; restauração que **cria nova revisão** (nunca apaga); versões oficiais publicadas **imutáveis**; exportação/impressão registrada.
- **Colaboração**: comentários e perguntas ancorados a blocos (com reancoragem e estado "precisa de reposicionamento"), sugestões de alteração (substituir/remover/incluir) que **não alteram o texto principal**, pareceres de revisão (aprovar/pedir ajustes/recomendar rejeição, autoaprovação vedada), integração seletiva com **detecção de conflito por bloco e tela de resolução humana**, atualização de sugestões antigas preservando a discussão, reações identificadas (8 tipos substantivos, uma por pessoa), seguidores, decisões imutáveis, tarefas com prazo.
- **Versões de trabalho**: cópia vinculada ao documento, comparação com o principal, solicitação de integração (diff vira sugestão), encerramento.
- **Busca** full-text (português) sobre projetos, documentos, sugestões, comentários, decisões e tarefas — **filtrada por RLS**.
- **Notificações** com central no app; **caixa de entrada** com filas de pendências; feed de atividade; **auditoria** append-only.
- **Segurança**: RLS em todas as tabelas; toda mutação complexa via RPCs `SECURITY DEFINER` com verificação interna; recursos privados invisíveis (busca, feed, notificações).

## Colocar no ar (passo a passo)

As migrations **ainda não foram aplicadas** ao projeto Supabase `cyemkwhlcnrewxebxxus` — aplicá-las exige credencial que só o operador possui (senha do banco ou access token). Faça uma vez:

```powershell
cd "C:\Users\okjur\antigravity\ColabMB - Claude"
npx supabase login                                   # abre o navegador
npx supabase link --project-ref cyemkwhlcnrewxebxxus # pede a senha do banco
npx supabase db push                                 # aplica as 5 migrations
```

Depois, no painel do Supabase (Authentication → Providers → Email):
1. Confirme que **Email** está habilitado (senha e magic link).
2. Em **URL Configuration**, adicione a URL do app (em dev: `http://localhost:5173`).
3. Opcional: desabilite "Confirm email" para entrar sem confirmação durante testes.

### Rodar o app

```powershell
cd web
npm install
npm run dev        # http://localhost:5173
```

Crie `web/.env` a partir de `web/.env.example` com a URL e a chave publicável do Supabase.

### Publicar o frontend

`npm run build` gera `web/dist/` — hospedável em qualquer CDN (Vercel, Netlify, Cloudflare Pages). Configure as mesmas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` e adicione a URL pública nas Redirect URLs do Supabase Auth.

## v0.2 — Redesign "o texto é a interface" (2026-07-03)

Plano em [docs/redesign-plan.md](docs/redesign-plan.md); decisão D-110. Destaques:

- Documento como **página contínua** (serif de qualidade, coluna ~72ch, sem caixas) — dá para escrever de um bilhete a um livro.
- **Hover por bloco**: ações sutis na margem esquerda (💬 comentar · ✎ sugerir · ⚑ destacar); **chips na margem direita** por bloco mostrando comentários/sugestões/proteção, clicáveis.
- **Barra de formatação**: estilos (Corpo de texto, Nível 1–3, Citação), negrito/itálico/sublinhado, cor, fonte e tamanho por seleção, listas de tópicos/numeradas, níveis de recuo, desfazer/refazer.
- **Zoom** (90–150%) + preferência de fonte do documento persistidas; contagem de palavras e tempo de leitura.
- Painel lateral em abas: Trecho · Sugestões (com autor/estado) · Atividade.
- **Sugestões multi-mudanças** ("Adicionar e continuar" agrupa alterações numa cesta antes de enviar).
- **Proteção de blocos com UI** (Livre/Orientado/Protegido) e **publicação externa** com página pública `/publicado/:slug`.
- Correção do erro `projects_owner_id_fkey` (contas criadas antes das migrations não tinham perfil): backfill + `ensure_profile()`.

> **Importante:** a migration `20260703120000_fixes_and_features.sql` precisa ser aplicada (via `npx supabase db push` ou colando o conteúdo no SQL Editor do painel — ela é idempotente). Além do bug do FK, ela corrige um erro de enum que **quebrava a integração de sugestões** (`column "status" is of type change_item_status...`).

### v0.3 — refinamento pós-teste ao vivo (D-111)

Testado no navegador com usuário real: texto em largura total com painel recolhível; cabeçalho com título serif e menu ⋯; **faixa de acompanhamento** (participantes, sugestões abertas, comentários em aberto, última atividade — clicáveis); ícones profissionais; cartões de sugestão com cor por estado.

### v0.4 — colaboração dinâmica (D-112) ✅ migration 6 aplicada em produção

- **Popover de seleção**: selecionar texto → Comentar · Sugerir · Destacar · Copiar referência, sem sair do texto.
- **Referências a trechos**: link direto para qualquer bloco (`#b=<id>`), com rolagem e realce; em comentários, viram chips "→ trecho do documento".
- **Propostas visíveis no texto**: chip ✎ do bloco abre cartão com o diff de cada mudança proposta (riscado → verde), autor e link para a sugestão.
- **Histórico por trecho**: quem criou/editou cada bloco, em qual revisão — controle de versão por parágrafo.
- **Comparar com o atual** em um clique no Histórico.
- **Ciclo verificado ponta a ponta em produção**: sugestão → conflito detectado → resolução humana → integrada na revisão 5 → texto atualizado.

### v0.5 — importação de textos (D-113) ✅ verificada em produção

**"Importar texto"** ao lado de "Criar documento": cole qualquer texto (Word, Google Docs, web ou texto puro). Formatação rica preserva títulos e listas automaticamente; texto puro passa pelo **detector de estrutura** (capítulos, numeração hierárquica, CAIXA ALTA, listas). Preview editável, contadores e criação em um clique — o documento nasce em blocos, pronto para a construção colaborativa. Inclui migration 7 (correção de RLS em `INSERT..RETURNING` na tabela `documents`).

### v0.6 — comentários por revisão e chat (D-114) ✅ verificada em produção

Trecho selecionado com marca sutil; **comentários vinculados à revisão do trecho** (conversas sobre texto antigo ficam marcadas "rev. N · texto anterior" e em leitura; filtro *Texto atual | Todos* com ordem cronológica); **chat com aninhamento único** (responder aninha; responder a resposta vira `@menção`); sugestões com **resumo** no cartão, envio **sem sair do texto**, e cartões com contadores de comentários e reações; **reações com ícones**: Concordo · Discordo · Tenho ressalvas. Migration 8 aplicada.

### v0.7 — navegação em árvore e conversas em níveis (D-115)

Lateral com **Meus projetos → textos** expansíveis e **"Participo e sigo"** (projetos onde você comenta, sugere ou segue); conversas sobre texto desatualizado com **fundo âmbar** (sem tags); comentários em **3 níveis** (raiz → respostas → subnível com `@menção`, "ver respostas", links finos "responder", envio por ícone); só Comentário (sem Pergunta); **tooltips em todos os botões de ação**.

### v0.8 — layout enxuto do editor (D-116)

Cabeçalho em uma linha (ícones compactos, "/" após o projeto); botão único de cor com popover; fundo branco no texto e na busca; **rolagens independentes** (texto e painel, tudo cabe na tela); **estrutura movida para a árvore lateral** (títulos expansíveis por nível, sem corpo — clique rola até o trecho). Migration 9 corrige duplicação de texto do `pm_text` (afetava estrutura e busca).

### v0.9 — painel unificado, permissões por texto e moderação (D-117)

Painel lateral unificado (compositor comentário/sugestão no topo + feed único ordenado pela atividade mais recente); sugestões sem título/resumo (justificativa + check “Substituição” + texto proposto), reações só ícone, ações do gestor (aceitar/editar antes de integrar/recusar com motivo → comentário destacado); **editar** comentários e sugestões, **moderação** (responsáveis apagam), **datas inteligentes** (hora hoje, data antes); **permissões por texto** (modal ver/comentar/sugerir/editar) e **poderes do projeto editáveis**. Migration 10 aplicada.

### v0.10 — atualização em tempo real, sugestão no trecho exato, resolução empilhada (D-118)

Após integrar/resolver, o texto **atualiza sozinho** (sem reabrir); **Supabase Realtime** reflete mudanças de outras pessoas quando você não está digitando. Sugestões substituem **apenas o trecho selecionado** (splice seguro que preserva o parágrafo; mudança concorrente vira conflito, sem perda de texto). Tela de resolução **empilhada** (atual em cima, sugerido embaixo) com caixa final de 6 linhas. Migration 11 aplicada.

### v0.11 — pessoas, tarefas, notificações, calendário e pastas (D-119)

**Gerenciador de membros** com papéis (tooltips descritivos) na aba Participantes, nas Configurações do texto e no wizard. **Tarefas** delegáveis no painel (responsável, prazo, pública/restrita, chat interno) ao lado de comentários e sugestões, com **filtro** Tudo/Tarefas/Comentários/Sugestões. **Notificações mínimas** (sugestão recebida/aceita/rejeitada/respondida, tarefa, @menções — sem comentários; agrupadas por documento, menções individuais). **Calendário** de prazos (projeto, texto e tarefas). **Pastas** na lateral para projetos (por usuário) e textos (por projeto), com arrastar-para-mover; apagar pasta joga tudo na raiz sem excluir nada. Migration 12 aplicada.

### v0.12 — calendário completo, projeto modernizado, mensagens privadas e home de descoberta (D-120)

Calendário com visões **Mês/Semana** e lista de tarefas abaixo; tela do projeto com **cards de documentos** (descrição editável inline, contadores ✎/💬/✓, prazo) e stats no cabeçalho; **Mensagens privadas** em tempo real (`/mensagens`, substitui a caixa de entrada, com badge de não-lidas); **Pendências** consolidadas na página de Notificações; **home de descoberta** (busca em destaque, tags, carrossel de projetos públicos, atividade da comunidade); lateral com botão "+ Criar projeto" e sem seção Explorar. Migration 13 aplicada.

### v0.13 — auditoria de segurança + foto de perfil (D-121) ⚠️ migration 14 pendente de aplicação

Correções da auditoria completa de 2026-07-09 (`supabase/migrations/20260709000000_security_and_fixes.sql` — **aplicar antes de usar esta versão do frontend**, pois `save_document` ganhou o parâmetro `p_base_seq`):

- **Segurança:** convite não concede papel `owner` (escalação); campos estruturais de conversas/comentários/sugestões imutáveis por trigger (impedia mover thread de contexto e forjar o selo "motivo da recusa"); reforço do trigger de domínio @mensa.org.br.
- **Edição concorrente:** `save_document(p_base_seq)` recusa gravação sobre revisão alheia mais nova — o cliente recarrega em vez de sobrescrever silenciosamente; aviso `beforeunload` com save pendente; canal Realtime do editor estável (não é mais recriado a cada save); **fim do autosave fantasma** na abertura do documento (criava revisões vazias).
- **Sugestões:** integração preserva a **formatação** do restante do parágrafo (splice em nível ProseMirror com marks); autor é **notificado** quando a sugestão entra em conflito; "Editar antes de integrar" virou editor inline (sem `prompt()`); recusa com motivo opcional unificada; validação impede sugestão de substituição sem texto proposto.
- **Busca:** `f_unaccent` imutável + índices GIN em todos os alvos do `search_all`.
- **Notificações:** badge em tempo real (Realtime em `notifications`); Pendências filtradas por onde você é dono/responsável; novos rótulos (`change_set_conflicted`, `conflict_returned`).
- **Foto de perfil:** upload com **editor de recorte** (zoom/arrasto, saída circular), compressão automática (256×256 JPEG, ~10–20 KB) no bucket `avatars` do Storage, suporte a **.heic/.heif** (conversão no navegador, carregada sob demanda); campo de URL externa removido.
- **Correções menores:** publicar versão via modal; prazos de sugestão/comentário valem até o fim do dia local; filtros de busca de pessoas tolerantes a pontuação; link de tarefa da busca; contadores da home; página de versão de trabalho sem flash de "não encontrada"; código morto removido (InboxPage, SuggestModal, TasksTab).

## Limitações conhecidas (registradas para blocos futuros)

- Exportação = impressão do navegador (PDF via "Salvar como PDF"), com registro em `exports`; DOCX pendente.
- E-mail de notificação e resumo diário pendentes (a central no app funciona).
- Edição simultânea em tempo real (CRDT/Yjs — Bloco 7) pendente; para trabalho paralelo intenso, use versões de trabalho.

## Verificações de segurança essenciais (docs/audit-and-security.md §9)

Após aplicar as migrations, valide com dois usuários de teste: projeto privado invisível para não-convidado (busca, URL direta, notificações); colaborador comenta mas não edita; sugestão não altera o texto antes da integração; restauração não apaga versões posteriores.
