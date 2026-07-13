# Permissões e Visibilidade — ColabMB

> **Tipo:** regra normativa de autorização. Toda verificação ocorre no servidor
> (RLS/RPCs no Supabase). Esconder botões nunca é suficiente. A cobertura atual deve
> ser confirmada no schema e em [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md).

## 1. Princípios

1. **Negação por padrão** — nenhuma capacidade existe sem concessão explícita pelo contrato do projeto ou pela visibilidade.
2. **Verificação no servidor** — API e banco (RLS) validam toda operação; o frontend apenas reflete o resultado.
3. **Invisibilidade total do privado** — quem não tem acesso não localiza o projeto em busca, feed, notificações, previews, exportações, contadores ou URLs adivinháveis (respostas 404, não 403, para recursos privados).
4. **Restringir sempre é permitido; ampliar exige o dono** — documento pode ser mais restritivo que o projeto; nunca mais aberto sem autorização explícita do dono.
5. **Remoção de acesso preserva histórico** — bloqueia ações futuras; contribuições passadas permanecem visíveis e atribuídas.

## 2. Ordem de precedência

Avaliada nesta ordem; a primeira regra que **nega** encerra a avaliação:

1. **Políticas gerais da plataforma Mensa** (conta autorizada e ativa; Gmail só
   durante a exceção temporária; conta suspensa não age).
2. **Visibilidade e permissões do projeto** (contrato de colaboração).
3. **Regras do documento** (podem restringir o projeto).
4. **Permissões do usuário** (papel + concessões individuais).
5. **Proteções do bloco específico** (livre | orientado | protegido).
6. **Configurações da sugestão ou versão de trabalho** (ex.: rascunho visível só ao autor).

**Exemplo canônico:** projeto permite comentários de todos os associados; documento jurídico interno do mesmo projeto restringe visualização e comentário à comissão jurídica. A regra do documento prevalece por ser mais restritiva.

## 3. Visibilidade de projetos

| Nível | Localizável por | Legível por | Observações |
|---|---|---|---|
| **Privado** | Apenas convidados | Apenas convidados | Invisível em busca/feed/notificações para os demais. |
| **Compartilhado** | Pessoas/grupos/SIGs/diretorias/comissões escolhidos | Idem | Compartilhar com grupo alcança membros atuais do grupo, reavaliado dinamicamente. |
| **Público interno** | Todos os associados autenticados | Todos os associados autenticados | Escrita continua regida pelo contrato. |
| **Público externo** | N/A (versão específica exposta) | Qualquer pessoa, sem login | Só **versões publicadas explicitamente marcadas** para publicação externa. Nunca expõe o projeto, discussões, histórico ou outros documentos. |

Mudança de visibilidade: apenas o dono; sempre auditada; ampliar visibilidade exige confirmação explícita ("este projeto passará a ser visível para...").

## 4. Capacidades

Capacidades atômicas verificadas pelo sistema:

| Capacidade | Código | Descrição |
|---|---|---|
| Visualizar | `view` | Ler projeto/documento e seu histórico visível |
| Comentar | `comment` | Criar comentários, perguntas, anotações, destaques |
| Reagir | `react` | Registrar reações substantivas |
| Acompanhar | `follow` | Seguir/favoritar/receber atualizações |
| Sugerir | `suggest` | Criar sugestões (conjuntos de alterações) |
| Criar versão de trabalho | `workspace` | Criar/editar versões de trabalho |
| Editar diretamente | `edit` | Alterar o texto principal |
| Revisar | `review` | Aprovar, pedir ajustes, recomendar rejeição |
| Integrar | `merge` | Integrar sugestões e versões de trabalho; resolver conflitos |
| Publicar | `publish` | Publicar versões oficiais |
| Administrar regras | `manage_rules` | Alterar contrato, estados, prazos, proteções |
| Convidar | `invite` | Adicionar participantes |
| Administrar projeto | `admin` | Visibilidade, transferência, arquivamento, remoção de participantes |

## 5. Papéis padrão

Matriz padrão (o contrato pode ajustar cada célula, exceto as marcadas como fixas):

| Capacidade | Dono | Responsável | Editor | Revisor | Colaborador | Leitor |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| `comment` | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| `react` | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| `follow` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| `suggest` | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| `workspace` | ✔ | ✔ | ✔ | — | configurável | — |
| `edit` | ✔ | ✔ | ✔ | — | — | — |
| `review` | ✔ | ✔ | — | ✔ | — | — |
| `merge` | ✔ | ✔ | — | — | — | — |
| `publish` | ✔ | configurável | — | — | — | — |
| `manage_rules` | ✔ (fixo) | configurável | — | — | — | — |
| `invite` | ✔ | ✔ | — | — | — | — |
| `admin` | ✔ (fixo, exclusivo) | — | — | — | — | — |

- Papéis são atribuídos a **pessoas ou grupos**, sempre por projeto.
- Uma pessoa acumula o papel mais permissivo entre atribuição individual e via grupo, respeitando restrições do documento.
- O contrato pode conceder capacidades a "todos os associados" quando o projeto é público interno (ex.: todos comentam e sugerem).

