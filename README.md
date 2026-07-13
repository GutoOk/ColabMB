# ColabMB

Plataforma da Mensa Brasil para criar, revisar, discutir, versionar e publicar
documentos coletivamente. O frontend é React/Vite/Tiptap; dados, Auth, RLS, RPCs,
Realtime e Storage usam Supabase.

## Estado rápido

O sistema já possui projetos, editor por blocos, comentários, sugestões/conflitos,
versões, busca, notificações no app, calendário, mensagens, administração, bloqueio
entre usuários e anexos por links. Há recursos parciais e planejados; não presuma
conclusão pela especificação.

- Estado verificável: [docs/ai/PROJECT-STATE.md](docs/ai/PROJECT-STATE.md)
- Mapa do código: [docs/ai/SYSTEM-MAP.md](docs/ai/SYSTEM-MAP.md)
- Catálogo documental: [docs/README.md](docs/README.md)
- Histórico de entregas: [docs/archive/release-history.md](docs/archive/release-history.md)

## Estrutura

```text
web/                 SPA React/Vite/TypeScript/Tiptap
supabase/migrations/ schema, RLS, triggers e RPCs versionados
supabase/functions/  Edge Functions pontuais
docs/                requisitos, técnica, decisões e histórico
docs/ai/             continuidade entre agentes e mapas compactos
```

## Rodar localmente

Requisitos: Node.js e um `web/.env` criado a partir de `web/.env.example`.

```powershell
cd C:\APPs\ColabMB\web
npm install
npm run dev
```

Aplicação local: `http://localhost:5173`.

Variáveis públicas do frontend:

```env
VITE_SUPABASE_URL=https://cyemkwhlcnrewxebxxus.supabase.co
VITE_SUPABASE_ANON_KEY=chave_publicavel_do_projeto
```

Nunca use `service_role` ou chave secreta no frontend.

## Validar

```powershell
cd C:\APPs\ColabMB\web
npm run build
```

Não há suíte automatizada consolidada; fluxos alterados de UI/auth/RPC exigem teste
manual focal além do build.

## Supabase e migrations

Projeto esperado: `cyemkwhlcnrewxebxxus`. Antes de qualquer operação remota, compare
com `supabase/config.toml`. Migrations aplicadas não são editadas; evolução usa novo
arquivo timestampado.

```powershell
npx supabase login
npx supabase link --project-ref cyemkwhlcnrewxebxxus
npx supabase migration list
npx supabase db push
```

Não execute `db push` sem revisar pendências e confirmar o projeto. Estado remoto
conhecido fica em [docs/ai/PROJECT-STATE.md](docs/ai/PROJECT-STATE.md).

## Publicar frontend

`npm run build` gera `web/dist/`, hospedável em CDN. Configure as mesmas variáveis
`VITE_*` e inclua a URL pública nas Redirect URLs do Supabase Auth.

## Limitações relevantes

- colaboração simultânea CRDT/Yjs ainda não existe;
- DOCX nativo, e-mail/digest e jobs gerais permanecem planejados;
- Termos de Uso/M18 estão aplicados; mudança de versão força novo aceite;
- acesso `@gmail.com` é temporário e controlado pelo administrador.

## Trabalho por agentes de IA

Leia [AGENTS.md](AGENTS.md), depois [docs/ai/CURRENT.md](docs/ai/CURRENT.md). Não
releia toda a documentação nem reimplemente tarefa já marcada como concluída.
