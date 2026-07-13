# Especificação do Produto — ColabMB (Mensa Colabora)

> **Status:** Fonte de verdade funcional. Qualquer mudança de escopo deve ser refletida aqui e em [decisions.md](decisions.md).
> Este documento define o produto desejado; não comprova implementação. Consulte
> [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md) para o estado atual.

## 1. Conceito

O ColabMB é uma plataforma interna para **construir, revisar, discutir, aprovar e publicar documentos coletivamente**, com lógica inspirada no GitHub, mas adaptada a textos — formais ou informais.

Ele serve para:

- regimentos, políticas, manuais e pareceres;
- planejamento estratégico;
- propostas de projetos e eventos;
- textos de grupos locais e SIGs;
- relatórios, atas e documentos de trabalho;
- artigos, manifestos, ideias e documentos livres.

O sistema **não terá modelos prontos para copiar**. Cada pessoa que cria um projeto define, naquele momento, como aquele projeto específico funcionará: quem participa, como se edita, como se sugerem mudanças, quem revisa, quem integra contribuições, quais trechos são protegidos, se há prazo, se há publicação final e quais regras explicam o trabalho.

Essa configuração é o **Contrato de Colaboração do Projeto** (ver [project-contract.md](project-contract.md)) e funciona como um contrato de funcionamento daquele espaço.

## 2. Princípios centrais

1. **Flexibilidade de conteúdo** — qualquer tipo de texto pode ser criado, sem estrutura obrigatória.
2. **Colaboração identificada** — todas as contribuições têm autor, data, histórico e contexto. Não há edição anônima.
3. **Liberdade com regras claras** — o criador decide o grau de abertura e proteção do projeto.
4. **Histórico permanente** — nenhuma alteração relevante desaparece sem deixar rastros; versões anteriores podem ser recuperadas.
5. **Sugestões não alteram automaticamente o texto principal** — mudanças podem ser discutidas e integradas seletivamente.
6. **Reações comunitárias não substituem decisão formal** — curtidas, apoio e ressalvas são termômetro, não votação.
7. **Eficiência acima de estética decorativa** — interface bonita, mas prioritariamente rápida, limpa e funcional para leitura, revisão e decisão.
8. **Sem burocracia desnecessária** — um projeto informal pode ser simples; um regimento pode ser rigoroso. O criador escolhe.

## 3. Identidade e acesso

- Regra permanente: acesso com conta institucional **"@mensa"**. Durante testes,
  existe exceção temporária e administrável para `@gmail.com` (D-009/M15).
- Identidade exibida pode conter: nome, MB (número de membro), foto opcional, grupo/SIG/área institucional quando aplicável.
- O e-mail não precisa ficar visível para outros usuários.

### Níveis de visibilidade

| Nível | Regra |
|---|---|
| **Privado** | Apenas pessoas explicitamente convidadas conseguem localizar ou acessar o projeto. |
| **Compartilhado** | Visível apenas para pessoas, grupos, SIGs, diretorias ou comissões escolhidas pelo criador. |
| **Público interno** | Todos os associados autenticados com conta "@mensa" podem localizar e ler. |
| **Público externo** | Opcional; o responsável publica uma **versão específica** para fora da Mensa. Modo separado do "público interno" para evitar exposição acidental. |

Detalhamento completo em [permissions.md](permissions.md).

## 4. Estrutura geral da plataforma

```
ColabMB
│
├── Projetos
│   ├── Documentos
│   ├── Guia do projeto
│   ├── Participantes e permissões
│   ├── Sugestões abertas
│   ├── Versões de trabalho
│   ├── Decisões
│   ├── Atividades
│   └── Arquivos e referências
│
├── Meus projetos
├── Projetos públicos internos
├── Sugestões aguardando minha revisão
├── Documentos acompanhados
├── Notificações
└── Busca geral
```

A unidade principal é o **Projeto**. Um projeto pode conter um ou vários documentos relacionados.

**Exemplo formal** — Projeto: Reforma do Regimento dos SIGs. Documentos: Minuta principal; Exposição de motivos; Comparativo com o texto anterior; Parecer jurídico; Perguntas frequentes; Registro de decisões.

**Exemplo informal** — Projeto: Ideias para evento do Mensampa. Documentos: Brainstorm; Proposta de programação; Lista de convidados.

