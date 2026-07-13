# Modelo de Domínio — ColabMB

> **Tipo:** modelo conceitual normativo. Define entidades/invariantes desejadas, não
> prova que toda entidade tenha UI ou tabela atual. Estado: [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md);
> banco real: [ai/DATABASE-MAP.md](ai/DATABASE-MAP.md).

## 1. Visão geral

```
Usuário ──possui── Perfil Mensa
Usuário ──pertence a── Grupo/SIG/Diretoria/Comissão

Projeto ──possui── Contrato de Colaboração
Projeto ──possui── Guia do Projeto (documento especial)
Projeto ──tem N── Participantes (com Papel e Permissões)
Projeto ──contém N── Documentos
Projeto ──registra N── Eventos de Atividade / Auditoria / Decisões

Documento ──composto por N── Blocos (árvore)
Documento ──acumula N── Revisões Internas
Documento ──possui N── Snapshots
Documento ──possui N── Versões Publicadas
Documento ──possui N── Versões de Trabalho
Documento ──possui N── Referências / Anexos / Permissões próprias

Sugestão (Conjunto de Alterações) ──contém N── Itens de Alteração
Sugestão ──recebe N── Revisões de Sugestão / Aprovações / Comentários / Reações
Sugestão ──pode gerar── Conflitos ──resolvidos por── Resoluções de Conflito

Comentário ──ancorado por── Âncora de Comentário ──aponta para── Bloco/Seleção
Tarefa / Decisão / Anotação / Destaque ──vinculados a── trecho, sugestão ou projeto
```

## 2. Identidade e organização

### Usuário (`User`)
Conta autenticada via provedor institucional "@mensa".
- **Atributos:** id, e-mail institucional (não exibido publicamente), status da conta (ativo, suspenso, desligado), preferências de notificação.
- **Invariantes:** contas normais são "@mensa" (com exceção Gmail temporária de
  testes); nenhuma ação é anônima; desligamento não apaga histórico de contribuições.

### Perfil Mensa (`MemberProfile`)
Identidade exibida do usuário.
- **Atributos:** nome de exibição, MB (número de membro), foto opcional, vínculos institucionais exibíveis.
- **Invariantes:** 1:1 com Usuário; e-mail nunca exposto pelo perfil.

### Grupo (`Group`)
Grupo local, SIG, diretoria ou comissão.
- **Atributos:** nome, tipo (grupo_local | sig | diretoria | comissao), membros.
- **Uso:** alvo de compartilhamento de projetos e de atribuição de permissões coletivas.

## 3. Projeto e governança

### Projeto (`Project`)
Unidade principal da plataforma.
- **Atributos:** nome, descrição, objetivo, tags, grupos relacionados, prazo geral opcional, visibilidade (privado | compartilhado | publico_interno), estado (rascunho | aberto | em_revisao | congelado | publicado | arquivado), nome de exibição customizado por estado.
- **Relacionamentos:** 1 dono; N responsáveis auxiliares; 1 responsável substituto (continuidade); 1 Contrato de Colaboração; 0..1 Guia; N documentos.
- **Invariantes:** sempre há exatamente um dono; a transferência de propriedade é registrada em auditoria; projeto arquivado é somente leitura.

### Contrato de Colaboração (`ProjectContract`)
Regras aplicadas automaticamente pelo sistema (ver [project-contract.md](project-contract.md)).
- **Atributos:** matriz de capacidades por papel/grupo/pessoa; modos de edição habilitados; prazos (mínimo de discussão, fim de sugestões); política de aprovação (nenhuma | individual | conjunta | por_etapas, nº de revisores); permissão de versões de trabalho; permissão de encerrar comentários.
- **Invariantes:** alterações no contrato geram evento de auditoria; documento pode restringir mais, nunca ampliar sem autorização do dono.

### Guia do Projeto (`ProjectGuide`)
Documento especial com orientações humanas (não aplicadas pelo sistema).

### Participante do Projeto (`ProjectMember`)
- **Atributos:** usuário ou grupo, papel, data de entrada, convidado por, status (ativo | removido).
- **Invariantes:** remoção bloqueia ações futuras mas preserva histórico.

