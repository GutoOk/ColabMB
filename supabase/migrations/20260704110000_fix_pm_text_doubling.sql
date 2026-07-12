-- ColabMB — Migration 9: corrige pm_text que duplicava o texto
-- Causa: jsonb_path_query(node, '$.**.text') em modo lax emite o mesmo nó de texto
-- mais de uma vez (unwrapping recursivo), dobrando o conteúdo. Volta à extração
-- recursiva correta e recalcula text_plain de todos os blocos.

create or replace function public.pm_text(node jsonb)
returns text language sql immutable as $$
  select coalesce(
    case
      when jsonb_typeof(node) = 'object' and node ? 'text' then node->>'text'
      when jsonb_typeof(node) = 'object' and node ? 'content' then
        (select string_agg(public.pm_text(c), '') from jsonb_array_elements(node->'content') c)
      when jsonb_typeof(node) = 'array' then
        (select string_agg(public.pm_text(c), '') from jsonb_array_elements(node) c)
      else ''
    end, '');
$$;

-- Recalcula text_plain para todo o conteúdo já salvo
update public.document_nodes
set text_plain = public.pm_text(content)
where text_plain is distinct from public.pm_text(content);