## 5. Configuração de colaboração do projeto

Ao criar um projeto, o responsável responde: **"Como este projeto vai funcionar?"**

A configuração (Contrato de Colaboração do Projeto) não é modelo reutilizável e não cria documento pronto — define apenas as regras daquele projeto. Detalhes em [project-contract.md](project-contract.md).

Resumo:

- **Informações básicas:** nome, descrição, objetivo, responsável principal, responsáveis auxiliares, tags, grupos relacionados, prazo geral (se houver), status inicial.
- **Participação:** quem pode visualizar, comentar, reagir, acompanhar, sugerir alterações, criar versões de trabalho, editar diretamente, revisar, integrar contribuições, publicar versões oficiais, mudar regras do projeto, convidar novas pessoas — cada capacidade definida separadamente.
- **Regras de funcionamento:** edição direta permitida ou não; mudanças só por sugestão; versões de trabalho permitidas; prazo mínimo de discussão; data final para sugestões; encerramento de comentários; aprovação obrigatória; número de revisores; aprovação individual, conjunta ou por etapas; regras próprias mais restritivas por documento; áreas protegidas.
- **Guia do Projeto:** documento especial, em linguagem humana, com objetivo, forma de colaborar, estilo, justificativas esperadas, fontes aceitas, escopo, tratamento de conflitos, critérios de integração e quem decide.

**Diferença essencial:**
- *Configuração do projeto* = regras que o **sistema aplica automaticamente**.
- *Guia do projeto* = **orientações humanas** que ajudam a colaborar melhor.

## 6. Estrutura dos documentos

O sistema não obriga a trabalhar com "capítulos", "artigos" ou "formulários". O documento é livre, mas internamente organizado em **blocos**: título, subtítulo, parágrafo, item de lista, checklist, tabela, célula de tabela, artigo, inciso, alínea, citação, imagem, legenda, anexo, bloco de aviso, referência a outro documento.

O usuário vê um editor natural. Por baixo, o sistema atribui **identificadores permanentes** a cada bloco, garantindo que comentários, sugestões e referências continuem vinculados ao trecho correto mesmo se ele for movido ou renumerado. Detalhes em [document-engine.md](document-engine.md).

## 7. Camadas de edição

- **Camada 1 — Bloco:** menor unidade estrutural estável (parágrafo, item, artigo, inciso, célula). Serve para histórico, comparação, comentários, movimentação, proteção e restauração. Blocos são criados automaticamente ao digitar.
- **Camada 2 — Seleção:** o usuário pode selecionar palavra, frase, trecho, parágrafo ou vários blocos para comentar, sugerir substituição/exclusão, mover seção, criar subseção.
- **Camada 3 — Conjunto de alterações:** várias mudanças agrupadas em uma proposta única (equivalente a Pull Request). Nomes de interface possíveis: Sugestão de alteração; Proposta de integração; Conjunto de mudanças; Versão proposta.

## 8. Modos de edição

- **Modo 1 — Edição direta:** editores autorizados trabalham no texto principal em tempo real; o sistema registra alterações **por sessão** (autor, período, resumo de mudanças). Adequado a equipes pequenas e confiáveis.
- **Modo 2 — Sugestões:** o texto principal não é alterado; a pessoa seleciona o trecho e escolhe sugerir substituição, remoção, inclusão, mover, dividir, unir ou propor nova seção. A proposta fica como camada sobre o texto. Ideal para documentos institucionais e projetos abertos.
- **Modo 3 — Versões de trabalho:** cópia de trabalho vinculada ao documento principal, para mudanças maiores. A interface **não usa** os termos *branch* ou *fork*; usa: Criar versão de trabalho; Comparar com texto principal; Atualizar com alterações do texto principal; Solicitar integração; Encerrar versão de trabalho.

## 9. Sugestões e integração

Cada sugestão registra: autor, data, documento, trecho original, trecho proposto, justificativa, versão-base, comentários, reações, revisores, status, decisão final.

**Status possíveis:** Rascunho; Aberta para comentários; Em revisão; Ajustes solicitados; Aprovada; Integrada; Parcialmente integrada; Recusada; Retirada pelo autor; Substituída por outra sugestão; Em conflito.

