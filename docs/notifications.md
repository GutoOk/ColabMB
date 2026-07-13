# Notificações — ColabMB

> **Tipo:** alvo normativo. A central no app existe; e-mail, digest e fan-out geral
> permanecem parciais/planejados. Estado: [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md).

## 1. Assinaturas (o que gera notificação para quem)

Origem das assinaturas (`subscriptions`):

- **Automáticas:** autor segue sua própria sugestão/thread; participantes seguem eventos estruturais do projeto (mudança de regras, publicações); designado segue sua tarefa; revisor segue sugestão que lhe foi atribuída.
- **Explícitas:** Seguir / Favoritar / Receber atualizações sobre projeto, documento, trecho (bloco) ou sugestão.
- **Pontuais:** menção `@`; solicitação de revisão; atribuição de tarefa; concessão/remoção de acesso.

O usuário pode silenciar qualquer assinatura individualmente (unfollow) sem perder o acesso.

## 2. Eventos notificáveis

| Evento | Destinatários |
|---|---|
| Nova sugestão em documento acompanhado | seguidores do documento/projeto |
| Comentário em trecho seguido | seguidores do trecho |
| Resposta a comentário | participantes da thread |
| Menção | mencionado (se tiver acesso) |
| Solicitação de revisão | revisor designado |
| Mudança de status (sugestão/documento/projeto) | autor + seguidores |
| Decisão tomada | seguidores do contexto |
| Tarefa atribuída | designado |
| Prazo próximo (projeto, sugestões, comentários, tarefa) | responsáveis e designados |
| Versão publicada | seguidores do documento/projeto |
| Acesso concedido ou removido | a própria pessoa |
| Conflito detectado em sugestão | autor da sugestão + responsável |
| Ajustes solicitados / aprovação dada | autor da sugestão |

## 3. Modos de entrega

Escolha do usuário, global e por projeto:

- **Imediata** — cada evento relevante, na hora.
- **Resumo diário** — digest agregado por projeto.

Canais: central de notificações no app (sempre) + e-mail (conforme preferência). Preferências finas: por tipo de evento e por projeto ("silenciar este projeto", "só menções e tarefas").

## 4. Agrupamento

Obrigatório para evitar excesso. Regras:

- Janela de agregação por contexto: eventos do mesmo tipo no mesmo documento/sugestão colapsam ("3 novas sugestões no projeto 'Reforma do Regimento'").
- Digest diário agrupa por projeto → documento → tipo.
- Exemplo canônico:

```
3 novas sugestões no projeto “Reforma do Regimento”.
2 comentários mencionam você.
1 prazo termina amanhã.
```

- Notificações pontuais críticas (menção, solicitação de revisão, tarefa, acesso) não são retidas pela janela de agregação no modo imediato.

## 5. Privacidade (regras invioláveis)

1. Notificação **só é criada** se o destinatário tem acesso ao contexto no momento do evento (verificação servidor, mesma função de autorização de [permissions.md](permissions.md)).
2. Perda de acesso: notificações futuras cessam; pendentes sobre conteúdo restrito são suprimidas.
3. E-mails de notificação sobre conteúdo restrito trazem o mínimo necessário (título genérico + link autenticado) quando o projeto for privado — nunca trecho do conteúdo (parâmetro por sensibilidade; pendência em [decisions.md](decisions.md)).
4. Menção a quem não tem acesso: nenhuma notificação; autor avisado.
5. Contadores/badges também respeitam permissões (não inferir existência de atividade privada).

## 6. Ciclo de vida

- Estados: `nao_lida → lida`; ação em massa "marcar tudo como lido"; retenção configurável (padrão: 90 dias para lidas, indefinido para não lidas — parâmetro técnico).
- Clique leva ao contexto exato (deep link: documento + bloco + thread/sugestão).
- Notificação sobre item removido/obsoleto degrada graciosamente (mensagem "este item não está mais disponível").

## 7. Implementação alvo (resumo)

- Eventos de domínio publicados pela API → fila de fan-out → resolução de destinatários (assinaturas × permissões) → gravação em `notifications` → entrega (realtime no app; e-mail imediato ou digest agendado).
- Idempotência por `(evento, destinatário)`; digest gerado por job diário por fuso do usuário (padrão America/Sao_Paulo).
