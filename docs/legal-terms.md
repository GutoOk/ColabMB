# Termos de Uso, Privacidade e Registro de Aceite

> Implementação local revisada em 2026-07-13 (migration 18 ainda pendente no banco
> remoto na última verificação). O texto jurídico em si vive no código:
> `web/src/content/TermsContent.tsx` (Termos de Uso + Política de Privacidade,
> LGPD Lei 13.709/2018 + Marco Civil Lei 12.965/2014). **Não é aconselhamento
> jurídico** — recomenda-se revisão por advogado antes de uso em produção ampla.

## Onde o usuário encontra

- **`/termos`** — página pública (acessível sem login, como `/publicado/*`),
  renderiza o texto completo (`TermsPage.tsx`).
- **Cadastro** (`LoginPage.tsx`): checkbox obrigatório "Li e concordo…" com link;
  o botão só cria a conta com o checkbox marcado. Rodapé da tela de login também
  avisa que entrar implica concordância.
- **Primeiro login / nova versão** (`components/TermsGate.tsx`): trava de tela
  cheia que exibe resumo + texto completo e exige aceite explícito antes de liberar
  o app. Cobre login via Google, contas antigas e re-aceite quando os termos mudam.
  "Não aceito" encerra a sessão.
- **Perfil**: link permanente para `/termos`.

## Prova de ciência e aceite contratual

- Tabela `terms_acceptances (user_id, version, accepted_at, user_agent)` —
  **imutável** (trigger `forbid_mutation`), única por usuário+versão.
- Gravação apenas pela RPC `accept_terms(p_version, p_user_agent)` (`security
  definer`): valida a versão vigente, usa data/hora do servidor e registra em
  `audit_logs` (`terms_accepted`).
- Consulta: RPC `has_accepted_terms()`; admin pode ver todos os aceites
  (policy `ta_select`).

## Versionamento dos termos

- Versão vigente em `system_settings.terms_version` (lida por
  `current_terms_version()`, acessível até sem sessão) e espelhada na constante
  `TERMS_VERSION` de `TermsContent.tsx`.
- **Para publicar novos termos**: editar o texto em `TermsContent.tsx`, atualizar
  `TERMS_VERSION`, e atualizar o banco
  (`select admin_set_setting('terms_version', '"AAAA-MM-DD"');` como admin).
  Todos os usuários verão a trava de re-aceite no próximo acesso.
- Comportamento *fail-closed*: falha ao consultar o aceite mostra erro, permite
  tentar novamente ou sair e não libera o restante do app sem confirmação.

## Conteúdo coberto pelo texto

Termos: aceitação registrada; serviço experimental sem garantia; conta pessoal e
capacidade civil; responsabilidade do usuário pelo conteúdo (Marco Civil art. 19);
licença operacional/colaborativa (essência da plataforma); condutas vedadas; moderação e
sanções; limitação de responsabilidade; indenização; alterações; encerramento;
lei brasileira e foro. Privacidade: controlador/encarregado (contato em
`TERMS_CONTACT`), dados e finalidades, bases legais, compartilhamento restrito e
transferência internacional (Supabase), retenção (logs 6 meses — Marco Civil
art. 15; soft delete), direitos do titular (art. 18) e canal, segurança, cookies
essenciais. A política informa expressamente que o administrador geral pode consultar
dados privados (inclusive DMs) para finalidades administrativas legítimas e que a
consulta sensível é registrada em auditoria.

## Limite jurídico

Cláusulas foram redigidas para proteger a Administração sem tentar afastar direitos
indisponíveis ou impor vantagem exagerada, que poderia ser anulada. Antes de abertura
ampla ao público, recomenda-se revisão profissional com definição formal do controlador,
canal de privacidade e relação institucional (ou ausência dela) com a Mensa Brasil.