### Papel e Permissão (`Role`, `Permission`)
Papéis padrão: **dono, responsável, editor, revisor, colaborador, leitor** — definidos **por projeto**. Capacidades granulares (visualizar, comentar, reagir, acompanhar, sugerir, criar versão de trabalho, editar, revisar, integrar, publicar, mudar regras, convidar) podem ser ajustadas no contrato. Ver [permissions.md](permissions.md).

## 4. Documento e conteúdo

### Documento (`Document`)
- **Atributos:** título, projeto, estado (em_elaboracao | aberto_sugestoes | em_revisao | aguardando_aprovacao | publicado | substituido | arquivado), nome de exibição do estado, regras próprias (mais restritivas que o projeto), permissões próprias opcionais.
- **Invariantes:** pertence a exatamente um projeto; regras próprias nunca ampliam permissões do projeto sem autorização do dono.

### Bloco do Documento (`DocumentNode`)
Menor unidade estrutural estável.
- **Atributos:** id permanente (imutável durante toda a vida do bloco), tipo (título, subtítulo, parágrafo, item de lista, checklist, tabela, célula, artigo, inciso, alínea, citação, imagem, legenda, anexo, aviso, referência), conteúdo (JSON ProseMirror), posição na árvore (pai + ordem), nível de proteção (livre | orientado | protegido), condições (para blocos orientados).
- **Invariantes:** o id **nunca muda**, mesmo com movimentação ou renumeração; âncoras (comentários, sugestões, referências) apontam para o id, não para posição; a numeração exibida (Art. 7º, §1º) é derivada, não armazenada como identidade.

### Proteção de Bloco (`BlockProtection`)
- **Níveis:** livre; orientado (condições: campo obrigatório, justificativa para remoção, exige referência, exige responsável, exige revisão); protegido (só papéis autorizados alteram).
- **Invariantes:** remoção de proteção é evento de auditoria.

## 5. Versionamento

### Revisão Interna (`DocumentRevision`)
Mudança contínua do trabalho diário, agrupada por sessão de edição.
- **Atributos:** número sequencial (ex. 1.0.14), autor, sessão (início/fim), conjunto de operações, resumo derivado (X parágrafos modificados, Y seções criadas).

### Snapshot (`DocumentSnapshot`)
Estado completo e imutável do documento em um instante. Criado em marcos, publicações e periodicamente para acelerar reconstrução.

### Marco de trabalho (`Milestone`)
Snapshot nomeado para acompanhamento interno (ex.: "Texto consolidado após consulta comunitária").

### Versão Publicada (`PublishedVersion`)
- **Atributos:** número (1.0, 1.1, 2.0), data, responsáveis, resumo das mudanças, aprovações exigidas/coletadas, snapshot associado, link de comparação com a anterior, escopo de publicação (interna | externa).
- **Invariantes:** **imutável** após publicação; publicação externa é ato separado e explícito; toda versão publicada pode ser reconstruída.

### Versão de Trabalho (`Workspace`)
Cópia de trabalho vinculada ao documento principal (equivalente a branch, termo não exibido).
- **Atributos:** nome, documento-base, revisão-base, membros, estado (ativa | integracao_solicitada | integrada | encerrada), revisões próprias.
- **Operações:** comparar com principal; atualizar com alterações do principal; solicitar integração; encerrar.

## 6. Sugestões e integração

### Conjunto de Alterações / Sugestão (`ChangeSet`)
Proposta de mudança que **não altera o texto principal** até ser integrada.
- **Atributos:** autor, data, documento, versão-base, justificativa, status (rascunho | aberta | em_revisao | ajustes_solicitados | aprovada | integrada | parcialmente_integrada | recusada | retirada | substituida | em_conflito), decisão final, sugestão substituta (quando aplicável).
- **Invariantes:** recusa preserva a proposta e o motivo no histórico; integração registra **qual sugestão entrou em qual revisão**; integração parcial preserva a parte recusada.

### Item de Alteração (`ChangeSetItem`)
Uma operação da sugestão: substituir | inserir | remover | mover | dividir | unir | nova_secao, com bloco(s)-alvo, trecho original e trecho proposto. Cada item pode ser aceito/recusado individualmente (integração seletiva).

### Revisão de Sugestão (`ChangeSetReview`) e Aprovação (`Approval`)
Parecer de revisor: aprovar | pedir ajustes | recomendar rejeição, com comentário. Aprovações contam para a política do contrato (nº de revisores; individual/conjunta/por etapas).

