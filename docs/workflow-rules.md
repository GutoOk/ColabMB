# Regras de Fluxo de Trabalho — ColabMB

> Define estados, transições, prazos, aprovações, congelamento, arquivamento e publicação. Complementa [project-contract.md](project-contract.md) (onde as regras são configuradas) e [permissions.md](permissions.md) (como são aplicadas).

## 1. Estados do projeto

`rascunho → aberto_colaboracao → em_revisao → congelado ⇄ aberto_colaboracao` · `publicado` · `arquivado`

| Estado | Significado | Efeitos |
|---|---|---|
| Rascunho | em montagem pelo criador | visível só a convidados; contrato editável livremente |
| Aberto à colaboração | fluxo normal | conforme contrato |
| Em revisão | fase de consolidação | pode fechar novas sugestões (config.) |
| Congelado | pausa deliberada | nenhuma escrita (comentários opcionais por config.) |
| Publicado | entregou versão oficial | trabalho pode continuar rumo à próxima versão |
| Arquivado | encerrado | somente leitura para todos; desarquivar só pelo dono |

## 2. Estados do documento

`em_elaboracao → aberto_sugestoes → em_revisao → aguardando_aprovacao → publicado` · `substituido` · `arquivado`

Transições não são estritamente lineares — o responsável pode voltar estados (ex.: de `em_revisao` para `aberto_sugestoes`), sempre com registro.

**Nomes amigáveis:** o criador pode definir um nome de exibição por estado (ex.: interno `em_revisao`, exibido "Consolidação final"). O estado interno é imutável na semântica e é o que o sistema usa para regras, busca e auditoria.

## 3. Prazos

| Prazo | Configurado em | Efeito ao vencer |
|---|---|---|
| Prazo geral do projeto | contrato | apenas informativo + notificações de proximidade |
| Prazo mínimo de discussão | contrato | integração bloqueada antes de N dias de sugestão aberta |
| Data final para sugestões | contrato/documento | criação de novas sugestões fecha automaticamente |
| Prazo de comentários | contrato/documento | novos comentários fecham automaticamente |
| Prazo de tarefa | tarefa | notificação de proximidade e atraso |

- Vencimentos executados pelo servidor (job agendado + verificação na operação), registrados em atividade.
- Notificações "prazo próximo" conforme [notifications.md](notifications.md).
- Reabertura de prazo vencido: quem tem `manage_rules`, com auditoria.

## 4. Aprovação

Configurável no contrato (e mais restritivamente por documento):

| Modo | Regra |
|---|---|
| Nenhuma | responsável integra/publica direto |
| Individual | N aprovações de quaisquer revisores |
| Conjunta | todos os revisores designados aprovam |
| Por etapas | sequência ordenada (ex.: 1º Comissão de SIGs → 2º Diretoria Jurídica); etapa seguinte só abre após a anterior |

Regras:

- Parecer possível do revisor: **aprovar · pedir ajustes · recomendar rejeição** (sempre com comentário opcional; rejeição recomenda, não executa — quem recusa é quem tem `merge`).
- "Pedir ajustes" devolve a sugestão ao autor (`ajustes_solicitados`); nova versão da sugestão **reinicia as aprovações** (configurável; pendência em [decisions.md](decisions.md)).
- Aprovações valem para a versão da sugestão em que foram dadas — atualização da sugestão invalida aprovações anteriores (mantidas no histórico).
- Autoaprovação: autor da sugestão não conta como revisor dela (regra fixa).

## 5. Publicação

Pré-condições verificadas pelo servidor:

1. Estado do documento compatível (`aguardando_aprovacao` ou fluxo sem aprovação).
2. Política de aprovação satisfeita.
3. Comentários pendentes: resolvidos **ou** explicitamente registrados como pendências da versão (lista anexada à publicação).
4. Quem publica tem `publish`.

Efeitos: snapshot imutável; número de versão; changelog derivado (revisões + sugestões integradas desde a última publicação); notificação a seguidores; documento pode ser marcado `publicado`; versão anterior permanece consultável e comparável.

**Publicação externa:** ação separada sobre uma versão já publicada, exigindo `admin` (dono) ou delegação explícita; expõe somente a versão marcada. Ver [permissions.md](permissions.md) §3.

**Substituição:** publicar nova versão marca a anterior como superada; documento inteiro pode ser marcado `substituido` quando outro documento o substitui (com referência).

## 6. Congelamento e bloqueio de comentários

- **Congelar documento/projeto:** `manage_rules`; bloqueia toda escrita; leitura e histórico permanecem; descongelamento auditado.
- **Encerrar thread de comentários:** responsável, apenas se o contrato permitir ("comentários podem ser encerrados"); thread fica somente leitura, com autor e motivo do encerramento.

## 7. Arquivamento

- Projeto/documento arquivado: somente leitura, fora dos feeds ativos, ainda pesquisável por quem tem acesso (filtro "incluir arquivados").
- Não é exclusão: nada some do histórico.
- Desarquivar: dono (projeto) ou `manage_rules` (documento).

## 8. Responsáveis substitutos e continuidade

- Contrato permite designar substituto; se o dono perde acesso/sai da função, o substituto assume por processo formal auditado ([project-contract.md](project-contract.md) §5).
- Remoção de participante: dono/responsável; bloqueia ações futuras, preserva histórico; auditada e notificada ao removido.

## 9. Regras específicas por documento

Quando o contrato habilita, cada documento pode restringir: quem vê/comenta/edita; modo de edição; aprovação própria (nº e sequência de revisores); prazos próprios; estado próprio. Nunca ampliar além do projeto ([permissions.md](permissions.md) §6).

## 10. Matriz resumo — quem pode o quê no fluxo

| Ação de fluxo | Capacidade exigida |
|---|---|
| Mudar estado do documento | `manage_rules` (ou responsável, se contrato delegar) |
| Mudar estado do projeto | `admin` (dono) ou `manage_rules` delegado |
| Definir/alterar prazos | `manage_rules` |
| Aprovar/pedir ajustes | `review` |
| Integrar/resolver conflito | `merge` |
| Publicar versão | `publish` |
| Publicar externamente | dono (ou delegação explícita) |
| Congelar/descongelar | `manage_rules` |
| Arquivar/desarquivar projeto | dono |
| Encerrar comentários | responsável + contrato permite |
| Transferir propriedade | dono (processo formal) |
