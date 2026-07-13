# Tarefa 2026-07-13-seguranca-termos-busca

- **Status:** active
- **Atualizada em:** 2026-07-13 00:00 America/Sao_Paulo
- **Sessão atual:** Codex
- **Pedido:** concluir Termos/M18, reparar histórico de migrations, endurecer Supabase,
  publicar `link-preview`, testar RLS/Termos, melhorar busca e avaliar Yjs/CRDT.
- **Critério de conclusão:** mudanças locais/remotas validadas, documentação atualizada,
  workspace commitado e enviado; limitações reais registradas.

## Escopo

- **Inclui:** frontend, migrations novas, RLS/RPC, Edge Function, testes focais,
  documentação jurídica/técnica e Git.
- **Não inclui:** remoção destrutiva de dados nem implementação de Yjs se a avaliação
  mostrar complexidade desproporcional ao produto atual.
- **Documentos relevantes:** [Termos](2026-07-12-termos-de-uso.md),
  [mapa de banco](../DATABASE-MAP.md), [estado](../PROJECT-STATE.md).
- **Arquivos em edição:** `supabase/`, `web/`, `.gitignore`, `docs/ai/`,
  `docs/legal-terms.md` e documentação diretamente afetada.

## Estado verificado

- Workspace contém revisão documental concluída e implementação local dos Termos,
  ambos ainda sem commit.
- M18 existe localmente; último registro conhecido do remoto continha apenas M15-M17.
- A conexão Supabase do app negou `get_project_url`; CLI local ainda será verificada.
- CLI `2.109.1` autenticada lista apenas NLoop/ChapeuSeletor; o projeto esperado não
  pertence à sessão. Nenhuma consulta ou escrita foi feita no projeto errado.
- Docker Desktop não inicia, portanto os testes pgTAP não podem rodar localmente nesta máquina.

## Plano

- [ ] Aplicar M18 e reconciliar histórico remoto (preparado; bloqueado por autenticação)
- [x] Corrigir localmente grants/search_path/RLS/extensões/contadores/projetos órfãos
- [ ] Executar testes focais de RLS/Termos (criados; bloqueados por Docker/remoto)
- [ ] Publicar `link-preview` (código revisado; deploy/bundle bloqueados por autenticação)
- [x] Ampliar busca sem degradar segurança
- [x] Avaliar Yjs/CRDT e registrar decisão fundamentada
- [x] Rodar build/parser/docs e atualizar estado; commit/push será feito nesta sessão

## Decisões

- Correções de schema serão migrations novas; migrations existentes não serão editadas.
- A migration de Termos ainda não aplicada pode ser endurecida antes da primeira aplicação.
- Yjs/CRDT foi adiado: conflita com a fonte de verdade atual (RPCs, revisões e auditoria)
  e exigiria persistência/compactação/autorização/reconciliação antes de ser seguro.

## Efeitos externos

- Supabase app/MCP, projeto solicitado: leitura de URL negada por permissão; nenhum dado alterado.
- Supabase CLI: conta autenticada não contém `cyemkwhlcnrewxebxxus`; operação interrompida.
- Docker Desktop: tentativa de inicialização falhou; nenhum banco local criado.

## Checkpoint

- **Último resultado:** build, parser SQL, documentação e diff passaram; pacote local pronto.
- **Próxima ação exata:** autenticar a CLI Supabase na conta que contém
  `cyemkwhlcnrewxebxxus`, executar `scripts/repair-supabase-migration-history.ps1 -Apply`,
  revisar `migration list`, aplicar M18/M19, publicar `link-preview` com JWT e rodar
  `supabase test db --linked supabase/tests` + advisors.
- **Bloqueio:** conector sem permissão, CLI na conta errada e Docker local indisponível.

## Encerramento

- **Resultado final:** pendente
- **Validações:** pendentes
- **Commit/PR/deploy:** pendente, solicitado
- **Pendências residuais:** pendentes
