# Administração Geral e Moderação entre Usuários

> Implementado em 2026-07-12 (migrations 15 e 16). Fontes de verdade complementares:
> [permissions.md](permissions.md) e [data-model.md](data-model.md).

## 1. Administrador geral do sistema

- Definido por **e-mail** na configuração `system_settings.admin_emails`
  (array JSON; padrão: `["augusto.okada@mensa.org.br"]`).
- Toda decisão é do servidor: função `is_admin()` (`security definer`) compara o
  e-mail da sessão com a lista. O frontend consulta via RPC `am_i_admin()`.
- Quando logado, o admin vê na página **Meu perfil** o botão
  **"Ferramentas administrativas"**, que abre a rota `/admin` (`AdminPage.tsx`).
- O papel de admin geral é ortogonal aos papéis por projeto: não concede poderes
  extras dentro dos projetos (o RLS dos projetos não consulta `is_admin()`),
  exceto onde documentado (ver material apagado dos Anexos e restaurá-lo).

### Capacidades da página /admin

| Função | Mecanismo |
|---|---|
| Estatísticas do sistema | RPC `admin_stats()` |
| Listar todos os usuários (com e-mail, último acesso, volumes) | RPC `admin_list_users(p_query)` |
| Bloquear/desbloquear login de um usuário | RPC `admin_set_user_banned(p_user, p_banned, p_note)` |
| Ligar/desligar acesso das contas @gmail | RPC `admin_set_gmail_access(p_enabled)` |
| Permitir/impedir novos cadastros @gmail | RPC `admin_set_setting('gmail_signup_enabled', …)` |
| Ver atividades de um usuário (ou de todos) | RPC `admin_user_activity(p_user, p_limit)` |
| Exibir material apagado nos Anexos (com marca) e restaurar | preferência local (`localStorage`) + RLS que libera `deleted_at is not null` para `is_admin()` |

Todas as RPCs administrativas validam `is_admin()` na primeira linha e registram em
`audit_logs` (ações `admin_*`).

### Como funciona o bloqueio de login (ban)

- `admin_user_flags.banned` guarda a decisão individual do admin.
- O efeito real é aplicado em `auth.users.banned_until` (`infinity` ou `null`) pela
  função interna `admin_apply_ban(p_user)`. Com `banned_until` no futuro, o GoTrue
  recusa novos logins e a renovação do token. O frontend também consulta
  `am_i_access_blocked()` ao carregar/renovar a sessão e encerra imediatamente uma
  sessão que já estava aberta.
- **Nenhum dado da pessoa é alterado ou apagado**: projetos, comentários e sugestões
  continuam no lugar; a pessoa apenas não consegue mais entrar.
- Ban efetivo = flag individual **OU** (conta `@gmail.com` **E** acesso @gmail global
  desligado). Administradores não podem ser banidos.

## 2. Acesso temporário @gmail.com (REMOVER APÓS OS TESTES)

- O trigger `enforce_mensa_domain` (em `auth.users`) aceita `@gmail.com` além de
  `@mensa.org.br` **enquanto** `system_settings.gmail_signup_enabled = true`.
  O trecho está demarcado com `-- TEMPORÁRIO (gmail)` na migration 15.
- No cliente, `LoginPage.tsx` tem a constante `ALLOW_GMAIL_TEMP` (marcada
  `// TEMPORÁRIO (gmail)`); com gmail ativo, o botão Google não envia `hd=mensa.org.br`.
- Dois interruptores independentes na página /admin:
  - **Contas @gmail podem entrar** (`gmail_access_enabled`): desligar aplica ban a
    todas as contas @gmail (dados preservados); religar remove o ban de quem não
    tem bloqueio individual.
  - **Novos cadastros @gmail permitidos** (`gmail_signup_enabled`): fecha só a porta
    de entrada de contas novas.
### Como encerrar o acesso temporário Gmail

1. Na página `/admin`, desative novos cadastros e o acesso das contas Gmail. Isso
   impede login sem apagar conteúdo já criado.
2. Crie uma **nova migration** que remova o ramo Gmail de
   `enforce_mensa_domain()`. Nunca edite a migration 15 já aplicada.
3. Em `web/src/auth/LoginPage.tsx`, desative/remova somente os blocos marcados
   `TEMPORÁRIO (gmail)` e restaure o filtro de domínio do Google.
4. Valide cadastro Mensa, recusa de novo Gmail e bloqueio de login de Gmail antigo.

## 3. Bloqueio entre usuários (pessoa a pessoa)

Menu **"⋯"** ao lado do nome de uma pessoa (chat, participantes, sugestões, mensagens)
oferece **Mensagem privada** e **Bloquear usuário** (componente `UserActions.tsx`).
Cada pessoa gerencia seus bloqueios na caixa **"Pessoas bloqueadas"** do perfil.

### Semântica (tabela `user_blocks`, funções `blocked_between(a,b)` / `is_blocked_pair(other)`)

O bloqueio é **mútuo e silencioso** (quem foi bloqueado não é avisado e não vê quem o bloqueou):

| Recurso | Efeito entre o par bloqueado |
|---|---|
| Comentários e chat (`comments`, `comment_threads`) | invisíveis nos dois sentidos (RLS); conversas iniciadas pelo outro somem por inteiro |
| Sugestões (`change_sets` e derivados) | invisíveis nos dois sentidos (RLS) |
| Mensagens privadas (`direct_messages`) | histórico oculto, envio recusado pelo RLS, conversa some da lista (`dm_conversations`) |
| @menções e notificações | suprimidas (`notify_mentions`, `notify_user`, `notify_cs_author`) |
| **Projetos, documentos, participação** | **inalterados**: ambos continuam vendo projetos um do outro, sabendo quem é dono/colaborador e colaborando nos textos |

O conteúdo bloqueado **não é apagado**: terceiros continuam vendo tudo normalmente.
Desbloquear (perfil → Pessoas bloqueadas → Desbloquear) restaura a visibilidade
integral, inclusive do histórico de mensagens.

### Limitações conhecidas

- A ocultação vale para consultas novas; páginas já abertas são atualizadas no
  próximo carregamento (o app recarrega após bloquear/desbloquear).
- Contagens agregadas (nº de comentários no cartão do documento) podem divergir em
  ±1 para quem bloqueou, pois usam `count` sob o mesmo RLS — comportamento aceito.
