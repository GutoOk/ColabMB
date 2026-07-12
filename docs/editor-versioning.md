# Editor e Versionamento — ColabMB

> Define como o sistema registra, agrupa, compara, publica e restaura mudanças. Modelo: **texto atual + operações de mudança + snapshots imutáveis + versões publicadas**. Nunca uma cópia inteira do documento a cada tecla.

## 1. Camadas de versionamento

| Camada | O que é | Mutável? | Exemplo |
|---|---|---|---|
| **Estado atual** | Árvore de blocos vigente | Sim | texto em edição |
| **Log de operações** | Toda mutação tipada, em ordem | Append-only | `update_content(b-04, delta)` |
| **Revisão interna** | Operações agrupadas por sessão | Não (fechada) | Revisão 1.0.15 |
| **Snapshot** | Estado completo em um instante | Imutável | snapshot da revisão 1.0.15 |
| **Marco de trabalho** | Snapshot nomeado | Imutável | "Texto consolidado após consulta comunitária" |
| **Versão publicada** | Snapshot + metadados oficiais | **Imutável** | Versão 1.2 |

## 2. Numeração

- **Revisões internas:** `MAJOR.MINOR.SEQ` — o par `MAJOR.MINOR` acompanha a última versão publicada; `SEQ` incrementa a cada revisão (1.0.14 → 1.0.15). Interno, exibido discretamente.
- **Versões publicadas:** escolhidas pelo responsável na publicação — `1.0` publicação inicial; `1.1` ajustes; `2.0` reforma estrutural. O sistema sugere o incremento e valida unicidade/ordem crescente.

## 3. Salvamento automático e sessões

- O editor salva **continuamente** (debounce curto): operações enviadas ao servidor e apensadas ao log.
- Operações são **agrupadas por sessão de edição**: mesma pessoa, mesmo documento, janela contínua de atividade (gap máximo de inatividade encerra a sessão; encerramento também por logout/fechar/troca de documento).
- Ao fechar, a sessão vira uma **revisão interna** com resumo derivado automaticamente:

```
Áttila editou o Capítulo III.
Sessão: 20h14 às 20h31
Alterações: 4 parágrafos modificados; 1 seção criada; 2 referências corrigidas.
```

- Integração de sugestão, restauração e atualização de versão de trabalho também geram revisões próprias (autor = quem executou; origem registrada).

## 4. Snapshots

Criados automaticamente:

- a cada publicação (obrigatório);
- em marcos de trabalho (ação explícita "Criar marco");
- periodicamente a cada N revisões (parâmetro técnico), para reconstrução rápida.

Reconstrução de qualquer revisão = snapshot anterior mais próximo + replay das operações seguintes. **Requisito absoluto: toda versão publicada pode ser reconstruída byte a byte.**

## 5. Comparação (diff)

- Comparar **quaisquer duas** revisões, marcos, versões publicadas ou versão de trabalho × documento principal.
- Diff calculado **por bloco** (via ids permanentes):
  - bloco presente nos dois lados com conteúdo diferente → modificado (diff de texto intra-bloco, palavra a palavra);
  - só no lado novo → inserido; só no antigo → removido;
  - mesma posição relativa mudada → movido (mostrado como movimentação, não remove+insere);
  - split/merge exibidos com vínculo de origem.
- Visualizações: lado a lado e inline (inserções/remoções marcadas). Filtro "somente blocos alterados".

## 6. Publicação

Fluxo (ver também [workflow-rules.md](workflow-rules.md)):

1. Responsável encerra ou limita novas contribuições (conforme contrato).
2. Revisores exigidos aprovam (se o contrato exigir).
3. Comentários pendentes são resolvidos ou explicitamente registrados como pendentes.
4. Responsável publica, escolhendo número e resumo das mudanças.
5. Sistema congela snapshot e gera registro de mudanças (changelog derivado das revisões desde a última publicação + sugestões integradas).

Página da versão publicada mostra: data; responsáveis; resumo das mudanças; documentos relacionados; aprovações exigidas/coletadas; comentários relevantes; **link para comparação com a versão anterior**.

**Publicação externa** é ato separado: marcar explicitamente uma versão publicada como externa gera uma visualização pública isolada (sem discussões, histórico ou navegação interna). Ver [permissions.md](permissions.md) §3.

## 7. Restauração

Regra central: **restaurar não apaga nada — cria nova revisão**.

Granularidades:

- **Bloco:** restaurar conteúdo de um bloco a partir de qualquer revisão (`restore_block`).
- **Seção/capítulo:** restaurar subárvore (blocos recriados mantêm ids originais quando ainda existem; blocos excluídos são reativados com o mesmo id).
- **Documento inteiro:** estado completo de uma revisão vira a nova revisão corrente.
- **Desfazer integração:** operação inversa do conjunto integrado, como nova revisão; a sugestão volta a "aprovada (integração desfeita)" com registro.
- **Reabrir sugestão antiga:** recusada/obsoleta pode ser reaberta, sujeita à verificação de aplicabilidade ([merge-conflicts.md](merge-conflicts.md) §5).

Exemplo canônico: v1.4 publicada → v1.5 posterior → v1.6 restaura o texto do Art. 8º existente na v1.4. As três permanecem no histórico.

Âncoras após restauração: seguem a reancoragem padrão ([document-engine.md](document-engine.md) §7) — comentários feitos sobre o texto restaurado voltam a se aplicar quando o texto citado volta a existir.

## 8. Versões de trabalho (workspaces)

Cópia de trabalho vinculada ao documento principal — o log de operações da workspace é separado, partindo de uma revisão-base.

Vocabulário de interface (obrigatório — **nunca** "branch"/"fork"):

| Ação | Efeito técnico |
|---|---|
| Criar versão de trabalho | novo workspace a partir da revisão-base atual |
| Comparar com texto principal | diff workspace × documento principal |
| Atualizar com alterações do texto principal | rebase: replay das operações do principal na workspace; conflitos vão para resolução ([merge-conflicts.md](merge-conflicts.md)) |
| Solicitar integração | workspace vira um conjunto de alterações em revisão |
| Encerrar versão de trabalho | estado `encerrada`; conteúdo preservado, somente leitura |

Uma workspace pode ter vários membros; dentro dela valem sessões/revisões próprias. Exemplos de uso: "Reforma completa do Capítulo III", "Proposta alternativa sobre admissões", "Versão conciliada", "Redação sugerida pela comissão".

## 9. Colaboração em tempo real (Bloco 7)

- Edição simultânea via **CRDT (Yjs)** sobre o mesmo doc ProseMirror; o servidor persiste updates Yjs e os projeta no log de operações/revisões.
- Presença: quem está no documento, cursores nomeados.
- Prevenção de sobrescrita, sincronização, tolerância a conexão instável (fila local + reenvio), recuperação de sessão.
- Bloqueio lógico opcional (ex.: bloco em integração de conflito) quando necessário.
- **Restrição de arquitetura:** o tempo real opera sobre o mesmo modelo de blocos, revisões e permissões — jamais um sistema paralelo. O design do log de operações e dos snapshots deve, desde o Bloco 2, acomodar a projeção de updates CRDT (decisão registrada em [decisions.md](decisions.md)).

## 10. Regras invioláveis

1. Nenhuma tecla digitada gera cópia integral do documento.
2. Toda revisão tem autor e intervalo temporal.
3. Snapshot e versão publicada são imutáveis.
4. Restauração/desfazer sempre avançam o histórico, nunca o reescrevem.
5. Qualquer estado passado é reconstruível.
6. Sessões, revisões e publicações aparecem no feed de atividade e na auditoria.