## 6. Regras por documento

Um documento pode definir:

- lista própria de quem visualiza/comenta/edita (subconjunto do projeto);
- modo de edição próprio (direta | somente sugestões | congelado);
- exigência de aprovação própria (nº de revisores, sequência);
- prazos próprios.

Validação do sistema: ao salvar regras de documento, rejeitar qualquer configuração **mais permissiva** que o projeto, salvo aprovação explícita do dono registrada em auditoria.

## 7. Proteção de blocos

| Nível | Quem edita | Condições |
|---|---|---|
| **Livre** | Qualquer um com `edit` no documento | — |
| **Orientado** | Qualquer um com `edit` | Condições configuráveis: campo obrigatório; justificativa para remoção; exige referência; exige responsável definido; exige revisão antes de valer |
| **Protegido** | Apenas papéis/pessoas designados na proteção | Demais usuários podem `comment`, `react`, `suggest` e pedir revisão sobre o bloco |

Aplicação: no servidor, toda operação de escrita sobre um bloco valida seu nível de proteção **antes** das regras de sugestão/workspace (um item de sugestão sobre bloco protegido é permitido — a integração é que exige quem tenha poder sobre o bloco).

## 8. Estados e permissões

Estados restringem capacidades independentemente de papel:

| Estado do documento | Efeito |
|---|---|
| Em elaboração | Fluxo normal conforme contrato |
| Aberto para sugestões | `edit` pode ser suspenso se o contrato exigir "somente sugestões" |
| Em revisão | Novas sugestões bloqueadas se configurado; comentários seguem regra do contrato |
| Aguardando aprovação | Somente `review`, `comment`; `edit`/`merge` restritos a responsável |
| Publicado | Versão publicada imutável; trabalho continua em nova revisão do documento |
| Substituído / Arquivado | Somente leitura |

| Estado do projeto | Efeito |
|---|---|
| Congelado | Nenhuma escrita além de comentários, se o contrato permitir |
| Arquivado | Somente leitura para todos, inclusive dono (desarquivar primeiro) |

Prazos do contrato (fim de sugestões, prazo de comentários) fecham as capacidades correspondentes automaticamente na data, com registro em atividade.

## 9. Casos obrigatórios de verificação (testes de aceitação)

1. Usuário sem acesso não vê projeto privado — nem por busca, URL direta, notificação, preview, exportação, contagem ou referência de outro documento.
2. Colaborador pode comentar mas não editar.
3. Sugestão não modifica documento principal antes da integração.
4. Bloco protegido só é alterado por quem possui permissão adequada — inclusive via integração de sugestão.
5. Projeto público interno não aparece para pessoa fora da autenticação "@mensa".
6. Anexo de documento restrito não é acessível por URL direta a quem não vê o documento.
7. Acesso removido: usuário não escreve mais; histórico anterior permanece.
8. Documento restrito dentro de projeto público não vaza em busca, atividade do projeto ou notificações agregadas.
9. Menção a usuário sem acesso **não** concede acesso nem gera notificação com conteúdo.
10. Publicação externa expõe somente a versão marcada, nunca discussões ou histórico.

## 10. Implementação (resumo normativo)

- **RLS (Row-Level Security)** em todas as tabelas com dados de conteúdo; políticas derivadas de `project_members` + visibilidade + regras de documento. Ver [data-model.md](data-model.md).
- Funções SQL utilitárias: `can_view(project_id)`, `can(document_id, capability)` — únicas fontes de decisão, reutilizadas por políticas e API.
- API nunca confia em ids ou flags vindos do cliente para decidir autorização.
- Toda mudança de permissão, papel, visibilidade ou proteção gera registro em `audit_logs`.

## 11. Adendos de 2026-07-12

- **Administrador geral do sistema**: papel global definido por e-mail em
  `system_settings.admin_emails`, verificado por `is_admin()`. Não altera as regras
  de projeto (RLS de conteúdo não consulta `is_admin()`), exceto: ver e restaurar
  material apagado (soft delete) dos Anexos. Pode impedir o login de qualquer conta
  (`auth.users.banned_until`) sem alterar dados. Ver
  [admin-and-moderation.md](admin-and-moderation.md).
- **Bloqueio entre usuários** (`user_blocks`): mútuo e silencioso; oculta
  comentários, conversas, sugestões, mensagens privadas e menções entre o par,
  nos dois sentidos, via RLS (`is_blocked_pair`). Projetos, documentos e
  participação permanecem visíveis; terceiros veem tudo normalmente.
- **Anexos do projeto**: ver = quem vê o projeto; gerenciar (cadastrar, mover,
  pastas, apagar) = dono e responsáveis (`can_manage_links`). Apagar é sempre
  soft delete. Ver [attachments-links.md](attachments-links.md).
- **TEMPORÁRIO (gmail)**: o cadastro/login aceita `@gmail.com` enquanto os
  interruptores globais estiverem ligados — permissão de teste a ser removida
  (procedimento em [admin-and-moderation.md](admin-and-moderation.md)).