**Ações do responsável:** aceitar integralmente; aceitar apenas partes; editar antes de integrar; combinar com outra sugestão; pedir ajustes; marcar como duplicada; adiar; transformar em versão de trabalho; recusar com justificativa; integrar e gerar nova revisão.

A recusa **não apaga** a proposta — permanece no histórico com motivo registrado. Detalhes em [collaboration-engine.md](collaboration-engine.md).

## 10. Mesclagem e conflitos

- Mudanças **não conflitantes**: integração automática possível.
- Mudanças **conflitantes**: decisão humana obrigatória, em tela de resolução mostrando texto atual, texto sugerido e campo editável de texto final.
- O responsável pode: manter o atual; aceitar o sugerido; combinar; criar terceira redação; aceitar parte; devolver ao autor.
- **Nenhum conflito é resolvido silenciosamente.** Detalhes em [merge-conflicts.md](merge-conflicts.md).

## 11. Atualização de sugestões antigas

Sugestão é criada sobre uma versão-base. Se o texto principal mudar depois:

- alteração **não afeta** o mesmo trecho → sugestão continua válida;
- trecho **foi alterado** → o sistema avisa e oferece: atualizar sugestão; comparar com texto atual; resolver conflito; encerrar como obsoleta. A atualização preserva a discussão anterior.

## 12. Histórico, revisões e versões oficiais

Três níveis distintos:

| Nível | Descrição | Exemplo |
|---|---|---|
| **Revisão interna** | Mudanças pequenas e contínuas do trabalho diário | Revisão 1.0.14 → 1.0.15 → 1.0.16 |
| **Marco de trabalho** | Versão importante para acompanhamento interno | "Texto consolidado após consulta comunitária" |
| **Versão oficial publicada** | Estável, identificada e **imutável** | 1.0, 1.1, 1.2, 2.0 |

A publicação mostra: data; responsáveis; resumo das mudanças; documentos relacionados; aprovação exigida; comentários relevantes; link de comparação com a versão anterior. Detalhes em [editor-versioning.md](editor-versioning.md).

## 13. Restauração e recuperação

Nada é apagado definitivamente no fluxo normal. O responsável pode: abrir qualquer versão anterior; comparar duas versões; recuperar trecho, capítulo ou documento inteiro; desfazer integração; reabrir sugestão antiga.

**Restaurar uma versão não apaga as posteriores** — a restauração gera nova revisão (ex.: v1.6 restaura o Art. 8º da v1.4; v1.5 permanece no histórico).

## 14. Tipos de interação

- **Comentário** — conversa/argumento. *"Esta expressão pode gerar interpretação ambígua."*
- **Pergunta** — pede resposta clara. *"Quem será responsável por esta validação?"*
- **Anotação** — contextualiza sem abrir discussão. *"Trecho inspirado no regulamento de 2024."*
- **Destaque** — marca visual: ponto controverso; precisa de fonte; precisa de revisão jurídica; precisa de simplificação; possível duplicidade; boa formulação; risco de conflito; decisão pendente.
- **Tarefa** — ação concreta com responsável e prazo.
- **Decisão** — registra encerramento de discussão, com motivo e responsável.

## 15. Comentários que acompanham o texto

Cada comentário liga-se a: bloco do documento; trecho selecionado; texto citado; contexto antes/depois da seleção. Se o trecho mudar levemente, o sistema **reposiciona automaticamente**. Se for removido ou alterado demais, o comentário entra em estado "precisa de reposicionamento", com ações: reposicionar; converter em comentário geral da seção; encerrar como resolvido; marcar como obsoleto.

**Comentários não desaparecem porque alguém editou o documento.**

## 16. Feedback comunitário

Sem votação formal. Reações mostram o termômetro da comunidade.

- **Reações substantivas** (uma principal por pessoa por item, alterável): Apoio; Boa redação; Útil; Tenho ressalvas; Precisa de revisão; Quero discutir; Discordo; Concordo com a justificativa.
- **Reações de acompanhamento** (separadas): Favoritar; Seguir; Receber atualizações.

Reações são **identificadas** e visíveis para quem tem acesso ao projeto. Não geram aprovação automática, não substituem revisão e não são deliberação institucional.

## 17. Papéis dentro do projeto

