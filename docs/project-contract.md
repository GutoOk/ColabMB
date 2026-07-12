# Contrato de Colaboração do Projeto — ColabMB

> O Contrato de Colaboração é a configuração que responde à pergunta feita na criação do projeto: **"Como este projeto vai funcionar?"**. Não é um modelo reutilizável e não cria documento pronto — define apenas as regras daquele projeto, aplicadas automaticamente pelo sistema.

## 1. Natureza

- Criado junto com o projeto; editável depois apenas por quem tem `manage_rules` (dono; responsável, se autorizado).
- Toda alteração gera evento de auditoria e notificação aos participantes.
- É distinto do **Guia do Projeto**:

| | Contrato de Colaboração | Guia do Projeto |
|---|---|---|
| Natureza | Regras estruturadas | Texto livre em linguagem humana |
| Aplicação | O **sistema aplica automaticamente** | As **pessoas** seguem voluntariamente |
| Exemplo | "Somente revisores podem integrar mudanças" | "Ao sugerir alteração em artigo normativo, explique o impacto e indique eventual conflito com outro artigo" |

## 2. Seções do contrato

### 2.1 Informações básicas

| Campo | Obrigatório | Notas |
|---|:-:|---|
| Nome do projeto | ✔ | |
| Descrição | ✔ | Curta, para listagens |
| Objetivo | — | Exibido na página do projeto |
| Responsável principal | ✔ | Default: criador (dono) |
| Responsáveis auxiliares | — | 0..N |
| Responsável substituto | recomendado | Continuidade do projeto |
| Tags | — | Para busca e organização |
| Grupos relacionados | — | SIGs, diretorias, comissões |
| Prazo geral | — | Data-alvo do projeto |
| Status inicial | ✔ | Default: Rascunho |
| Visibilidade | ✔ | privado \| compartilhado \| publico_interno |

### 2.2 Participação (matriz de capacidades)

Para **cada capacidade**, o criador escolhe separadamente quem a possui. Os valores possíveis de "quem":

- `ninguem`
- `dono`
- `responsaveis`
- `papel:<editor|revisor|colaborador|leitor>`
- `pessoas:[...]` (lista explícita)
- `grupos:[...]` (grupos/SIGs/diretorias/comissões)
- `todos_participantes`
- `todos_associados` (válido apenas se o projeto for público interno)

Capacidades configuráveis: visualizar; comentar; reagir; acompanhar; sugerir alterações; criar versões de trabalho; editar diretamente; revisar; integrar contribuições; publicar versões oficiais; mudar regras do projeto; convidar novas pessoas.

**Exemplo (do produto):**

```yaml
visualizar:            todos_associados
comentar:              todos_associados
reagir:                todos_associados
sugerir:               pessoas_convidadas
editar:                grupos: [equipe-de-redacao]
integrar:              pessoas: [responsavel, revisora-1, revisor-2]
publicar:              dono
```

### 2.3 Regras de funcionamento

| Regra | Tipo | Efeito |
|---|---|---|
| Permite edição direta | bool | Desligada → tudo vira sugestão |
| Mudanças apenas por sugestão | bool | Modo 2 obrigatório |
| Versões de trabalho permitidas | bool | Habilita Modo 3 |
| Prazo mínimo de discussão | dias | Sugestão não pode ser integrada antes de N dias aberta |
| Data final para sugestões | data | Após a data, `suggest` fecha automaticamente |
| Comentários podem ser encerrados | bool | Responsável pode fechar threads |
| Prazo de comentários | data | Após a data, `comment` fecha automaticamente |
| Aprovação obrigatória | bool | Integração exige aprovação de revisores |
| Nº de revisores necessários | int | Mínimo de aprovações para integrar/publicar |
| Modo de aprovação | individual \| conjunta \| por_etapas | Por etapas: sequência ordenada de revisores/grupos |
| Documentos podem ter regras próprias mais restritivas | bool | Habilita seção de regras por documento |
| Áreas protegidas | lista | Blocos/seções com proteção inicial |
| Congelamento | ação | Estado "Congelado" bloqueia escrita |

### 2.4 Guia do Projeto

Campo de texto rico (documento especial do projeto) cobrindo, conforme o criador queira: objetivo; como colaborar; estilo de redação esperado; como justificar sugestões; fontes/referências aceitas; o que está fora do escopo; tratamento de conflitos; critérios de integração; quem toma decisões finais.

O sistema **exibe** o guia com destaque (página do projeto e ao criar primeira sugestão), mas **não o aplica**.

## 3. Fluxo de criação

1. Usuário clica em "Criar projeto".
2. Passo 1 — informações básicas + visibilidade.
3. Passo 2 — participantes e matriz de capacidades (com padrão sensato pré-preenchido conforme visibilidade: privado → só convidados; público interno → associados leem/comentam/reagem, convidados sugerem, dono edita/integra/publica).
4. Passo 3 — regras de funcionamento (todas opcionais; padrão = mínimo de burocracia: edição direta permitida, sem aprovação obrigatória, sem prazos).
5. Passo 4 — Guia do Projeto (opcional, pode ser escrito depois).
6. Passo 5 — criar primeiro(s) documento(s), começando em branco ou com estrutura manual do próprio criador (nunca a partir de modelos prontos).

Projetos informais podem parar no passo 2 — os demais têm defaults leves. Projetos formais preenchem tudo.

## 4. Alteração do contrato

- Quem: `manage_rules`.
- Toda alteração: registrada em auditoria (valor anterior → novo), notificada aos participantes, e **não retroage** sobre atos consumados (sugestões já integradas, versões publicadas).
- Sugestões abertas quando uma regra muda (ex.: passa a exigir 2 revisores) passam a obedecer a regra nova **a partir da mudança**; o sistema sinaliza isso na sugestão.
- Redução de capacidade (ex.: fechar sugestões) não apaga contribuições existentes.

## 5. Continuidade e transferência

- Todo projeto deve permitir definir **responsável substituto**.
- Se o dono sai da função ou perde acesso: o substituto pode assumir via processo formal (solicitação → registro → efetivação), sempre auditado.
- Transferência de propriedade: formal, registrada, e reversível apenas por regras administrativas claras da plataforma (pendência em [decisions.md](decisions.md) sobre quem opera essa reversão).
- Projeto **nunca** fica órfão: sem dono ativo e sem substituto, administradores da plataforma podem designar novo dono, com registro.

## 6. Validações do sistema

- Rejeitar contrato sem responsável principal.
- Rejeitar `todos_associados` em projeto não público interno.
- Rejeitar concessão de `admin` a mais de uma pessoa (dono é único).
- Avisar (não bloquear) quando `integrar`/`publicar` ficarem sem ninguém além do dono.
- Impedir que regras de documento ampliem o contrato (ver [permissions.md](permissions.md) §6).
