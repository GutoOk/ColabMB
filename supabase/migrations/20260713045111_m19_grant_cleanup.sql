revoke all on function public.save_document(uuid, jsonb, integer)
  from public, anon, authenticated;

drop function public.save_document(uuid, jsonb, integer);

revoke all on function public.save_document(uuid, jsonb) from public, anon;
grant execute on function public.save_document(uuid, jsonb) to authenticated;