| Papel | Capacidades |
|---|---|
| **Dono** | Alterar visibilidade; definir regras; transferir propriedade; nomear responsáveis; arquivar; publicar; definir permissões; remover participantes. |
| **Responsável** | Revisar sugestões; resolver conflitos; distribuir tarefas; fechar comentários; integrar alterações; publicar (se autorizado). |
| **Editor** | Editar diretamente ou trabalhar em versões de trabalho. |
| **Revisor** | Aprovar; pedir ajustes; comentar; recomendar rejeição; validar requisitos do projeto. |
| **Colaborador** | Comentar; reagir; sugerir alterações; acompanhar; criar versões de trabalho quando permitido. |
| **Leitor** | Apenas visualizar e acompanhar. |

Papéis são **por projeto** — uma pessoa pode ser editora num projeto, revisora noutro e leitora num terceiro.

## 18. Proteção de partes do documento

Cada bloco pode ser: **Livre** (editores autorizados podem mudar/mover/excluir); **Orientado** (editável com condições — campo obrigatório, exige justificativa/referência/responsável/revisão); **Protegido** (não alterável por colaboradores comuns — regras institucionais, avisos legais, trechos aprovados, cláusulas obrigatórias). Quem não pode editar pode comentar, reagir, sugerir alteração e pedir revisão.

## 19. Regras de prioridade

Ordem de precedência (da maior para a menor):

1. Políticas gerais da plataforma Mensa
2. Visibilidade e permissões do projeto
3. Regras do documento
4. Permissões do usuário
5. Proteções do bloco específico
6. Configurações da sugestão ou versão de trabalho

Um documento pode ser **mais restritivo** que o projeto, mas não pode abrir permissões além das do projeto sem autorização explícita do dono.

## 20. Estados

**Projeto:** Rascunho; Aberto à colaboração; Em revisão; Congelado; Publicado; Arquivado.

**Documento:** Em elaboração; Aberto para sugestões; Em revisão; Aguardando aprovação; Publicado; Substituído; Arquivado.

O criador pode escolher **nomes de exibição amigáveis**, mas o sistema mantém os estados internos para coerência (ex.: interno "Em revisão", exibido "Consolidação final").

## 21. Interface principal

- **Página inicial:** projetos recentes; acompanhados; menções; sugestões aguardando revisão; tarefas atribuídas; prazos próximos; atividade recente; projetos públicos internos em destaque.
- **Página do projeto:** objetivo; responsáveis; participantes; regras de colaboração; documentos; guia; prazos; sugestões abertas; decisões; atividade; versões publicadas.
- **Editor de documento:** esquerda = estrutura/navegação; centro = texto; direita = comentários, sugestões, reações, tarefas e histórico do trecho selecionado (recolhida quando não usada); topo = projeto, documento, status, versão, responsáveis, comparação, publicar.
- **Caixa de entrada do responsável:** sugestões abertas; comentários sem resposta; tarefas pendentes; conflitos de edição; versões de trabalho aguardando análise; prazos próximos; documentos prontos para publicar.

Detalhes em [ux-flows.md](ux-flows.md).

## 22. Busca e organização

A busca localiza: palavras no conteúdo; títulos; autores; MB; projetos; tags; comentários; sugestões; documentos publicados; documentos privados aos quais o usuário tem acesso; decisões; tarefas; referências; período; status.

Projetos públicos internos encontráveis por tema, grupo, área e tags. **Projetos privados não aparecem** em busca, feed, sugestões ou notificações para quem não possui acesso. Detalhes em [search-and-references.md](search-and-references.md).

## 23. Referências entre documentos

Vínculos clicáveis entre documentos e trechos (ex.: "Ver Art. 8º do Regimento dos SIGs"). Quando origem ou destino muda, o sistema avisa: manter referência à versão histórica; atualizar para o trecho atual; revisar manualmente.

## 24. Notificações

Imediatas ou resumo diário, à escolha do usuário. Eventos: nova sugestão em documento acompanhado; comentário em trecho seguido; resposta; menção; solicitação de revisão; mudança de status; decisão; tarefa atribuída; prazo próximo; versão publicada; acesso concedido/removido. **Agrupamento obrigatório** para evitar excesso. Detalhes em [notifications.md](notifications.md).

