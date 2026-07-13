# Motor de Colaboração — ColabMB

> **Tipo:** desenho normativo de colaboração. O schema prevê mais variações que a UI
> atual; estado real em [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md).

> **Decisão de 2026-07-13:** Yjs/CRDT foi adiado. A edição atual usa revisões e RPCs
> como fonte de verdade; CRDT só deve entrar após desenho isolado para persistência de
> updates, compactação, autorização de sala, reconexão e reconciliação com auditoria,
> sugestões, snapshots e publicação. Presença/cursores sem edição CRDT podem ser
> avaliados separadamente quando houver necessidade observada.

## 1. Sugestões (Conjuntos de Alterações)

### 1.1 Conceito

Uma sugestão é uma proposta que **não altera o texto principal** até ser integrada. Equivale à Pull Request do GitHub; a interface usa: *Sugestão de alteração*, *Proposta de integração*, *Conjunto de mudanças* ou *Versão proposta* — nunca "PR".

Exibição: camada sobre o texto principal (o leitor vê o texto vigente com a proposta sobreposta/destacada, alternável).

### 1.2 Composição

Toda sugestão registra: autor; data; documento; **versão-base** (revisão sobre a qual foi criada); justificativa; itens de alteração; comentários; reações; revisores; status; decisão final.

Itens de alteração (cada um individualmente aceitável/recusável):

| Tipo | Descrição |
|---|---|
| `substituir` | trecho original → trecho proposto (seleção ou bloco inteiro) |
| `inserir` | novo conteúdo em posição definida |
| `remover` | exclusão de seleção ou blocos |
| `mover` | reposicionar bloco(s)/seção |
| `dividir` | separar um bloco em vários |
| `unir` | fundir blocos |
| `nova_secao` | criar seção/subseção após determinado trecho |

Exemplo multi-item: *"Atualizar regras de criação de SIGs"* — alterar Art. 3º; criar novo §2º; corrigir referência no Art. 8º; simplificar redação do Art. 14º.

### 1.3 Ciclo de vida (status)

```
rascunho → aberta → em_revisao → aprovada → integrada
                 ↘ ajustes_solicitados ↩ (autor ajusta, volta a aberta/em_revisao)
                 ↘ recusada (com justificativa, permanece no histórico)
                 ↘ retirada (pelo autor)
                 ↘ substituida (aponta para a sugestão substituta)
                 ↘ em_conflito (trecho-base mudou; ver merge-conflicts.md)
aprovada/integrada parcial → parcialmente_integrada
```

Regras:

- `rascunho` é visível só ao autor (e a quem ele convidar).
- Transições exigem capacidade adequada: autor (`retirar`, `atualizar`), revisor (`review`), responsável (`merge`).
- **Recusa nunca apaga**: proposta + motivo ficam no histórico do documento.
- Prazo de sugestões do contrato fecha a criação de novas, sem afetar as abertas (comportamento configurável; pendência em [decisions.md](decisions.md)).

### 1.4 Ações do responsável sobre uma sugestão

- aceitar integralmente;
- aceitar apenas partes (integração seletiva por item);
- **editar antes de integrar** (a edição do responsável fica registrada como dele, distinta do texto do autor);
- combinar com outra sugestão;
- pedir ajustes;
- marcar como duplicada (vincula à principal);
- adiar para etapa posterior;
- transformar em versão de trabalho;
- recusar com justificativa;
- integrar e gerar nova revisão.

### 1.5 Integração

1. Verificar aplicabilidade de cada item sobre o estado atual (base mudou? → [merge-conflicts.md](merge-conflicts.md)).
2. Verificar política de aprovação do contrato (nº de revisores, modo).
3. Verificar proteção dos blocos-alvo (bloco protegido exige integrador com poder sobre o bloco).
4. Aplicar itens aceitos como operações, em **uma revisão interna** com origem `integracao(sugestao#N)`.
5. Atualizar status (integrada | parcialmente_integrada) e registrar **quais itens entraram em qual revisão** (rastreabilidade sugestão → versão).
6. Notificar autor, seguidores e revisores; registrar em atividade e auditoria.

## 2. Comentários e threads

### 2.1 Tipos de interação

