# Motor Documental — ColabMB

> Define como documentos são estruturados, armazenados e manipulados. O documento é livre para o usuário, mas internamente é uma **árvore de blocos identificados** — nunca HTML solto ou texto corrido.

## 1. Requisitos que o motor precisa suportar desde o início

- um parágrafo é movido;
- um artigo é renumerado;
- uma frase recebe comentário;
- uma frase é apagada;
- uma sugestão propõe nova redação;
- duas versões de trabalho alteram a mesma seção;
- o responsável aceita apenas uma parte;
- um bloco protegido não pode ser alterado;
- um comentário antigo precisa ser reposicionado;
- uma versão anterior precisa ser restaurada;
- uma alteração precisa aparecer no histórico.

## 2. Modelo de blocos

### 2.1 Tipos de bloco

`title`, `subtitle`, `paragraph`, `list_item`, `checklist_item`, `table`, `table_cell`, `article` (artigo), `clause` (inciso), `subclause` (alínea), `quote`, `image`, `caption`, `attachment`, `notice` (bloco de aviso), `doc_reference` (referência a outro documento).

Blocos estruturais (`section`, `chapter`) existem como nós de agrupamento na árvore; o usuário os cria implicitamente ao usar títulos/subtítulos ou explicitamente em documentos normativos.

### 2.2 Identidade permanente

- Cada bloco recebe um **UUID no momento da criação**, imutável durante toda a vida do bloco.
- O id sobrevive a: movimentação, renumeração, edição de conteúdo, mudança de tipo compatível (parágrafo → item de lista).
- Divisão de bloco: o primeiro fragmento **mantém** o id original; os demais recebem ids novos, com registro de origem (`split_from`).
- União de blocos: o bloco resultante mantém o id do primeiro; os absorvidos são encerrados com registro (`merged_into`).
- A numeração exibida ("Art. 7º", "§1º", "inciso II") é **derivada da posição na árvore**, recalculada na renderização — nunca é identidade.

### 2.3 Árvore

```
Documento
└── raiz
    ├── Capítulo II            (section, id: b-01)
    │   ├── Art. 7º            (article, id: b-02)
    │   │   ├── caput          (paragraph, id: b-03)
    │   │   ├── §1º            (paragraph, id: b-04)
    │   │   └── §2º            (paragraph, id: b-05)
    │   └── Art. 8º            (article, id: b-06)
    │       ├── inciso I       (clause, id: b-07)
    │       └── inciso II      (clause, id: b-08)
```

- Posição = (id do pai, índice ordenado). Mover = alterar posição, id intacto; comentários, sugestões e referências seguem o bloco.
- Ordenação por chave fracionária (fractional indexing) para inserções sem renumerar irmãos.

### 2.4 Conteúdo do bloco

- Conteúdo rich-text em **JSON ProseMirror** (marcas: negrito, itálico, sublinhado, link, código, referência inline).
- O documento inteiro é um doc ProseMirror cujo schema impõe que cada nó de bloco carregue `attrs.blockId`.
- Nada é persistido como HTML; HTML é só formato de exibição/exportação.

## 3. Experiência de edição

- O usuário vê um **editor natural** (estilo bom editor de texto): digita, Enter cria novo parágrafo/bloco automaticamente; nunca precisa criar blocos manualmente nem ver ids.
- Estrutura à esquerda (outline navegável) gerada da árvore.
- Tipos jurídicos (artigo/inciso/alínea) disponíveis via menu de bloco para quem precisa, invisíveis para quem não precisa.
- Salvamento automático contínuo (ver [editor-versioning.md](editor-versioning.md) §3).

## 4. Camadas de manipulação

| Camada | Unidade | Usos |
|---|---|---|
| **1 — Bloco** | menor unidade estável | histórico, comparação, âncoras, movimentação, proteção, restauração |
| **2 — Seleção** | palavra/frase/trecho/blocos | comentar expressão; sugerir substituição de frase; propor excluir parágrafos; mover seção; criar subseção |
| **3 — Conjunto de alterações** | proposta agrupada | sugestão multi-bloco, integração seletiva (ver [collaboration-engine.md](collaboration-engine.md)) |

