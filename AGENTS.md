# AGENTS.md — contrato operacional do ColabMB

Canônico para qualquer IA. Adaptadores como `CLAUDE.md` apenas apontam para este
arquivo. A solicitação atual do usuário prevalece sobre procedimentos daqui; regras
de segurança e autorização externa continuam obrigatórias.

## 1. As três fontes de verdade

- **Intenção do produto:** especificações normativas e decisões em `docs/`.
- **Realidade implementada:** código, migrations e serviço remoto verificado.
- **Andamento do trabalho:** `docs/ai/CURRENT.md` e o arquivo da tarefa.

Não use uma fonte no lugar da outra. Código divergente não altera silenciosamente um
requisito; documento aspiracional não prova que uma funcionalidade existe.

## 2. Início ou retomada de trabalho

1. Rode `git status --short` e preserve mudanças existentes.
2. Leia `docs/ai/CURRENT.md`.
3. Se houver tarefa correspondente, leia só aquele arquivo:
   - `active`: continue da **Próxima ação exata**;
   - `blocked`: retome apenas se a condição de desbloqueio mudou;
   - `completed`: não reimplemente sem novo pedido.
4. Use `docs/ai/SYSTEM-MAP.md` para localizar código e `docs/README.md` para abrir
   somente os documentos temáticos necessários.
5. Confirme por busca dirigida antes de editar. Não leia todo o repositório.

Se uma sessão caiu, não presuma que o último checkbox representa o filesystem:
confira diff, arquivos e validação barata; finalize o que já estiver pronto.

## 3. Memória operacional entre IAs

- Trabalho pequeno e de uma etapa não cria arquivo de tarefa.
- Trabalho longo, estrutural, remoto ou interrompível usa
  `docs/ai/tasks/AAAA-MM-DD-descricao.md`, baseado em `TASK-TEMPLATE.md`.
- O caminho da tarefa é permanente: **nunca mover ou renomear ao concluir**. O campo
  `Status` é canônico; `CURRENT.md` é apenas índice.
- Atualize a tarefa em marcos, não a cada comando. Registre fatos verificados,
  decisões, arquivos em edição, efeitos externos, último resultado e próxima ação.
- `CURRENT.md` contém somente tarefas `active`/`blocked` e até cinco conclusões
  recentes. Tarefas antigas continuam pesquisáveis em `tasks/`.
- Antes de tocar arquivo já listado por outra tarefa ativa, verifique se há sessão
  concorrente. No mesmo worktree, não faça edições sobrepostas.
- Detalhes e recuperação de falhas: `docs/ai/README.md`.

## 4. Regras de mudança

- Faça a menor mudança coerente com o pedido; investigue a causa antes de fallback.
- Antes de criar helper, tipo, componente, RPC ou CSS, procure o equivalente.
- Convenções: UI/rotas em pt-BR; tipos em `web/src/lib/types.ts`; RPCs compartilhadas
  em `web/src/lib/api.ts`; estilos globais em `web/src/styles.css`.
- Blocos `TEMPORÁRIO (...)` são intencionais; só remova por pedido explícito e pelo
  procedimento do documento temático.
- Migration aplicada é imutável. Alteração nova usa novo arquivo timestampado e
  idempotente; nunca ajuste o passado para representar o presente.
- Preserve mudanças alheias no worktree. Não faça refactor lateral para “limpar”.

## 5. Supabase — regra crítica

- Projeto esperado: `cyemkwhlcnrewxebxxus`, também em `supabase/config.toml`.
- Use somente o MCP `supabase_colabmb`. Antes de consulta remota, confirme que o
  `project_ref` da conexão é igual ao `project_id`; se divergir, pare sem consultar.
- Leitura é permitida no projeto correto. Escrita, migration, Auth, RLS, secrets,
  deploy ou configuração externa exigem autorização explícita do usuário na conversa.
- Toda migration remota deve existir no repositório com o mesmo conteúdo lógico.
- Tabela exposta: RLS habilitada e negação por padrão. RPC `security definer` exige
  checagem interna, `search_path` fixo e grants mínimos.
- Operação destrutiva ou exclusão em massa exige decisão explícita e específica.

## 6. Validação e Git

- Mudou `web/`: `cd web && npm run build`.
- Mudou UI, auth ou RPC: teste focal no navegador quando o ambiente permitir.
- Mudou SQL: revise idempotência/permissões e valide no projeto correto se autorizado.
- Mudou só Markdown: rode `powershell -File scripts/validate-ai-docs.ps1` e
  `git diff --check`; não rode build.
- Nunca declare teste não executado.
- Não faça commit, push, deploy ou publicação sem pedido explícito. Quando o usuário
  pedir push, execute `git add .`, commit curto e `git push`, salvo risco real.

## 7. Invariantes do produto

- Segurança no servidor por RLS/RPC; frontend não é barreira de autorização.
- Conteúdo colaborativo preserva autoria/histórico; remoção funcional usa soft delete
  quando previsto pelo modelo.
- Sugestão não altera o texto principal antes da integração; conflito exige decisão
  humana registrada; versão publicada é imutável.
- E-mail não aparece a outros usuários. Dados pessoais seguem LGPD.
- Alterar Termos exige nova versão no código e em `system_settings.terms_version`.

## 8. Encerramento

- Para tarefa registrada: atualize status, validações, efeitos externos e pendências;
  depois ajuste `CURRENT.md`.
- Informe brevemente arquivos alterados, causa/correção, validação e risco real.
- Um trabalho só é `completed` quando o critério de conclusão foi realmente atendido.