| Tipo | Para quê | Exemplo |
|---|---|---|
| **Comentário** | conversa/argumento | "Esta expressão pode gerar interpretação ambígua." |
| **Pergunta** | pedir resposta clara | "Quem será responsável por esta validação?" |
| **Anotação** | contextualizar sem discussão | "Trecho inspirado no regulamento de 2024." |
| **Destaque** | marca visual tipada | ponto controverso; precisa de fonte; precisa de revisão jurídica; precisa de simplificação; possível duplicidade; boa formulação; risco de conflito; decisão pendente |
| **Tarefa** | ação concreta | responsável + prazo + descrição |
| **Decisão** | encerrar discussão | decisão + motivo + responsável |

### 2.2 Ancoragem

Cada comentário liga-se a: bloco; trecho selecionado (offsets); texto citado; contexto antes/depois. Threads podem também ser **gerais** (documento ou sugestão inteira). Reancoragem automática e estado `precisa_reposicionamento` conforme [document-engine.md](document-engine.md) §7. **Comentários nunca desaparecem por edição do texto.**

### 2.3 Ciclo de vida da thread

`aberta → resolvida → reaberta…`; alternativas: `obsoleta`; `precisa_reposicionamento` (paralelo, sobre a âncora). Perguntas exibem se foram respondidas. Encerramento de comentários pelo responsável só se o contrato permitir. Respostas aninhadas (1 nível), menções `@nome` e citação de trecho suportadas.

### 2.4 Menções

`@pessoa` ou `@grupo` gera notificação **apenas se o mencionado tem acesso** ao contexto; caso contrário, nada é enviado e o autor é avisado ("sem acesso ao projeto").

## 3. Tarefas

- Criadas de uma thread, de um trecho, de uma sugestão ou avulsas no projeto.
- Campos: título/descrição; responsável (pessoa ou grupo, ex. "Diretoria Jurídica"); prazo (ex. 15/08/2026); origem; estado (aberta | em_andamento | concluida | cancelada).
- Histórico e autor identificados; aparecem na caixa de entrada do responsável e na página inicial do designado; prazo próximo gera notificação.

## 4. Decisões

Registro formal do encerramento de uma discussão:

```
Decisão: Manter a redação original.
Motivo: A proposta criaria conflito com o Art. 12.
Responsável: Equipe de revisão.
```

- Vinculável a: sugestão, trecho/bloco, thread ou projeto.
- **Imutável** após registrada; correção = nova decisão vinculada à anterior.
- Listadas na aba "Decisões" do projeto e pesquisáveis; decisão sobre sugestão encerra a sugestão com o desfecho correspondente.

## 5. Reações

### 5.1 Substantivas

Uma reação principal por pessoa por item (documento, sugestão, comentário, decisão), alterável depois:

`Apoio` · `Boa redação` · `Útil` · `Tenho ressalvas` · `Precisa de revisão` · `Quero discutir` · `Discordo` · `Concordo com a justificativa`

### 5.2 Acompanhamento (independentes)

`Favoritar` · `Seguir` · `Receber atualizações`

### 5.3 Regras

- Sempre **identificadas**; visíveis para quem tem acesso ao projeto (lista de quem reagiu acessível).
- Exibição agregada:

```
Apoio: 37 · Boa redação: 14 · Tenho ressalvas: 8 · Precisa de revisão: 4
Comentários: 19 · Seguidores: 22
```

- **Não são votação**: nunca disparam aprovação, integração ou publicação; não substituem revisão nem deliberação institucional. Nenhuma automação do sistema pode ser condicionada a contagem de reações.

## 6. Seguidores e atividade

- Seguir: projeto, documento, trecho (bloco) ou sugestão → gera assinaturas ([notifications.md](notifications.md)).
- Feed de atividade por projeto e por documento: revisões, sugestões (criação/mudança de status), integrações, publicações, decisões, tarefas, mudanças de regra. Respeita permissões: itens de documentos restritos não aparecem para quem não os vê.

## 7. Critérios de aceite (do plano de construção)

- Comentários sobrevivem a pequenas edições do texto.
- Usuário sem acesso não pode consultar **nem inferir** comentários privados (contadores incluídos).
- Comentário pode ser resolvido, reaberto, reposicionado ou marcado como obsoleto.
- Tarefa, decisão e anotação têm histórico e autor identificados.
- Sugestão não modifica documento principal antes da integração.
- Integração parcial preserva a parte recusada no histórico.