## 25. Segurança, privacidade e auditoria

Regras técnicas obrigatórias:

- todas as permissões verificadas **pelo servidor** — esconder botões não basta;
- documentos privados não aparecem em busca, preview, exportação ou notificações de pessoas sem acesso;
- anexos herdam as permissões do documento;
- todas as mudanças relevantes entram em log;
- exportações registram quem exportou e qual versão;
- acesso removido bloqueia alterações futuras sem destruir histórico anterior;
- toda transferência de propriedade registrada.

**Auditoria:** cada evento registra quem fez, o que fez, em qual projeto/documento, quando, versão anterior, versão posterior, motivo (quando informado).

**Continuidade:** todo projeto permite definir responsável substituto; transferência formal, registrada e reversível apenas por regras administrativas claras. Detalhes em [audit-and-security.md](audit-and-security.md).

## 26. Arquitetura técnica recomendada

- Editor baseado em **ProseMirror/Tiptap**; estrutura em JSON; identificador único por bloco; colaboração em tempo real por **CRDT (Yjs)**; histórico de operações e snapshots.
- Banco relacional **PostgreSQL**.
- Controle de versões = texto atual + operações de mudança + snapshots imutáveis + versões publicadas. Não salvar cópia inteira a cada tecla: salvar continuamente, agrupar por sessão, registrar conjuntos de mudanças, snapshots em marcos, comparação e restauração.

Detalhes em [technical-architecture.md](technical-architecture.md) e [data-model.md](data-model.md).

## 27. Fluxo completo de uso

**Criar projeto:** criar → nome/objetivo/visibilidade → participantes e permissões → regras de contribuição → Guia do Projeto → documentos → começar em branco ou estrutura própria.

**Trabalhar:** editores escrevem ou criam versões de trabalho → colaboradores comentam, destacam e sugerem → comunidade reage → revisores analisam → responsável resolve conflitos → mudanças aprovadas são integradas → documento acumula revisões internas.

**Publicar:** responsável encerra/limita contribuições → revisores exigidos aprovam → comentários pendentes resolvidos ou registrados → publica a versão → sistema gera registro de mudanças → versão disponível para consulta e comparação.

## 28. Exemplo prático de referência

Projeto "Reforma do Regimento dos SIGs" (público interno): leitura/comentários/reações/sugestões para todos os associados; edição direta pela equipe de redação; revisão pela Comissão de SIGs e Diretoria Jurídica; integração por responsável + um revisor; publicação pelo responsável principal; prazo para sugestões 20/08/2026.

Fluxo: associada sugere nova redação do Art. 7º → 5 comentários, 10 "Apoio", 3 "Tenho ressalvas" → revisor pede alteração → autora ajusta → outro editor modifica o mesmo artigo no texto principal → sistema sinaliza conflito → responsável combina as versões e registra decisão ("aceita parcialmente; exigência de dez membros reduzida para oito") → integração gera nova revisão → ao encerrar a consulta, publica-se a versão 1.2.

## 29. Estratégia de construção

**O sistema será construído desde o início como produto final** — arquitetura, banco, permissões, editor, versões, mesclagem, comentários, reações, tarefas, decisões e fluxos avançados. As fases são **blocos técnicos** de uma única aplicação completa, não produtos reduzidos. Não haverá MVP simplificado, piloto limitado nem abertura prematura para associados.

Durante o desenvolvimento: testes automatizados, revisão por agentes, testes técnicos internos, dados fictícios, validação de segurança, validação de fluxos ponta a ponta. O teste humano ocorre apenas com o sistema integral pronto. Detalhes em [implementation-plan.md](implementation-plan.md).

## 30. Critérios de sucesso

O sistema cumpre sua função quando:

- qualquer associado consegue comentar ou sugerir **sem entender GitHub**;
- responsáveis integram mudanças sem perder controle;
- ninguém precisa procurar no WhatsApp qual foi a última versão;
- comentários não se perdem quando o texto muda;
- toda versão publicada pode ser reconstruída;
- projetos privados não vazam em busca ou notificações;
- reações comunitárias são úteis sem substituir decisões;
- documentos formais podem ter rigor; informais continuam leves;
- a Mensa acumula memória institucional em vez de depender de pessoas, grupos e conversas dispersas.
