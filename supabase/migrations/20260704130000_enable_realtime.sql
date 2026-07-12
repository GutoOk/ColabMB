-- ColabMB — Migration 11: habilita Supabase Realtime no texto principal
-- Permite que o editor recarregue sozinho quando o conteúdo muda no servidor
-- (integração de sugestão, edição de outra pessoa). RLS continua valendo para a assinatura.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'document_nodes'
  ) then
    alter publication supabase_realtime add table public.document_nodes;
  end if;
end $$;
