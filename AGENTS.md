# AGENTS.md instructions

## Supabase

Quando o trabalho envolver Supabase neste repositório, use exclusivamente o servidor MCP `supabase_colabmb`.
Antes de qualquer consulta remota, compare o `project_ref` da conexão com o `project_id` de `supabase/config.toml`.
Se os identificadores forem diferentes, interrompa e não consulte o banco.
Se forem iguais, faça apenas operações de leitura, sem SQL de escrita, migrations ou alterações externas.
