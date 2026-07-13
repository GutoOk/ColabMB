# Tarefa 2026-07-13-orquestracao-multi-ia

- **Status:** completed
- **Atualizada em:** 2026-07-13
- **Sessão atual:** nenhuma
- **Pedido:** redesenhar a memória operacional e revisar toda a documentação para
  continuidade econômica e consistente entre IAs com contextos diferentes.
- **Critério de conclusão:** protocolo definido, guias refatorados, estado real
  separado de especificação futura, referências validadas e handoff autocontido.

## Escopo

- `AGENTS.md`, adaptadores de agentes, raiz e todos os documentos em `docs/`.
- Mapas compactos do sistema, banco e implementação.
- Ciclo de vida das tarefas e recuperação após interrupção.
- Nenhuma alteração funcional, commit, push ou operação remota.

## Estado verificado

- Repositório: 111 arquivos úteis; 35 Markdown; 18 migrations; frontend React/Vite.
- Workspace já tinha mudanças funcionais não commitadas relativas aos Termos de Uso.
- A solução parcial usa `active/` e `completed/`, o que exige mover arquivos e pode
  deixar links inconsistentes após falha entre operações.
- Documentos misturam três verdades: intenção do produto, implementação atual e
  andamento de tarefas. Essa mistura é a principal causa de releitura e retrabalho.

## Plano

- [x] Inventariar arquivos, código, migrations e documentação
- [x] Identificar duplicações, documentos aspiracionais e fatos desatualizados
- [x] Implantar protocolo de tarefas com caminho permanente e estado explícito
- [x] Criar mapas compactos de implementação e banco
- [x] Enxugar AGENTS, README, decisões e índices
- [x] Classificar documentos normativos, descritivos e históricos
- [x] Validar links, referências obsoletas, whitespace e preservação do workspace

## Decisões

- Arquivo de tarefa nunca muda de caminho; apenas `Status` e `CURRENT.md` mudam.
- Requisito, implementação e execução têm fontes de verdade separadas.
- `CURRENT.md` guarda só trabalho vivo e poucas conclusões recentes.
- Estado implementado e banco ganharam mapas compactos mantidos por mudança material.
- Roadmap/histórico não recebe checkpoints de sessão.
- Validação automática detecta links quebrados e tarefas vivas fora do índice.

## Efeitos externos

- Nenhum. Banco, GitHub, deploy e código funcional não foram alterados.

## Checkpoint

- **Último resultado:** documentação e protocolo refatorados; validação local aprovada.
- **Próxima ação exata:** nenhuma; tarefa concluída.
- **Bloqueio:** nenhum.

## Encerramento

- **Resultado final:** continuidade resistente a queda/contexto curto, com leitura
  inicial pequena e separação entre plano, realidade e requisito.
- **Validações:** `scripts/validate-ai-docs.ps1`; `git diff --check`; buscas por
  referências antigas e caminhos móveis.
- **Commit/PR/deploy:** não solicitado.
- **Pendências residuais:** tarefa de Termos permanece independente e ativa.
