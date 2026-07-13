# Plano de Implementação — ColabMB

> **Classificação:** roadmap histórico de longo prazo, não rastreador da tarefa atual
> nem retrato confiável do que falta. Estado atual: [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md).
> Para continuar trabalho entre IAs, use [ai/CURRENT.md](ai/CURRENT.md). Itens aqui
> descrevem direção do produto e podem incluir capacidades ainda não implementadas.

> Divisão por **dependência técnica**, não por versão reduzida do produto. Construir em partes não significa construir algo menor: cada bloco implementa módulos do sistema já desenhado como completo. Nenhum bloco pode exigir refazer o banco ou substituir o editor.

## 0. Pré-código (registro histórico)

1. ✅ Consolidar a especificação e os documentos temáticos em `docs/`.
2. ✅ P-001 (identidade) e P-010 (hospedagem) foram resolvidas em 2026-07-03.
3. Criar wireframes de todas as telas principais ([ux-flows.md](ux-flows.md)).
4. Criar backlog técnico por módulo (issues derivadas deste plano).

## Bloco 1 — Fundação completa

**Entrega:** base de acesso e governança pronta; ainda sem editor completo.

- Autenticação Supabase por e-mail/Google com domínio Mensa e perfis (`auth.users`,
  `profiles`); OIDC institucional permanece evolução opcional.
- Grupos, SIGs, diretorias, comissões (`groups`, `group_members`).
- Projetos, visibilidade, papéis, permissões, contrato de colaboração, guia (`projects`, `project_settings`, `project_members`, `project_roles`, `project_guides`, `project_shares`).
- **Banco de dados final completo** ([data-model.md](data-model.md) — todas as tabelas, mesmo as usadas só em blocos futuros) + **RLS e funções de autorização** + auditoria (`audit_logs`) + outbox.
- Notificações estruturadas (modelo + central no app; e-mail conforme P-001/P-006).
- Estrutura de anexos (storage + URL assinada + herança de permissão).
- Busca-base compatível com permissões (`search_index` para projetos/documentos/pessoas).

**Gate de saída:** testes de RLS por perfil passam ([audit-and-security.md](audit-and-security.md) §9, itens 1, 7, 9, 10); wizard de criação de projeto funcional; auditoria registrando eventos de governança.

## Bloco 2 — Núcleo documental completo

**Entrega:** o editor definitivo sobre a arquitetura final (não um editor descartável).

- Documentos livres; árvore de blocos com ids permanentes; seções, parágrafos, listas, tabelas e referências ([document-engine.md](document-engine.md)).
- Edição rica (Tiptap, schema com `blockId`); salvamento automático; log de operações; sessões → revisões internas com resumo.
- Snapshots; marcos; versões oficiais; comparação entre versões; restauração de bloco, seção ou documento; exportação PDF e DOCX.
- Log de operações já preparado para projeção CRDT (D-004).

**Gate:** restauração cria nova revisão sem apagar posteriores; toda versão publicada reconstruível; diff por bloco correto para mover/dividir/unir.

## Bloco 3 — Colaboração completa

- Comentários por seleção e por bloco; perguntas; anotações; destaques; tarefas; decisões; menções.
- Resolução/reabertura de threads; **reposicionamento de comentários após edição** (âncoras + reancoragem).
- Reações identificadas (substantivas + acompanhamento); seguidores de documento, trecho ou sugestão; atividade por projeto e documento.

**Gate:** comentário sobrevive a pequena edição; usuário sem acesso não consulta nem **infere** comentários privados; tarefa/decisão/anotação com histórico e autor.

## Bloco 4 — Sugestões, versões de trabalho e integração

- Sugestões de substituição/inserção/remoção/movimentação/divisão/fusão; conjuntos de alterações; ciclo de status completo ([collaboration-engine.md](collaboration-engine.md)).
- Versões de trabalho; comparação com o principal; atualização (sync); solicitação de integração.
- Aprovação parcial; solicitação de ajustes; rejeição justificada; **integração seletiva**; conflitos; **resolução visual de conflitos**; atualização de sugestões antigas; rastreamento de qual sugestão entrou em qual versão ([merge-conflicts.md](merge-conflicts.md)).

**Gate:** sugestão não modifica o principal antes da integração; integração parcial preserva o recusado; nenhum conflito resolvido sem autor humano; rastreabilidade sugestão→revisão→versão publicada.

## Bloco 5 — Regras avançadas de funcionamento

- Regras específicas por projeto e por documento; revisão obrigatória; múltiplos responsáveis; aprovação em sequência (etapas).
- Prazos de comentários e de sugestões (fechamento automático); congelamento; bloqueio de comentários.
- Blocos livres/orientados/protegidos com condições (justificativa obrigatória para remoção etc.).
- Responsáveis substitutos; arquivamento; publicação interna consolidada; **publicação externa controlada**.

**Gate:** bloco protegido inalterável sem permissão (inclusive via integração); prazos fecham capacidades no servidor; publicação externa expõe só a versão marcada.

