# Busca e Referências — ColabMB

> **Tipo:** alvo normativo. Busca ampliada existe localmente; referências avançadas devem
> ser confirmados em [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md) e no código.

## 1. Escopo da busca

A busca deve localizar:

- palavras no **conteúdo** dos documentos;
- **títulos** (projetos e documentos);
- **autores** (nome de exibição) e **MB**;
- **projetos** e **tags**;
- **comentários** (e perguntas/anotações);
- **sugestões** (título/justificativa/conteúdo proposto);
- **documentos publicados** (versões oficiais);
- **documentos privados aos quais o usuário tem acesso**;
- **decisões** e **tarefas**;
- **referências**;
- filtros por **período** e **status**.

Projetos públicos internos são encontráveis por tema, grupo, área e tags.

## 2. Regra de privacidade (inviolável)

**Projetos privados não aparecem em busca, feed, sugestões ou notificações para quem não possui acesso.**

Implicações técnicas:

- O filtro de permissão é aplicado **na consulta** (RLS/joins com `project_members` + visibilidade), nunca pós-processado no cliente.
- Nenhum vazamento indireto: contagens de resultados, sugestões de autocomplete, "documentos relacionados", previews e trechos destacados (snippets) obedecem às mesmas regras.
- Documento com restrição própria dentro de projeto acessível: só aparece para quem passa também pela regra do documento.
- Sugestões em rascunho: só para o autor. Conteúdo arquivado: apenas com filtro explícito "incluir arquivados".

## 3. Experiência de busca

- Busca global (barra superior) + buscas contextuais (dentro do projeto; dentro do documento).
- Filtros combináveis: tipo (projeto | documento | sugestão | comentário | decisão | tarefa | pessoa), projeto, tag, grupo/área, autor, status, período, "somente publicados", "incluir arquivados".
- Resultado mostra: tipo, título/trecho com destaque do termo, projeto de origem, autor, data, status.
- Clique leva ao contexto exato (bloco/thread/sugestão).
- Ordenação: relevância (padrão) | mais recente.

## 4. Implementação atual e evolução

- PostgreSQL **full-text search** (`tsvector`, português e `unaccent`) consulta as
  tabelas-fonte sob RLS, com ranking e deduplicação.
- `search_all_v2` cobre projetos, documentos/blocos, sugestões, comentários, decisões,
  tarefas e anexos e aceita filtros de tipo, projeto, período, cursor e limite.
- A UI oferece tipo, projeto, intervalo de data e ordem por relevância/tempo.
- Índice unificado `search_index`, autor/status, destaque de termo e navegação ao bloco
  exato continuam como evolução futura; não estão implementados hoje.

## 5. Referências entre documentos

### 5.1 Criação

- Inline no editor: "inserir referência" → busca (respeitando permissões) → seleciona documento, e opcionalmente um bloco/trecho e uma versão específica.
- Exemplos: *Ver Art. 8º do Regimento dos SIGs* · *Relacionado ao Planejamento Estratégico 2027–2030* · *Baseado no Parecer Jurídico nº 4*.
- Armazenada como `{sourceDoc, sourceBlock} → {targetDoc, targetBlock?, targetVersion?}` em `document_references`.

### 5.2 Comportamento

- Sempre **clicáveis**; navegam para o destino no contexto certo (versão histórica, se fixada).
- Rótulo humano gerado da numeração derivada + título, atualizável.

### 5.3 Mudanças no destino (ou na origem)

Quando o documento/trecho apontado muda, o sistema sinaliza na referência:

```
A referência aponta para um trecho alterado.

Ações:
- manter referência à versão histórica;
- atualizar para o trecho atual;
- revisar manualmente.
```

- Destino removido → referência marcada **quebrada** (listada no painel de pendências do documento).
- Painel "Referências" do documento lista: saídas (o que este documento cita) e entradas (quem cita este documento — apenas as visíveis ao usuário).

### 5.4 Permissões

- Criar referência exige ver o destino **no momento da criação**.
- Leitor sem acesso ao destino vê apenas "referência a documento sem acesso" — sem título nem preview.
- Referências nunca concedem acesso; backlinks respeitam a visibilidade de quem consulta.

## 6. Fase 3 (futuro registrado, não escopo inicial)

- Comparação entre documentos distintos.
- IA para apontar duplicidades, contradições e **referências quebradas** em lote.
- Ver [implementation-plan.md](implementation-plan.md) e [non-goals.md](non-goals.md).
