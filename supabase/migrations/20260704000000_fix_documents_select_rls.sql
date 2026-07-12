-- ColabMB — Migration 7: corrige RLS de SELECT em documents para INSERT..RETURNING
-- Causa: can_view_document(id) relê a tabela documents; como função STABLE, dentro do
-- mesmo comando de INSERT ela não enxerga a linha recém-criada (snapshot do início do
-- comando) → INSERT ... RETURNING falha com "violates row-level security policy".
-- Correção: a policy avalia as colunas da PRÓPRIA linha (project_id, rules), sem reler a tabela.
-- can_view_document(did) permanece para as demais tabelas (nodes, revisões etc.), onde a
-- linha de documents é pré-existente.

create or replace function public.doc_view_allowed(pid uuid, doc_rules jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r public.project_role; lvl text;
begin
  if not can_view_project(pid) then return false; end if;
  lvl := doc_rules->>'restrict_view_to';
  if lvl is null then return true; end if;
  r := user_role(pid);
  if r is null then return false; end if;
  return case lvl
    when 'all_participants' then true
    when 'collaborators' then r in ('owner','steward','editor','reviewer','collaborator')
    when 'reviewers' then r in ('owner','steward','reviewer')
    when 'editors' then r in ('owner','steward','editor')
    when 'stewards' then r in ('owner','steward')
    when 'owner' then r = 'owner'
    else true end;
end $$;

grant execute on function public.doc_view_allowed(uuid, jsonb) to authenticated;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated
  using (public.doc_view_allowed(project_id, rules));
