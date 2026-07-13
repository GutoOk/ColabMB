# Tarefa 2026-07-13-seguranca-termos-busca

- **Status:** completed
- **Atualizada em:** 2026-07-13 America/Sao_Paulo
- **Sessão final:** Codex
- **Pedido:** concluir Termos/M18, reparar histórico de migrations, endurecer Supabase,
  publicar `link-preview`, testar RLS/Termos, melhorar busca e avaliar Yjs/CRDT.
- **Resultado:** implementação local e remota concluída e validada no projeto
  `cyemkwhlcnrewxebxxus`.

## Entregue

- [x] Histórico remoto M1–M17 reconciliado; aliases antigos de M15–M17 removidos
- [x] M18 de Termos aplicada com versão `2026-07-13`
- [x] M19 e correções de grants aplicadas, sem editar migration já versionada
- [x] `search_path`, extensões, RLS, órfãos, admin privado e busca v2 validados
- [x] Testes focais remotos de Termos, isolamento RLS e privacidade administrativa
- [x] Edge Function `link-preview` v2 publicada com JWT e usuário real obrigatórios
- [x] Busca ampliada; Yjs/CRDT adiado por complexidade desproporcional
- [x] Build, parser SQL, advisors e documentação validados

## Efeitos remotos

- Histórico canônico contém M1–M18 e:
  `20260713042226`, `20260713042227`, `20260713045111`, `20260713045933`.
- `pg_trgm` e `unaccent` estão no schema `extensions`.
- Todas as funções `SECURITY DEFINER` têm `search_path` fixo. Nenhuma função
  privilegiada fora da lista deliberada possui `EXECUTE` para `authenticated`.
- Dois RPCs privilegiados permanecem anônimos intencionalmente:
  `current_terms_version()` e `get_public_version(text)`; ambos expõem somente
  informação pública delimitada. Helpers RLS têm grant apenas para `authenticated`.
- `link-preview` está `ACTIVE`, versão 2, `verify_jwt=true`; sem header e com chave
  pública `anon` retorna 401.

## Validações

- `npm run build`: passou.
- Parser PostgreSQL (`pglast`): todas as migrations e testes passam.
- SQL remoto transacional: `terms_acceptance_test`, `rls_isolation_test` e
  `admin_privacy_test` passam e executam `ROLLBACK`.
- Advisor de performance: zero avisos.
- Advisor de segurança: somente funções privilegiadas deliberadas e proteção de
  senhas vazadas desativada; grants foram comparados com allowlist e não há extras.
- Edge Function: bundle/deploy servidor passou; chamadas não autenticadas recusadas.
- `scripts/validate-ai-docs.ps1` e `git diff --check`: passam no fechamento.

## Decisões e limites

- M19 já estava versionada com uma assinatura antiga de `save_document`. Para não
  reescrevê-la, uma migration anterior cria assinatura inerte/inacessível e a
  migration posterior a remove e restaura o grant da assinatura real.
- O executor `supabase test db --linked` ainda exige Docker nesta máquina. Os mesmos
  testes foram convertidos para SQL puro e executados no banco remoto sem persistir dados.
- Yjs/CRDT não foi implantado: criaria fonte de verdade concorrente com RPCs,
  revisões e auditoria antes de existir desenho de persistência/reconciliação.

## Pendências residuais reais

- A proteção contra senhas vazadas continua desativada; o Supabase a oferece apenas
  no plano Pro ou superior. Habilitar no painel se o plano permitir.
- Os Termos foram fortalecidos tecnicamente, mas revisão jurídica profissional
  continua recomendada; nenhuma redação elimina direitos obrigatórios da LGPD/CDC.
- Teste visual autenticado da Edge/UI não foi automatizado por falta de sessão de
  teste descartável; banco real, build e controles de autenticação foram validados.

## Encerramento

- **Próxima ação:** nenhuma para esta tarefa; não reimplementar. Consulte o Git e o
  estado remoto apenas se houver mudança posterior.
- **Commit/deploy:** Edge v2 publicada; fechamento será incluído no commit/push final
  desta sessão.
