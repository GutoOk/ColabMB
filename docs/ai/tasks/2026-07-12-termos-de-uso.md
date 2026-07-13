# Tarefa 2026-07-12-termos-de-uso

- **Status:** superseded
- **Atualizada em:** 2026-07-12
- **Sessão atual:** nenhuma
- **Pedido:** termos públicos e aceite obrigatório/versionado.
- **Critério de conclusão:** implementação validada; M18 aplicada ou entregue
  explicitamente ao operador; estado e pendências registrados.

## Escopo

- Migration M18, conteúdo jurídico, rota, gate, cadastro e documentação relacionada.
- **Arquivos em edição:** `web/src/content/`, `TermsGate.tsx`, `TermsPage.tsx`,
  `LoginPage.tsx`, `ProfilePage.tsx`, `App.tsx`, `styles.css`, migration M18 e docs.
- **Documento:** [legal-terms.md](../../legal-terms.md).

## Estado verificado

- Implementação e `20260712110000_terms_acceptance.sql` existem no workspace sem commit.
- Último histórico remoto verificado continha M15–M17, não M18.
- O registro anterior informa build e teste de `/termos`; repetir após mudanças novas.

## Plano

- [x] Conteúdo, rota pública, checkbox e gate implementados localmente
- [x] Migration M18 criada
- [x] Documentação funcional criada
- [ ] Revisar o diff local e executar `cd web && npm run build`
- [ ] Aplicar M18 no projeto correto quando explicitamente autorizado
- [ ] Validar primeiro aceite e reaceite por nova versão
- [ ] Obter revisão jurídica antes de uso amplo

## Efeitos externos

- Nenhuma aplicação remota de M18 registrada até a última verificação.

## Checkpoint

- **Último resultado:** arquivos locais presentes; pacote não encerrado.
- **Próxima ação exata:** revisar o diff funcional e rodar o build.
- **Bloqueio:** aplicação remota exige autorização explícita e conferência do projeto.

Esta tarefa foi incorporada em
[2026-07-13-seguranca-termos-busca.md](2026-07-13-seguranca-termos-busca.md).
