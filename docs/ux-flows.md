# Fluxos de UX — ColabMB

> Telas principais, navegação e fluxos ponta a ponta. Princípio 7 do produto: **eficiência acima de estética decorativa** — bonita, mas prioritariamente rápida, limpa e funcional para leitura, revisão e decisão. Linguagem sem jargão técnico (nunca "branch", "fork", "PR", "merge" na interface).

## 1. Navegação global

```
Topo: [ColabMB] [Busca geral] [Notificações] [Perfil]
Lateral/menu:
  - Página inicial
  - Meus projetos
  - Projetos públicos internos
  - Sugestões aguardando minha revisão
  - Documentos acompanhados
  - Notificações
```

## 2. Página inicial

Blocos (ordem de prioridade):

1. Sugestões aguardando minha revisão
2. Tarefas atribuídas a mim
3. Prazos próximos
4. Projetos recentes
5. Projetos acompanhados
6. Documentos em que fui mencionado
7. Atividade recente (dos meus contextos)
8. Projetos públicos internos em destaque

Tudo clicável para o contexto exato; tudo filtrado por permissões.

## 3. Criação de projeto (wizard)

Passos conforme [project-contract.md](project-contract.md) §3: básicas/visibilidade → participação (matriz com padrões sensatos) → regras de funcionamento (opcionais, defaults leves) → Guia do Projeto (opcional) → primeiro documento (em branco ou estrutura própria; **sem modelos prontos**).

Diretrizes: projeto informal criável em <1 minuto (2 passos + defaults); cada regra explicada em linguagem humana ao lado do controle; resumo final "Como este projeto vai funcionar" em texto corrido, revisável antes de criar.

## 4. Página do projeto

- **Cabeçalho:** nome, status (nome de exibição), visibilidade, responsáveis, prazo.
- **Abas:** Documentos · Guia do projeto · Participantes e permissões · Sugestões abertas · Versões de trabalho · Decisões · Atividades · Arquivos e referências.
- **Visão geral:** objetivo, regras de colaboração resumidas (o "contrato" legível), documentos, sugestões abertas, decisões recentes, atividade, versões publicadas.

## 5. Editor de documento

Layout de três painéis + topo:

| Região | Conteúdo |
|---|---|
| **Esquerda** | estrutura/navegação (outline da árvore de blocos) |
| **Centro** | texto principal (editor natural) |
| **Direita** | comentários, sugestões, reações, tarefas e histórico **do trecho selecionado**; recolhida quando não está em uso |
| **Topo** | projeto ▸ documento · status · versão · responsáveis · [Comparar] · [Publicar] |

Interações-chave:

- Selecionar texto → menu flutuante: Comentar · Sugerir alteração · Destacar · Criar tarefa · Copiar referência.
- Indicadores discretos na margem: comentários, sugestões e destaques por bloco (sem poluir a leitura).
- Modo do documento visível (edição direta | somente sugestões | congelado): em modo sugestão, digitar cria automaticamente uma sugestão, não edita o texto.
- Blocos protegidos: cadeado discreto + explicação ao passar o mouse; tentativa de edição oferece "Sugerir alteração".
- Histórico do bloco: menu do bloco → linha do tempo do bloco → restaurar conteúdo anterior.

## 6. Fluxo de sugestão

1. Selecionar trecho → "Sugerir alteração" → escolher tipo (substituir/remover/incluir/mover/dividir/unir/nova seção).
2. Editar o texto proposto em overlay (vendo o original); justificar (campo destacado; o Guia do Projeto é oferecido ao lado na primeira sugestão do usuário no projeto).
3. Opcional: adicionar mais mudanças ao mesmo conjunto ("Adicionar outra alteração a esta proposta").
4. Enviar (ou salvar rascunho).

**Página da sugestão:** diff original × proposto por item; justificativa; discussão (threads); reações agregadas + lista; revisores e pareceres; status; linha do tempo. Ações contextuais por papel (autor: atualizar/retirar; revisor: aprovar/pedir ajustes/recomendar rejeição; responsável: integrar/parcial/editar antes/combinar/adiar/duplicada/transformar em versão de trabalho/recusar com motivo).

