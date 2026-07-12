-- ColabMB — Migration 17: Anexos do projeto (links organizados em pastas)
-- Idempotente: pode ser colada no SQL Editor ou aplicada via CLI.
--
-- Aba "Anexos" da página do projeto: dono e responsáveis cadastram links
-- (Drive, YouTube, imagens, documentos, sites…) com miniatura/resumo e descrição,
-- organizados em pastas (árvore). Apagar é sempre SOFT DELETE: o item some da
-- interface, mas o administrador geral pode exibi-lo (marcado) e restaurar.

-- ===== 1. Pastas (árvore via parent_id) =====
create table if not exists public.link_folders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.link_folders(id) on delete set null,
  name text not null,
  position int not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id)
);
create index if not exists link_folders_project on public.link_folders (project_id);

-- ===== 2. Links =====
create table if not exists public.project_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  folder_id uuid references public.link_folders(id) on delete set null,
  url text not null,
  kind text not null default 'website',        -- youtube|drive|image|video|pdf|document|website…
  title text not null default '',
  description text not null default '',        -- preenchida por quem cadastrou
  preview jsonb not null default '{}',         -- {title, description, image} vindos da fonte
  thumbnail_url text,
  position int not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id)
);
create index if not exists project_links_project on public.project_links (project_id, folder_id);

-- Evita árvores corrompidas por chamadas diretas à API: pasta-pai e pasta do link
-- precisam pertencer ao mesmo projeto, e uma pasta não pode ser filha dela própria.
create or replace function public.validate_link_folder_scope()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'link_folders' and new.parent_id is not null then
    if new.parent_id = new.id or not exists (
      select 1 from link_folders f where f.id = new.parent_id and f.project_id = new.project_id
    ) then raise exception 'Pasta-pai inválida para este projeto'; end if;
  elsif tg_table_name = 'project_links' and new.folder_id is not null then
    if not exists (
      select 1 from link_folders f where f.id = new.folder_id
        and f.project_id = new.project_id and f.deleted_at is null
    ) then raise exception 'Pasta inválida para este projeto'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.validate_link_folder_scope() from public, anon, authenticated;
drop trigger if exists validate_link_folder_scope on public.link_folders;
create trigger validate_link_folder_scope before insert or update of project_id, parent_id
  on public.link_folders for each row execute function public.validate_link_folder_scope();
drop trigger if exists validate_project_link_scope on public.project_links;
create trigger validate_project_link_scope before insert or update of project_id, folder_id
  on public.project_links for each row execute function public.validate_link_folder_scope();

-- ===== 3. Autorização =====
-- gerenciam anexos: dono e responsáveis (stewards) do projeto
create or replace function public.can_manage_links(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.user_role(pid) in ('owner','steward');
$$;
grant execute on function public.can_manage_links(uuid) to authenticated;

alter table public.link_folders enable row level security;
alter table public.project_links enable row level security;

-- ver: quem vê o projeto; itens apagados só o administrador geral (marcados na UI)
drop policy if exists lf_select on public.link_folders;
create policy lf_select on public.link_folders for select to authenticated
  using (public.can_view_project(project_id) and (deleted_at is null or public.is_admin()));
drop policy if exists lf_insert on public.link_folders;
create policy lf_insert on public.link_folders for insert to authenticated
  with check (public.can_manage_links(project_id) and created_by = auth.uid());
drop policy if exists lf_update on public.link_folders;
create policy lf_update on public.link_folders for update to authenticated
  using (public.can_manage_links(project_id) or public.is_admin());

drop policy if exists pl_select on public.project_links;
create policy pl_select on public.project_links for select to authenticated
  using (public.can_view_project(project_id) and (deleted_at is null or public.is_admin()));
drop policy if exists pl_insert on public.project_links;
create policy pl_insert on public.project_links for insert to authenticated
  with check (public.can_manage_links(project_id) and created_by = auth.uid());
drop policy if exists pl_update on public.project_links;
create policy pl_update on public.project_links for update to authenticated
  using (public.can_manage_links(project_id) or public.is_admin());
-- sem policy de DELETE: nada é apagado fisicamente

-- ===== 4. Apagar pasta: links voltam para a raiz; subpastas sobem um nível =====
create or replace function public.delete_link_folder(p_folder uuid)
returns void language plpgsql security definer set search_path = public as $$
declare f record;
begin
  select * into f from link_folders where id = p_folder and deleted_at is null;
  if f.id is null then raise exception 'Pasta não encontrada'; end if;
  if not can_manage_links(f.project_id) then
    raise exception 'Apenas dono e responsáveis gerenciam anexos';
  end if;
  update project_links set folder_id = null, updated_at = now()
    where folder_id = p_folder;
  update link_folders set parent_id = f.parent_id
    where parent_id = p_folder;
  update link_folders set deleted_at = now(), deleted_by = auth.uid()
    where id = p_folder;
  perform log_audit('link_folder_deleted', f.project_id, null, 'link_folder',
    p_folder::text, to_jsonb(f.name), null, null);
end $$;
grant execute on function public.delete_link_folder(uuid) to authenticated;

-- ===== 5. Apagar / restaurar link (soft delete com auditoria) =====
create or replace function public.delete_project_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from project_links where id = p_link and deleted_at is null;
  if l.id is null then raise exception 'Anexo não encontrado'; end if;
  if not can_manage_links(l.project_id) then
    raise exception 'Apenas dono e responsáveis gerenciam anexos';
  end if;
  update project_links set deleted_at = now(), deleted_by = auth.uid(), updated_at = now()
    where id = p_link;
  perform log_audit('project_link_deleted', l.project_id, null, 'project_link',
    p_link::text, jsonb_build_object('url', l.url, 'title', l.title), null, null);
end $$;
grant execute on function public.delete_project_link(uuid) to authenticated;

create or replace function public.restore_project_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l record;
begin
  if not is_admin() then raise exception 'Apenas o administrador geral restaura itens apagados'; end if;
  select * into l from project_links where id = p_link and deleted_at is not null;
  if l.id is null then raise exception 'Anexo não encontrado ou não está apagado'; end if;
  update project_links set deleted_at = null, deleted_by = null, updated_at = now()
    where id = p_link;
  perform log_audit('project_link_restored', l.project_id, null, 'project_link',
    p_link::text, null, jsonb_build_object('url', l.url), null);
end $$;
grant execute on function public.restore_project_link(uuid) to authenticated;
