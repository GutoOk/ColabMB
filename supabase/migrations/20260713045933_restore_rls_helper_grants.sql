-- Helpers chamados por policies RLS precisam de EXECUTE pelo papel ao qual a
-- policy se aplica. M19 revogou o grant implícito de PUBLIC corretamente, mas
-- deve devolver apenas estas assinaturas ao papel authenticated.
revoke execute on function
  public.can_manage_links(uuid),
  public.can_view_document(uuid),
  public.can_view_project(uuid),
  public.comments_open(uuid),
  public.doc_cap_ok(uuid, text),
  public.doc_project(uuid),
  public.doc_view_allowed(uuid, jsonb),
  public.has_capability(uuid, text),
  public.is_admin(),
  public.is_blocked_pair(uuid),
  public.suggestions_open(uuid),
  public.user_role(uuid)
from public, anon;

grant execute on function
  public.can_manage_links(uuid),
  public.can_view_document(uuid),
  public.can_view_project(uuid),
  public.comments_open(uuid),
  public.doc_cap_ok(uuid, text),
  public.doc_project(uuid),
  public.doc_view_allowed(uuid, jsonb),
  public.has_capability(uuid, text),
  public.is_admin(),
  public.is_blocked_pair(uuid),
  public.suggestions_open(uuid),
  public.user_role(uuid)
to authenticated;