Aviso de base desatualizada no topo quando aplicável, com as 4 ações de [merge-conflicts.md](merge-conflicts.md) §5.

## 7. Versões de trabalho

- Lista na aba do projeto/documento: nome, criador, membros, base, estado, "atualizada há X".
- Dentro da versão: mesmo editor, faixa colorida "Você está numa versão de trabalho — o texto principal não é afetado".
- Botões: Comparar com texto principal · Atualizar com alterações do texto principal · Solicitar integração · Encerrar.

## 8. Resolução de conflitos

Tela dedicada, um card por bloco em conflito:

```
[Texto atual]        [Texto sugerido]
[Texto final para integrar — editável]
(manter atual) (aceitar sugerido) (combinar) (devolver ao autor)
```

Barra de progresso "2 de 5 conflitos resolvidos"; concluir exige todos resolvidos ou devolvidos; campo opcional (recomendado) de decisão formal ao final.

## 9. Comparação de versões

- Seletor de duas revisões/marcos/versões publicadas (ou versão de trabalho × principal).
- Visualização lado a lado ou inline; navegação "próxima alteração"; filtro "somente blocos alterados"; movimentações mostradas como movimentação.

## 10. Publicação

1. Botão "Publicar" (visível só com `publish`).
2. Checklist automática: aprovações exigidas ✔/✖; comentários pendentes (resolver ou registrar como pendências da versão); sugestões abertas (aviso).
3. Número de versão (sugerido) + resumo das mudanças (changelog pré-gerado, editável).
4. Confirmação → página da versão publicada (data, responsáveis, resumo, aprovações, pendências registradas, comparação com anterior).

## 11. Caixa de entrada do responsável

Painel único com filas:

Sugestões abertas · Comentários sem resposta · Tarefas pendentes · Conflitos de edição · Versões de trabalho aguardando análise · Prazos próximos · Documentos prontos para publicar.

Cada item com ação rápida inline (abrir, aprovar, responder, resolver). Contadores por fila.

## 12. Histórico e restauração

- Aba/painel "Histórico" do documento: linha do tempo de revisões (agrupadas por sessão), marcos e publicações; cada entrada com autor, período e resumo.
- Ações: ver esta versão (leitura) · comparar com atual · restaurar documento · restaurar apenas uma seção/bloco.
- Restauração pede confirmação explicando: "isto cria uma nova revisão; nada será apagado".

## 13. Notificações e preferências

- Central: lista agrupada ([notifications.md](notifications.md) §4), filtros por tipo/projeto, "marcar tudo como lido".
- Preferências: imediata × resumo diário; por tipo de evento; por projeto.

## 14. Busca

Barra global + página de resultados com filtros combináveis ([search-and-references.md](search-and-references.md) §3); busca contextual dentro do projeto e do documento (atalho).

## 15. Responsividade e acessibilidade

- **Mobile:** leitura, comentários, reações, revisão e aprovação de sugestões plenamente utilizáveis; edição rica utilizável, priorizando revisão. Painéis laterais viram gavetas; menu de seleção adaptado a toque.
- **Acessibilidade:** navegação completa por teclado no editor e nas filas de revisão; ARIA em diffs e threads; contraste AA; alvos de toque ≥44px; foco visível.
- **Performance percebida:** abrir documento e navegar pela estrutura deve ser instantâneo (carregamento por seção quando necessário).

## 16. Linguagem

- Termos de interface: *Sugestão de alteração*, *Versão de trabalho*, *Integrar*, *Comparar*, *Publicar versão*, *Marco*.
- Estados exibidos com o nome amigável definido pelo criador (estado interno em tooltip quando divergente).
- Mensagens de sistema em tom humano e direto (ex.: "Esta sugestão foi criada sobre uma versão anterior. O trecho relacionado mudou.").