### Conflito (`MergeConflict`) e Resolução (`MergeResolution`)
- Conflito surge quando duas mudanças tocam o(s) mesmo(s) bloco(s).
- **Resolução registra:** texto atual, texto sugerido, texto final integrado, quem resolveu, estratégia (manter | aceitar | combinar | terceira_redacao | parcial | devolver).
- **Invariante:** nenhum conflito é resolvido silenciosamente; toda resolução tem autor humano.

## 7. Interações

### Comentário (`Comment`) e Thread (`CommentThread`)
- **Tipos de thread:** comentário, pergunta.
- **Estados:** aberto | resolvido | reaberto | obsoleto | precisa_reposicionamento.
- **Invariantes:** comentários sobrevivem a edições pequenas (reancoragem automática); nunca somem por edição do texto.

### Âncora de Comentário (`CommentAnchor`)
- **Atributos:** id do bloco, offsets da seleção, texto citado, contexto antes/depois.
- **Comportamento:** reposicionamento automático em mudanças leves; estado "precisa de reposicionamento" quando o trecho é removido/alterado demais, com ações: reposicionar; converter em comentário geral da seção; resolver; marcar obsoleto.

### Anotação (`Annotation`)
Contextualização sem discussão, ancorada como comentário.

### Destaque (`Highlight`)
Marcação visual tipada: controverso | precisa_fonte | revisao_juridica | simplificacao | duplicidade | boa_formulacao | risco_conflito | decisao_pendente.

### Tarefa (`Task`)
- **Atributos:** título, responsável (pessoa ou grupo), prazo, origem (comentário/trecho/sugestão), estado (aberta | em_andamento | concluida | cancelada), histórico.

### Decisão (`Decision`)
Registro formal do encerramento de uma discussão.
- **Atributos:** texto da decisão, motivo, responsáveis, vínculo (sugestão, trecho, comentário ou projeto), data.
- **Invariante:** imutável após registrada (correções geram nova decisão vinculada).

### Reação (`Reaction`)
- **Substantivas** (uma por pessoa por item, alterável): apoio | boa_redacao | util | tenho_ressalvas | precisa_revisao | quero_discutir | discordo | concordo_justificativa.
- **Acompanhamento** (independentes): favoritar | seguir | receber_atualizacoes.
- **Invariantes:** sempre identificadas; visíveis para quem tem acesso; nunca disparam aprovação automática.

## 8. Vínculos e apoio

### Referência entre Documentos (`DocumentReference`)
Origem (bloco/documento) → destino (bloco/documento/versão). Quando um lado muda, o sistema sinaliza: manter referência histórica; atualizar; revisar manualmente.

### Anexo (`Attachment`)
Arquivo vinculado a documento ou projeto. **Herda as permissões do documento.**

### Notificação (`Notification`) e Assinatura (`Subscription`)
Assinatura = o que o usuário segue (projeto, documento, trecho, sugestão). Notificação = evento entregue, com agrupamento. Ver [notifications.md](notifications.md).

### Evento de Atividade (`ActivityEvent`)
Feed legível por projeto/documento (subconjunto exibível da auditoria).

### Registro de Auditoria (`AuditLog`)
Quem, o quê, onde, quando, versão anterior, versão posterior, motivo. Imutável, append-only. Ver [audit-and-security.md](audit-and-security.md).

### Exportação (`Export`)
Registro de quem exportou, qual documento, qual versão, formato (PDF | DOCX), quando.

## 9. Invariantes globais do domínio

1. Nenhuma entidade de conteúdo é destruída fisicamente no fluxo normal (soft delete + histórico).
2. Toda ação de escrita tem autor identificado e timestamp.
3. Sugestões nunca alteram o texto principal antes da integração.
4. Restauração cria nova revisão; nunca apaga revisões posteriores.
5. Versões publicadas são imutáveis e reconstruíveis.
6. Permissões são avaliadas no servidor, na ordem de precedência de [permissions.md](permissions.md).
7. Conteúdo privado é invisível (não apenas inacessível) para quem não tem acesso: busca, feed, notificações, previews e exportações respeitam isso.
8. Anexos herdam permissões do documento.
9. Id de bloco é permanente; toda âncora referencia ids, nunca posições.
10. Reações não produzem efeitos deliberativos.
