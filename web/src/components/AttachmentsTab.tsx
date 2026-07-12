import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { deleteLinkFolder, deleteProjectLink, restoreProjectLink } from '../lib/api'
import { detectLink, fetchPreview, linkDomain, KIND_LABELS } from '../lib/links'
import type { LinkFolder, ProjectLink } from '../lib/types'
import { fmtDate } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import { adminShowDeleted } from '../pages/AdminPage'
import { IconChevron } from './icons'

// Aba "Anexos" do projeto: links (Drive, YouTube, imagens, documentos, sites…)
// organizados em pastas (árvore, barra lateral recolhível). Dono e responsáveis
// gerenciam; apagar é soft delete (o admin geral pode exibir e restaurar).
export default function AttachmentsTab({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const { session, isAdmin } = useAuth()
  const showDeleted = isAdmin && adminShowDeleted()
  const [folders, setFolders] = useState<LinkFolder[]>([])
  const [links, setLinks] = useState<ProjectLink[]>([])
  const [sel, setSel] = useState<'all' | 'root' | string>('all')
  const [sideOpen, setSideOpen] = useState(true)
  const [openF, setOpenF] = useState<Set<string>>(new Set())
  const [drag, setDrag] = useState<string | null>(null)
  const [editing, setEditing] = useState<ProjectLink | null>(null)

  async function load() {
    const [{ data: fs }, { data: ls }] = await Promise.all([
      supabase.from('link_folders').select('*').eq('project_id', projectId)
        .order('position').order('created_at'),
      supabase.from('project_links').select('*, creator:profiles!project_links_created_by_fkey(*)')
        .eq('project_id', projectId).order('position').order('created_at', { ascending: false }),
    ])
    // para não-admin a RLS já esconde apagados; para admin, respeita a preferência
    setFolders(((fs as any) ?? []).filter((f: LinkFolder) => showDeleted || !f.deleted_at))
    setLinks(((ls as any) ?? []).filter((l: ProjectLink) => showDeleted || !l.deleted_at))
  }
  useEffect(() => { load() }, [projectId])

  const children = useMemo(() => {
    const m = new Map<string | null, LinkFolder[]>()
    for (const f of folders) {
      const key = f.parent_id && folders.some(x => x.id === f.parent_id) ? f.parent_id : null
      ;(m.get(key) ?? m.set(key, []).get(key)!).push(f)
    }
    return m
  }, [folders])

  const shown = links.filter(l =>
    sel === 'all' ? true
    : sel === 'root' ? !l.folder_id || !folders.some(f => f.id === l.folder_id && !f.deleted_at)
    : l.folder_id === sel)

  const countIn = (fid: string) => links.filter(l => l.folder_id === fid && !l.deleted_at).length

  // ===== pastas =====
  async function newFolder(parentId: string | null) {
    const name = prompt(parentId ? 'Nome da subpasta:' : 'Nome da pasta:')
    if (!name?.trim()) return
    const { error } = await supabase.from('link_folders').insert({
      project_id: projectId, parent_id: parentId, name: name.trim(), created_by: session!.user.id,
    })
    if (error) alert(error.message.includes('row-level security') ? 'Só dono e responsáveis criam pastas de anexos.' : error.message)
    else load()
  }
  async function renameFolder(f: LinkFolder) {
    const name = prompt('Renomear pasta:', f.name)
    if (!name?.trim() || name === f.name) return
    const { error } = await supabase.from('link_folders').update({ name: name.trim() }).eq('id', f.id)
    if (error) alert(error.message); else load()
  }
  async function removeFolder(f: LinkFolder) {
    if (!confirm(`Apagar a pasta "${f.name}"?\n\nOs anexos dela NÃO somem: voltam para a raiz. Subpastas sobem um nível.`)) return
    try { await deleteLinkFolder(f.id); if (sel === f.id) setSel('all'); load() } catch (e: any) { alert(e.message) }
  }
  async function moveLink(linkId: string, folderId: string | null) {
    const { error } = await supabase.from('project_links')
      .update({ folder_id: folderId, updated_at: new Date().toISOString() }).eq('id', linkId)
    if (error) alert(error.message.includes('row-level security') ? 'Só dono e responsáveis movem anexos.' : error.message)
    else load()
  }

  // ===== links =====
  async function removeLink(l: ProjectLink) {
    if (!confirm('Apagar este anexo? Ele deixa de aparecer para todos (o administrador geral ainda pode vê-lo e restaurá-lo).')) return
    try { await deleteProjectLink(l.id); load() } catch (e: any) { alert(e.message) }
  }
  async function restoreLink(l: ProjectLink) {
    try { await restoreProjectLink(l.id); load() } catch (e: any) { alert(e.message) }
  }
  async function saveEdit() {
    if (!editing) return
    const { error } = await supabase.from('project_links').update({
      title: editing.title.trim() || linkDomain(editing.url),
      description: editing.description.trim(),
      updated_at: new Date().toISOString(),
    }).eq('id', editing.id)
    if (error) alert(error.message); else { setEditing(null); load() }
  }

  function FolderNode({ f, depth }: { f: LinkFolder; depth: number }) {
    const kids = children.get(f.id) ?? []
    const open = openF.has(f.id)
    return (
      <div>
        <div className={`attach-folder${sel === f.id ? ' active' : ''}${f.deleted_at ? ' deleted' : ''}`}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => setSel(f.id)}
          onDragOver={e => { if (drag) e.preventDefault() }}
          onDrop={() => { if (drag) { moveLink(drag, f.id); setDrag(null) } }}>
          <button className="chev" onClick={e => {
            e.stopPropagation()
            setOpenF(s => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n })
          }}><IconChevron open={open} /></button>
          <span className="folder-name" onDoubleClick={() => canManage && !f.deleted_at && renameFolder(f)}
            title={canManage ? 'Pasta (clique duplo para renomear; arraste anexos para cá)' : 'Pasta'}>
            📁 {f.name} <span className="muted small">{countIn(f.id) || ''}</span>
            {f.deleted_at && <span className="badge danger" style={{ marginLeft: 6 }}>apagada</span>}
          </span>
          {canManage && !f.deleted_at && (
            <span className="row" style={{ gap: 0, flexShrink: 0 }}>
              <button className="x-mini" title="Criar subpasta" onClick={e => { e.stopPropagation(); newFolder(f.id) }}>+</button>
              <button className="x-mini" title="Apagar pasta (anexos voltam para a raiz)" onClick={e => { e.stopPropagation(); removeFolder(f) }}>×</button>
            </span>
          )}
        </div>
        {open && kids.map(k => <FolderNode key={k.id} f={k} depth={depth + 1} />)}
      </div>
    )
  }

  return (
    <div className="attach-layout">
      {sideOpen && (
        <aside className="attach-side">
          <div className="row between" style={{ padding: '2px 4px' }}>
            <span className="section-label" style={{ padding: 0 }}>Pastas</span>
            {canManage && <button className="mini-link" onClick={() => newFolder(null)}>+ pasta</button>}
          </div>
          <div className={`attach-folder${sel === 'all' ? ' active' : ''}`} onClick={() => setSel('all')}>
            <span className="folder-name">📎 Todos os anexos <span className="muted small">{links.filter(l => !l.deleted_at).length || ''}</span></span>
          </div>
          <div className={`attach-folder${sel === 'root' ? ' active' : ''}`} onClick={() => setSel('root')}
            onDragOver={e => { if (drag) e.preventDefault() }}
            onDrop={() => { if (drag) { moveLink(drag, null); setDrag(null) } }}
            title="Anexos fora de qualquer pasta — arraste para cá para tirar da pasta">
            <span className="folder-name">🗂 Sem pasta (raiz)</span>
          </div>
          {(children.get(null) ?? []).map(f => <FolderNode key={f.id} f={f} depth={0} />)}
        </aside>
      )}

      <div className="attach-main">
        <div className="row between" style={{ marginBottom: 8 }}>
          <button className="quiet small" onClick={() => setSideOpen(!sideOpen)}
            title={sideOpen ? 'Recolher a barra de pastas' : 'Mostrar a barra de pastas'}>
            {sideOpen ? '⟨ ocultar pastas' : '⟩ mostrar pastas'}
          </button>
          <span className="muted small">
            {sel === 'all' ? 'Todos os anexos' : sel === 'root' ? 'Anexos sem pasta' : `Pasta: ${folders.find(f => f.id === sel)?.name ?? ''}`}
          </span>
        </div>

        {canManage && <AddLinkForm projectId={projectId} folders={folders.filter(f => !f.deleted_at)}
          initialFolder={sel !== 'all' && sel !== 'root' ? sel : null} onAdded={load} />}

        {shown.length === 0 && <div className="card"><p className="muted">
          {canManage ? 'Nenhum anexo aqui ainda. Cole um link acima — o sistema identifica o tipo e busca a miniatura.' : 'Nenhum anexo aqui.'}
        </p></div>}

        <div className="attach-cards">
          {shown.map(l => {
            const k = KIND_LABELS[l.kind] ?? KIND_LABELS.website
            const thumb = l.thumbnail_url || l.preview?.image
            const srcDesc = l.preview?.description
            return (
              <div className={`attach-card${l.deleted_at ? ' deleted' : ''}`} key={l.id}
                draggable={canManage && !l.deleted_at}
                onDragStart={() => setDrag(l.id)} onDragEnd={() => setDrag(null)}>
                <a className="attach-thumb" href={l.url} target="_blank" rel="noreferrer" title="Abrir o link">
                  {thumb
                    ? <img src={thumb} alt="" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
                    : <span className="attach-icon">{k.icon}</span>}
                </a>
                <div className="attach-body">
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 6 }}>
                    <a href={l.url} target="_blank" rel="noreferrer" className="attach-title">
                      {l.title || l.preview?.title || linkDomain(l.url)}
                    </a>
                    {l.deleted_at && <span className="badge danger" title={`Apagado em ${fmtDate(l.deleted_at)}`}>apagado</span>}
                  </div>
                  <span className="muted small">{k.icon} {k.label} · {linkDomain(l.url)}</span>
                  {srcDesc && <p className="attach-src-desc" title="Resumo vindo da fonte do link">{srcDesc}</p>}
                  {l.description && <p className="attach-desc">{l.description}</p>}
                  <div className="row between" style={{ marginTop: 'auto' }}>
                    <span className="muted small">{l.creator?.display_name} · {fmtDate(l.created_at)}</span>
                    <span className="row" style={{ gap: 4 }}>
                      {canManage && !l.deleted_at && <>
                        <button className="quiet small" title="Editar título e descrição" onClick={() => setEditing(l)}>editar</button>
                        <button className="quiet small" title="Apagar (soft delete)" onClick={() => removeLink(l)}>apagar</button>
                      </>}
                      {isAdmin && l.deleted_at && <button className="small" onClick={() => restoreLink(l)}>Restaurar</button>}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {editing && (
        <div className="modal-scrim" onClick={() => setEditing(null)}>
          <div className="modal card" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <h3>Editar anexo</h3>
            <label>Título</label>
            <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} />
            <label>Descrição</label>
            <textarea rows={3} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="primary" onClick={saveEdit}>Salvar</button>
              <button onClick={() => setEditing(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function AddLinkForm({ projectId, folders, initialFolder, onAdded }: {
  projectId: string; folders: LinkFolder[]; initialFolder: string | null; onAdded: () => void
}) {
  const { session } = useAuth()
  const [url, setUrl] = useState('')
  const [analyzed, setAnalyzed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [folderId, setFolderId] = useState<string | ''>(initialFolder ?? '')
  const [info, setInfo] = useState<{ kind: string; thumb: string | null; preview: any }>({ kind: 'website', thumb: null, preview: {} })

  useEffect(() => { setFolderId(initialFolder ?? '') }, [initialFolder])

  async function analyze() {
    let raw = url.trim()
    if (!raw) return
    if (!/^https?:\/\//i.test(raw)) { raw = 'https://' + raw; setUrl(raw) }
    setBusy(true)
    const det = detectLink(raw)
    const prev = await fetchPreview(raw) // Edge Function opcional; {} se indisponível
    setInfo({ kind: det.kind, thumb: prev.image ?? det.thumb, preview: prev })
    setTitle(prev.title ?? '')
    setAnalyzed(true)
    setBusy(false)
  }

  async function save() {
    const raw = url.trim()
    if (!raw) return
    setBusy(true)
    const { error } = await supabase.from('project_links').insert({
      project_id: projectId, folder_id: folderId || null, url: raw,
      kind: info.kind, title: title.trim() || linkDomain(raw), description: desc.trim(),
      preview: info.preview ?? {}, thumbnail_url: info.thumb,
      created_by: session!.user.id,
    })
    setBusy(false)
    if (error) { alert(error.message.includes('row-level security') ? 'Só dono e responsáveis cadastram anexos.' : error.message); return }
    setUrl(''); setTitle(''); setDesc(''); setAnalyzed(false); setInfo({ kind: 'website', thumb: null, preview: {} })
    onAdded()
  }

  const k = KIND_LABELS[info.kind] ?? KIND_LABELS.website
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="row">
        <input placeholder="Cole um link (Google Drive, YouTube, site, documento, imagem…)" value={url}
          onChange={e => { setUrl(e.target.value); setAnalyzed(false) }}
          onKeyDown={e => e.key === 'Enter' && (analyzed ? save() : analyze())} style={{ flex: 1 }} />
        {!analyzed && <button className="primary" disabled={busy || !url.trim()} onClick={analyze}
          title="Identificar o tipo do link e buscar título/miniatura">{busy ? 'Analisando…' : 'Analisar'}</button>}
      </div>
      {analyzed && (
        <div style={{ marginTop: 8 }}>
          <span className="badge">{k.icon} {k.label}</span>
          {info.thumb && <img src={info.thumb} alt="" style={{ display: 'block', maxHeight: 90, borderRadius: 6, margin: '8px 0' }}
            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />}
          {info.preview?.description && <p className="muted small">{info.preview.description}</p>}
          <label>Título</label>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder={linkDomain(url)} />
          <label>Descrição <span className="hint">(para quem vai consultar este material)</span></label>
          <textarea rows={2} value={desc} onChange={e => setDesc(e.target.value)} placeholder="O que é este material e para que serve neste projeto" />
          <label>Pasta</label>
          <select value={folderId} onChange={e => setFolderId(e.target.value)} style={{ maxWidth: 300 }}>
            <option value="">(raiz — sem pasta)</option>
            {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" disabled={busy} onClick={save}>Adicionar anexo</button>
            <button className="quiet" onClick={() => setAnalyzed(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  )
}
