-- Compatibilidade de ordenação: M19 foi versionada com uma assinatura antiga.
-- Esta função nunca executa lógica e é removida pela migration de cleanup.
create function public.save_document(
  p_document_id uuid,
  p_blocks jsonb,
  p_expected_revision integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'Assinatura temporária de migration; use save_document(uuid, jsonb).'
    using errcode = '0A000';
end;
$$;

revoke all on function public.save_document(uuid, jsonb, integer)
  from public, anon, authenticated;
