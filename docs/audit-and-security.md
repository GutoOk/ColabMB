# Auditoria e Segurança — ColabMB

> **Tipo:** baseline normativa de segurança. Alguns controles são metas ainda não
> comprovadas; use migrations/advisors e [ai/PROJECT-STATE.md](ai/PROJECT-STATE.md)
> para avaliar a implementação real.

## 1. Regras técnicas obrigatórias (da especificação)

1. **Todas as permissões verificadas pelo servidor** — esconder botões na interface nunca é suficiente.
2. **Documentos privados não aparecem** em busca, preview, exportação ou notificações de pessoas sem acesso.
3. **Anexos herdam as permissões do documento.**
4. **Todas as mudanças relevantes entram em log.**
5. **Exportações registram quem exportou e qual versão.**
6. **Acesso removido bloqueia alterações futuras, mas não destrói o histórico anterior.**
7. **Toda transferência de propriedade fica registrada.**

## 2. Autenticação e identidade

- Login por Supabase Auth com domínio Mensa verificado no servidor; Gmail é exceção
  temporária de testes. OIDC institucional permanece evolução possível.
- Sessões: tokens de curta duração + refresh; revogação no logout e na suspensão da conta.
- Conta desligada/suspensa: sem login; histórico e autoria preservados.
- E-mail nunca exposto a outros usuários (perfil expõe nome, MB, foto opcional, vínculos).

## 3. Autorização

- Modelo e precedência em [permissions.md](permissions.md); decisão centralizada em funções únicas (API + funções SQL usadas pelas políticas RLS).
- **RLS ativa em toda tabela de conteúdo** — o banco é a última linha de defesa; a API nunca usa conexão que bypasse RLS para operações em nome do usuário.
- Recursos privados respondem **404** (não 403) para quem não tem acesso — não confirmar existência.
- IDs são UUIDs não sequenciais; nenhuma autorização baseada em obscuridade de URL.
- Anexos servidos por URL assinada de curta duração emitida após checagem de acesso.

## 4. Registro de auditoria (`audit_logs`)

Append-only, imutável (sem UPDATE/DELETE; partições por período). Cada evento registra:

| Campo | Conteúdo |
|---|---|
| Quem fez | usuário (e papel no momento) |
| O que fez | ação tipada |
| Onde | projeto/documento/entidade-alvo |
| Quando | timestamp |
| Versão anterior | estado/valor prévio (quando aplicável) |
| Versão posterior | estado/valor novo |
| Motivo | quando informado |

Exemplos canônicos: *Ana integrou a Sugestão #42* · *João mudou a visibilidade do projeto de compartilhado para público interno* · *Maria removeu a proteção do Art. 12* · *Áttila publicou a versão 1.3*.

### Eventos auditáveis (mínimo)

- criação/alteração/arquivamento de projeto e documento;
- mudança de visibilidade, contrato, regras de documento, proteção de bloco;
- concessão/alteração/remoção de papel e participante; convites;
- criação/atualização/mudança de status/integração/recusa de sugestão;
- resolução de conflito (com textos);
- publicação (interna e externa); criação de marco; restauração; desfazer integração;
- decisão registrada; tarefa criada/concluída; encerramento de comentários;
- exportação; transferência de propriedade; assunção por substituto;
- login/logout e falhas de autenticação (trilha de acesso).

### Acesso à auditoria

- Feed de atividade (subconjunto legível) visível conforme permissões do contexto.
- Trilha completa: dono/responsável do projeto (escopo do projeto) e administradores da plataforma (global). Pendência de política em [decisions.md](decisions.md).

## 5. Privacidade transversal

Superfícies que **todas** obedecem à mesma função de autorização:

busca e autocomplete · feed de atividade · notificações (criação e conteúdo) · previews e snippets · contadores/badges · exportações · referências e backlinks · URLs diretas e deep links · APIs de listagem.

Menções não concedem acesso; e-mails sobre conteúdo privado minimizam conteúdo ([notifications.md](notifications.md) §5).

## 6. Integridade do histórico

- Soft delete em todo o fluxo normal; nada de destruição física de conteúdo.
- Snapshots e versões publicadas imutáveis (aplicação + trigger de proteção no banco).
- Log de operações append-only; restauração/desfazer sempre criam novas revisões.
- Backups: PITR (point-in-time recovery) + backups diários; teste de restauração periódico.

## 7. Continuidade do projeto

- Responsável substituto definível em todo projeto.
- Dono saiu/perdeu acesso → substituto assume por processo formal auditado; sem substituto → administradores designam, com registro.
- Transferência de propriedade: formal, registrada e reversível apenas por regras administrativas claras.

## 8. Proteções de aplicação

- Validação e sanitização de entrada no servidor (conteúdo ProseMirror validado contra schema; nada de HTML arbitrário → sem XSS armazenado).
- CSRF protegido (tokens/same-site); CSP restritiva; rate limiting em autenticação, busca e criação de conteúdo.
- Uploads: verificação de tipo/tamanho, armazenamento fora do domínio da aplicação, sem execução.
- Segredos fora do código; princípio do menor privilégio em serviços e banco.
- Logs técnicos sem dados sensíveis (e-mails, tokens).

## 9. Testes de segurança obrigatórios (gate de cada módulo)

1. Usuário sem acesso não vê projeto privado (busca, URL, notificação, preview, exportação, contadores, backlinks).
2. Colaborador comenta mas não edita.
3. Sugestão não modifica documento principal antes da integração.
4. Integração parcial preserva a parte recusada no histórico.
5. Restauração cria nova revisão e não apaga versões posteriores.
6. Comentário continua vinculado após alteração pequena no trecho.
7. Projeto público interno invisível fora da autenticação "@mensa".
8. Bloco protegido só alterado por quem possui permissão adequada.
9. Anexo herda permissões (URL direta não vaza).
10. RLS impede acesso mesmo com chamadas diretas ao banco/API fora da UI.
