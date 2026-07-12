# Mesclagem e Conflitos — ColabMB

> Regra de ouro: **mudanças não conflitantes → integração automática possível; mudanças conflitantes → decisão humana obrigatória.** Nenhum conflito é resolvido silenciosamente.

## 1. Definição de conflito

Duas mudanças conflitam quando tocam **o(s) mesmo(s) bloco(s)** de formas incompatíveis. A detecção é por bloco (via ids permanentes), refinada por região quando possível.

| Situação | Conflito? |
|---|---|
| Maria altera o Art. 3º; João altera o Art. 14º | Não — integração automática possível |
| Duas edições em regiões disjuntas do mesmo bloco longo | Não, se os deltas não se sobrepõem (merge posicional); na dúvida, tratar como conflito |
| Duas alterações sobrepostas no mesmo trecho | **Sim** |
| Um altera o conteúdo, outro remove o bloco | **Sim** |
| Um move o bloco, outro edita o conteúdo | Não — movimentação + edição compõem |
| Um move, outro move para lugar diferente | **Sim** |
| Dois dividem/unem o mesmo bloco de formas diferentes | **Sim** |
| Edição em bloco cuja seção-pai foi removida | **Sim** |

Princípio conservador: quando a composição automática for ambígua, **classificar como conflito** e chamar decisão humana.

## 2. Cenários de detecção

1. **Sugestão × documento principal** — na criação a sugestão grava a versão-base; a cada revisão nova do principal, o sistema reavalia a aplicabilidade dos itens (ver §5).
2. **Sugestão × sugestão** — duas sugestões abertas tocando os mesmos blocos são sinalizadas entre si ("também altera o Art. 7º"); o conflito real só se materializa quando uma é integrada (a outra entra em `em_conflito`).
3. **Versão de trabalho × documento principal** — detectado ao "Atualizar com alterações do texto principal" e ao "Solicitar integração".
4. **Edição direta simultânea** — no Bloco 7, o CRDT resolve concorrência de digitação; conflitos *semânticos* (mesmo trecho por pessoas diferentes em sessões distintas) continuam passando pelas regras acima.

## 3. Tela de resolução

Para **cada bloco em conflito**:

```
Texto atual:
“O SIG deverá possuir cinco membros.”

Texto sugerido:
“O SIG deverá possuir dez membros ativos.”

Texto final para integrar:
[campo editável pelo responsável]
```

Ações disponíveis:

- **manter o texto atual** (recusa o item);
- **aceitar o texto sugerido**;
- **combinar os dois** (edita o campo final);
- **criar uma terceira redação**;
- **aceitar apenas parte da sugestão**;
- **devolver ao autor para atualização**.

Com múltiplos blocos em conflito, a tela lista todos; cada um é resolvido individualmente; a integração só conclui quando todos têm resolução (ou são devolvidos).

## 4. Registro da resolução

Toda resolução grava (entidade `merge_resolutions`):

- conflito de origem (sugestão/workspace + bloco);
- texto atual, texto sugerido e **texto final integrado**;
- estratégia (`manter | aceitar | combinar | terceira_redacao | parcial | devolvida`);
- quem resolveu e quando;
- decisão formal associada, quando o responsável registrar (recomendado para documentos institucionais):

```
Decisão: Aceita parcialmente a sugestão.
Motivo: A exigência de dez membros foi reduzida para oito, conciliando os argumentos apresentados.
Responsáveis: Coordenação do projeto e revisão técnica.
```

A integração resultante gera nova revisão com origem `resolucao_conflito(sugestao#N)`. Tudo auditado.

## 5. Atualização de sugestões antigas (rebase)

Sugestão criada sobre versão-base X; o principal avançou para Y.

- **Trecho relacionado não mudou** → sugestão continua válida; nada a fazer (o sistema apenas atualiza a base de exibição).
- **Trecho relacionado mudou** → aviso na sugestão:

```
Esta sugestão foi criada sobre uma versão anterior.
O trecho relacionado mudou.

Ações:
- atualizar sugestão;
- comparar com texto atual;
- resolver conflito;
- encerrar como obsoleta.
```

**Atualizar sugestão:** o autor reaplica/ajusta os itens sobre o texto atual. A discussão anterior (comentários, reações, pareceres) é **preservada integralmente**; a sugestão ganha nova versão-base e um marcador "atualizada da revisão X para Y". Itens que deixaram de fazer sentido podem ser removidos pelo autor, ficando no histórico da sugestão.

**Encerrar como obsoleta:** status próprio, distinto de recusada; permanece pesquisável.

## 6. Ordem de integração

- Integrações são serializadas por documento (fila): duas integrações simultâneas não se sobrepõem.
- Ao integrar a sugestão A, toda sugestão aberta que toque blocos alterados por A é reavaliada; as afetadas entram em `em_conflito`/aviso de atualização e seus autores/seguidores são notificados.
- "Combinar com outra sugestão" cria um conjunto unificado com autoria composta registrada.

## 7. Desfazer integração

- Gera a revisão inversa (nunca reescreve o histórico) — ver [editor-versioning.md](editor-versioning.md) §7.
- A sugestão volta a `aprovada` com marcador "integração desfeita", e pode ser reintegrada depois.
- Sugestões integradas *após* a que foi desfeita são reavaliadas para conflito.

## 8. Invariantes

1. Nenhuma resolução sem autor humano identificado.
2. Texto final integrado sempre gravado literalmente (não apenas a estratégia).
3. Conflito nunca some sozinho: ou é resolvido, ou devolvido, ou a sugestão é encerrada como obsoleta.
4. Integração parcial preserva os itens recusados no histórico.
5. Rastreabilidade completa: qual sugestão (e qual item) entrou em qual revisão e em qual versão publicada.