## Bloco 6 — Experiência completa e gestão

- Página inicial; projetos públicos internos; meus projetos; documentos acompanhados.
- Caixa de entrada do responsável; central de pendências.
- Busca avançada + filtros; referências entre documentos (painel, avisos de mudança); painel de participação; painel de decisões; relatórios.
- Configurações de notificações; **responsividade completa para celular; acessibilidade** ([ux-flows.md](ux-flows.md) §15).

**Gate:** fluxos ponta a ponta utilizáveis em mobile; auditoria de acessibilidade básica; busca respeita permissões em todos os tipos.

## Bloco 7 — Colaboração simultânea e robustez final

- Edição simultânea em tempo real (Yjs); presença; prevenção de sobrescrita; sincronização.
- Conexão instável; recuperação de sessão; bloqueio lógico quando necessário.
- Consistência entre edição direta, sugestões e versões de trabalho — **sobre o mesmo modelo**, nunca sistema paralelo.

**Gate:** duas pessoas editam sem perda; queda de conexão não perde conteúdo; histórico/sessões coerentes com edição simultânea.

## Forma histórica de dividir módulos

O protocolo operacional vigente está em [ai/README.md](ai/README.md). O modelo abaixo
permanece como exemplo de decomposição por módulo, não como instrução de sessão:

```
Objetivo: Implementar comentários, anotações, destaques, tarefas e decisões.
Contexto obrigatório: docs/domain-model.md, docs/permissions.md,
  docs/editor-versioning.md, docs/collaboration-engine.md
Escopo: tabelas e políticas; APIs; interface no editor; notificações; testes.
Fora de escopo: não alterar o modelo de versões; não criar mecanismo paralelo
  de comentários; não alterar permissões globais; não tocar docs não relacionados.
Critérios de aceite: comentários sobrevivem a pequenas edições; sem acesso não
  se consulta nem infere comentários privados; resolver/reabrir/reposicionar/
  obsoleto; tarefa, decisão e anotação com histórico e autor.
```

### Papéis de agente

| Agente | Responsável por | Não faz |
|---|---|---|
| **Arquitetura** | visão geral; decisões técnicas; consistência entre módulos; contratos front/back/banco; revisão de mudanças arquiteturais | grandes telas |
| **Banco e Segurança** | PostgreSQL; migrations; RLS; permissões; funções; logs; integridade; índices; privacidade | — nenhuma tela é segura sem sua validação |
| **Editor e Documento** | editor rico; blocos; estrutura; salvamento; revisões; snapshots; comparação; restauração; exportação | |
| **Colaboração** | comentários; sugestões; versões de trabalho; conflitos; aprovação; integração; reações; tarefas; decisões | |
| **UX e Frontend** | navegação; componentes; responsividade; acessibilidade; fluxo de criação; painel de revisão; caixa de entrada; visualização de versões | |
| **Qualidade e Auditoria** | revisão de código; testes; falhas de permissão; regressões; inconsistências; performance; auditoria de escopo | **não cria recursos** — verifica aderência às decisões |

Regra: nenhum agente altera regras centrais sem atualizar a documentação correspondente em `docs/`.

## Testes durante o desenvolvimento

Sem teste humano institucional por fases. Cada módulo entregue inclui: testes unitários; de integração; **de permissões**; de fluxo; de regressão; dados fictícios; revisão por outro agente.

Testes obrigatórios permanentes (suíte de regressão desde o Bloco 1, ampliada por bloco):

1. Usuário sem acesso não vê projeto privado.
2. Colaborador comenta mas não edita.
3. Sugestão não modifica documento principal antes da integração.
4. Integração parcial preserva a parte recusada no histórico.
5. Restauração cria nova revisão e não apaga versões posteriores.
6. Comentário continua vinculado após alteração pequena no trecho.
7. Projeto público interno não aparece fora da autenticação.
8. Bloco protegido só alterado com permissão adequada.

## Teste humano final

Somente com os blocos integrados (sistema completo: projetos + permissões + documentos + editor + comentários + sugestões + reações + versões de trabalho + mesclagem + conflitos + versões oficiais + histórico + prazos + decisões + busca + notificações + responsividade + segurança).

Objetivo do teste humano — **não** descobrir funções faltantes, e sim: confusão de linguagem; navegação; excesso de cliques; leitura; responsividade; atritos de colaboração real; ajustes de permissão; melhorias de UX.

## Sequência prática consolidada

1. ✅ docs/ consolidada → 2. arquitetura técnica → 3. banco completo → 4. segurança/RLS → 5. wireframes → 6. backlog por módulo → 7. Bloco 1 → 8. Bloco 2 → 9. Bloco 3 → 10. Bloco 4 → 11. Bloco 5 → 12. Bloco 6 → 13. Bloco 7 → 14. testes automatizados completos → 15. revisão técnica por agentes independentes → 16. teste humano com o sistema integral.
