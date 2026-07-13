# Estado implementado do ColabMB

Verificado em 2026-07-13 contra código, histórico e schema remoto. Este arquivo descreve
realidade, não requisitos. Atualize quando uma funcionalidade mudar materialmente.
Estado remoto deve ser confirmado quando a tarefa depender dele.

| Área | Estado | Evidência/limite principal |
|---|---|---|
| Auth e perfis | implementado | Supabase Auth, perfil, senha/Google; Gmail temporário controlado por M15 |
| Projetos e participantes | implementado | criação, visibilidade, papéis, membros, guia e regras básicas |
| Aprovações avançadas por etapas | parcial | schema prevê mais do que a UI/fluxo atual comprova |
| Editor rico por blocos | implementado | Tiptap, IDs de bloco, formatação, importação e autosave |
| Concorrência de salvamento | implementado | `p_base_seq` evita sobrescrita silenciosa |
| Colaboração simultânea CRDT/Yjs | adiado por decisão | exigiria outra fonte de verdade e reconciliação com revisões/auditoria; Realtime atual permanece |
| Revisões, snapshots e publicação | implementado | histórico, comparação, marcos, restauração e versão publicada |
| Exportação | parcial | impressão/PDF do navegador e registro; DOCX nativo ausente |
| Sugestões e conflitos | implementado/limitado | fluxo principal, integração e resolução; tipos estruturais avançados não têm UI completa comprovada |
| Comentários e tarefas | implementado | threads, âncoras por revisão, respostas, tarefas e moderação |
| Anotações/destaques avançados | parcial | tabelas existem; experiência completa da especificação não está comprovada |
| Reações | implementado/limitado | UI usa conjunto reduzido; enum mantém tipos históricos |
| Versões de trabalho | implementado básico | criar, editar, comparar e solicitar integração |
| Busca | implementado/ampliado | FTS ranqueado, anexos, tipo, projeto, período e ordenação; M19 aplicada |
| Notificações | parcial | central e Realtime no app; e-mail/digest não implementados |
| Calendário | implementado | mês/semana e tarefas/prazos |
| Mensagens privadas | implementado | conversas, leitura, Realtime e bloqueio bilateral |
| Admin global | implementado/ampliado | usuários, ban, Gmail, atividade, estatísticas e consulta privada auditada |
| Bloqueio entre pessoas | implementado | conteúdo social/DMs ocultos; projetos continuam visíveis |
| Anexos por links | implementado | pastas, drag/drop, preview, soft delete e restauração admin |
| Upload de anexos documentais | parcial/planejado | modelo antigo existe; fluxo atual destacado é por links |
| Termos e aceite | implementado | M18 aplicada, versão `2026-07-13`; primeiro aceite, versão antiga e reaceite testados no remoto |
| Testes automatizados/CI | parcial | SQL focal de Termos, RLS e admin passa no remoto; Docker local indisponível e sem CI |
| E-mail, jobs e filas gerais | planejado | não há infraestrutura geral implantada |

## Estado remoto conhecido

- Repositório Git principal: `https://github.com/GutoOk/ColabMB`, branch `main`.
- Projeto esperado: `cyemkwhlcnrewxebxxus`.
- Histórico M1–M17 reconciliado e M18/M19 + correções aplicadas em 2026-07-13.
- Edge Function `link-preview` ativa na versão 2, com JWT e usuário autenticado.
- Advisors: zero avisos de performance; grants privilegiados auditados. Proteção
  contra senhas vazadas segue desativada e depende de plano Pro ou superior.
- Não inferir mudanças posteriores; consulte somente se necessário e permitido.

## Como manter

- Mudança funcional concluída: altere apenas a linha afetada e a data de verificação.
- Mudança de schema: atualize também `DATABASE-MAP.md`.
- Funcionalidade planejada não vira “implementada” por existir em especificação ou
  tabela; exige caminho executável e validação proporcional.