Seleções são representadas como `{blockId, startOffset, endOffset}` (ou lista de blocos inteiros), com **texto citado + contexto antes/depois** gravados na âncora para reancoragem posterior.

## 5. Operações do motor

Todas as mutações passam por operações tipadas (nunca "substituir documento inteiro"):

- `insert_block(parent, position, type, content)`
- `update_content(blockId, delta)`
- `move_block(blockId, newParent, newPosition)`
- `split_block(blockId, offset)` / `merge_blocks(firstId, secondId)`
- `change_type(blockId, newType)`
- `delete_block(blockId)` — soft: bloco marcado encerrado, conteúdo preservado no histórico
- `set_protection(blockId, level, conditions)`
- `restore_block(blockId, fromRevision)`

Cada operação: valida permissões e proteção do bloco no servidor; entra no log de operações da revisão corrente; alimenta o feed de atividade quando relevante.

## 6. Proteção de blocos

- Níveis **livre / orientado / protegido** por bloco (herdável por seção: proteger uma seção protege os descendentes, com possibilidade de exceção pontual).
- Condições de bloco orientado avaliadas na operação: `required` (não pode ser removido/vazio), `justify_removal` (remoção exige justificativa gravada), `requires_reference`, `requires_owner`, `requires_review` (alteração só vale após revisão).
- Aplicação e remoção de proteção são operações auditadas, restritas a `manage_rules` (ou a quem a proteção designar).

## 7. Reancoragem de âncoras

Quando o conteúdo de um bloco muda:

1. Mapear offsets através do delta da edição (transformação de posição do ProseMirror) — cobre a maioria dos casos.
2. Se o mapeamento falhar, procurar o **texto citado** no bloco (busca exata, depois aproximada com contexto antes/depois).
3. Encontrado → reancorar silenciosamente.
4. Não encontrado (trecho removido/alterado demais) → âncora entra em `precisa_reposicionamento`; o comentário/sugestão continua visível, listado no painel do documento, com ações: reposicionar manualmente; converter em comentário geral da seção; resolver; marcar obsoleto.

Se o **bloco inteiro** é excluído, âncoras vão direto para `precisa_reposicionamento`, apontando para a última posição conhecida (pai + vizinhos).

## 8. Referências

- **Inline** (`doc_reference` como marca ou bloco): aponta para `{documentId, blockId?, publishedVersionId?}`.
- Renderizada como link clicável com rótulo humano ("Art. 8º do Regimento dos SIGs").
- Mudança na origem/destino dispara verificação: destino intacto → nada; destino alterado → alerta na referência com ações (manter referência à versão histórica; atualizar para o trecho atual; revisar manualmente); destino removido → referência marcada quebrada.
- Permissões: a referência **nunca vaza conteúdo** — quem não vê o documento-destino vê apenas "referência a documento sem acesso" (sem título, se o título for restrito). Detalhes em [search-and-references.md](search-and-references.md).

## 9. Anexos

- Upload vinculado a documento (ou projeto); metadados: nome, tipo, tamanho, autor, data.
- **Herdam permissões do documento** — servidos por URL assinada de curta duração, emitida somente após checagem de acesso.
- Anexo pode ser referenciado por bloco `attachment` com legenda.

## 10. Exportação

- Formatos: **PDF e DOCX**, de qualquer versão publicada ou revisão específica (conforme permissão de visualização).
- Exportação gera registro (`exports`): quem, qual documento, qual versão, formato, quando.
- O renderizador parte da árvore de blocos (nunca de HTML de tela), com numeração derivada idêntica à exibida.
- Importação de DOCX: escopo do Bloco 6+ (conversão para árvore de blocos com ids novos), ver [implementation-plan.md](implementation-plan.md).

## 11. Fora de escopo do motor

- Modelos/templates de documento (não existem no produto).
- Formulários estruturados obrigatórios.
- Armazenamento primário em HTML.
