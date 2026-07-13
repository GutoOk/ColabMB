# Anexos do Projeto (links em pastas)

> Implementado em 2026-07-12 (migration 17). Aba **"Anexos"** na página do projeto,
> logo após "Sugestões". UI em `web/src/components/AttachmentsTab.tsx`;
> heurísticas de link em `web/src/lib/links.ts`; Edge Function opcional
> `supabase/functions/link-preview/`.

## Conceito

Repositório de **links de referência** do projeto: Google Drive/Docs/Planilhas,
YouTube, imagens, vídeos, PDFs, documentos e sites. Não há upload de arquivos —
apenas links (os arquivos ficam na origem). Não confundir com `document_attachments`
(anexos de um documento específico, schema legado da migration 2).

## Quem pode o quê

| Ação | Quem |
|---|---|
| Ver anexos e pastas | qualquer pessoa que vê o projeto (`can_view_project`) |
| Cadastrar link, editar título/descrição, mover entre pastas (drag & drop) | dono e responsáveis (`can_manage_links` = `user_role in ('owner','steward')`) |
| Criar/renomear/apagar pastas e subpastas | dono e responsáveis |
| Ver itens apagados (marcados) e restaurar | somente o administrador geral (`is_admin()`), com o interruptor "Exibir material apagado" da página /admin |

## Regras de funcionamento

- **Identificação automática**: ao colar um link, `detectLink()` classifica o tipo
  (`youtube`, `drive`, `gdoc`, `gsheet`, `gslides`, `gform`, `image`, `video`,
  `audio`, `pdf`, `document`, `spreadsheet`, `presentation`, `website`) e resolve a
  miniatura possível sem servidor (thumbnail do YouTube/Drive, a própria imagem,
  favicon do site). Se a Edge Function `link-preview` estiver publicada, o sistema
  também busca `og:title` / `og:description` / `og:image` da fonte (campo `preview`).
- **Descrição manual**: quem cadastra preenche uma descrição própria, exibida junto
  do resumo da fonte.
- **Pastas em árvore** (`link_folders.parent_id`): barra lateral esquerda,
  **recolhível/expansível** pelo usuário; links são arrastáveis para as pastas e
  para a raiz.
- **Apagar pasta** (`delete_link_folder`): os links da pasta **voltam para a raiz**
  (nunca somem); subpastas sobem um nível; a pasta em si é soft-deleted.
- **Apagar link** (`delete_project_link`): **soft delete** (`deleted_at`/`deleted_by`) —
  só oculta. Não existe policy de DELETE nas tabelas: nada é removido fisicamente.
  Restauração: `restore_project_link` (admin) ou UPDATE direto (dono/responsável e
  admin têm policy de UPDATE).
- Apagamentos e restaurações são registrados em `audit_logs`
  (`link_folder_deleted`, `project_link_deleted`, `project_link_restored`).

## Tabelas (ver [data-model.md](data-model.md))

- `link_folders (id, project_id, parent_id, name, position, created_by, created_at, deleted_at, deleted_by)`
- `project_links (id, project_id, folder_id, url, kind, title, description, preview jsonb, thumbnail_url, position, created_by, created_at, updated_at, deleted_at, deleted_by)`

## Edge Function `link-preview`

- Código em `supabase/functions/link-preview/index.ts`. Recebe `{ url }`, devolve
  `{ title, description, image }` (Open Graph), com timeout de 6 s e bloqueio de
  hosts privados (anti-SSRF). Erros retornam `{ error }` com status 200 e o cliente
  cai no fallback local — ou seja, **o sistema funciona sem ela**, só com miniaturas
  mais simples.
- Estado remoto verificado em 2026-07-13: versão 2 ativa, `verify_jwt=true` e validação
  adicional de usuário real; chave pública `anon` sozinha recebe 401.
- Republicar: `npx supabase functions deploy link-preview --project-ref cyemkwhlcnrewxebxxus --use-api`.
