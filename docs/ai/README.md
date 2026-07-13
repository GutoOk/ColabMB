# Protocolo de continuidade entre IAs

Este diretório guarda memória operacional pequena e verificável. Ele resolve quatro
falhas comuns: perda de contexto, repetição de trabalho concluído, planos eternamente
“ativos” e conflito entre agentes no mesmo workspace.

## Estrutura

- `CURRENT.md`: índice curto de tarefas ativas/bloqueadas e últimas conclusões.
- `tasks/`: um arquivo por solicitação longa, com caminho permanente.
- `TASK-TEMPLATE.md`: campos mínimos de uma tarefa retomável.
- `SYSTEM-MAP.md`: localização de código e rotas de leitura.
- `PROJECT-STATE.md`: o que está implementado, parcial ou planejado.
- `DATABASE-MAP.md`: mapa do schema/migrations reais sem reler todo o SQL.

## Estado de uma tarefa

`active` → em execução · `blocked` → depende de mudança concreta · `completed` →
critério atendido · `superseded` → substituída por outra · `cancelled` → abandonada
por decisão do usuário.

O `Status` no arquivo da tarefa é canônico. Diretório e nome nunca mudam. Isso evita
uma falha entre “mover arquivo” e “atualizar índice” deixar referências quebradas.

## Ao receber um pedido

1. Consulte `CURRENT.md` e pesquise `tasks/` por palavras do objetivo.
2. Se já estiver `completed`, valide somente o que pode ter mudado; não refaça.
3. Se estiver `active`, confira `git status`, o último checkpoint e continue.
4. Se estiver `blocked`, compare a condição de desbloqueio com o estado atual.
5. Se for trabalho novo e atravessar etapas/sessões, crie uma tarefa pelo template.
6. Para ajuste curto, trabalhe diretamente: documentação excessiva também desperdiça.

## Checkpoints econômicos

Atualize após decisão estrutural, etapa concluída, escrita externa, bloqueio ou antes
de encerrar a sessão. Substitua o checkpoint anterior em vez de acumular diário.

Um bom checkpoint responde sem narrativa:

- o que foi verificado;
- quais arquivos estão em edição;
- qual foi o último resultado observável;
- qual é a próxima ação exata;
- qual condição bloqueia, se houver;
- quais efeitos já ocorreram fora do repositório.

Não grave cadeia de raciocínio, comandos triviais, logs extensos, secrets ou conteúdo
que já vive em outro documento. Use links.

## Recuperação após queda ou limite de tokens

1. Leia a tarefa e `git status`.
2. Compare o checkpoint com o diff; o filesystem pode estar à frente do texto.
3. Rode a validação mais barata que prove o último marco.
4. Se a entrega já estiver pronta, encerre a tarefa; não repita a implementação.
5. Se houver edição parcial, continue da primeira condição ainda não comprovada.

## Trabalho simultâneo

- Prefira worktree/branch separado por IA quando houver simultaneidade real.
- No mesmo worktree, cada tarefa lista os arquivos em edição.
- Não edite arquivo reservado por sessão concorrente; coordene ou espere.
- Mudança local sem tarefa conhecida pertence ao usuário/outra sessão: preserve-a.

## Encerramento e retenção

Ao concluir: valide, preencha resultado final, marque `completed`, remova a linha de
ativos e adicione às conclusões recentes. `CURRENT.md` guarda no máximo cinco; o
arquivo permanente continua localizável por `rg` e pelo Git.

Valide a memória/documentação com:

```powershell
powershell -File scripts/validate-ai-docs.ps1
```
