import { ReactNode, useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import Avatar from './Avatar'
import { IconChevron } from './icons'

interface P { id: string; name: string }
interface Doc { id: string; title: string; folder_id: string | null }
interface Folder { id: string; name: string }
interface OutlineItem { id: string; text: string; level: number }

export default function Layout({ children }: { children: ReactNode }) {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const uid = session!.user.id
  const [unread, setUnread] = useState(0)
  const [q, setQ] = useState('')

  const [mine, setMine] = useState<P[]>([])
  const [participating, setParticipating] = useState<P[]>([])
  const [userFolders, setUserFolders] = useState<Folder[]>([])
  const [placement, setPlacement] = useState<Map<string, string | null>>(new Map())
  const [mineOpen, setMineOpen] = useState(true)
  const [partOpen, setPartOpen] = useState(true)
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set())

  const [docsOf, setDocsOf] = useState<Set<string>>(new Set())
  const [docs, setDocs] = useState<Map<string, Doc[]>>(new Map())
  const [docFolders, setDocFolders] = useState<Map<string, Folder[]>>(new Map())
  const [openDocFolders, setOpenDocFolders] = useState<Set<string>>(new Set())
  const [outlineOf, setOutlineOf] = useState<Set<string>>(new Set())
  const [outlines, setOutlines] = useState<Map<string, OutlineItem[]>>(new Map())
  const [drag, setDrag] = useState<{ type: 'project' | 'doc'; id: string; pid?: string } | null>(null)

  const [dmUnread, setDmUnread] = useState(0)
  useEffect(() => {
    let active = true
    async function load() {
      const [{ count }, { count: dm }] = await Promise.all([
        supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('status', 'unread'),
        supabase.from('direct_messages').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).is('read_at', null),
      ])
      if (active) { setUnread(count ?? 0); setDmUnread(dm ?? 0) }
    }
    load(); const t = setInterval(load, 60_000)
    // badges em tempo real; o intervalo acima fica como reconciliação
    const ch = supabase.channel('badges')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        () => { if (active) setUnread(u => u + 1) })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `recipient_id=eq.${uid}` },
        () => { if (active) setDmUnread(u => u + 1) })
      .subscribe()
    return () => { active = false; clearInterval(t); supabase.removeChannel(ch) }
  }, [])

  async function loadTree() {
    const [{ data: owned }, { data: members }, { data: follows }, { data: mySugs }, { data: myThreads }, { data: folders }, { data: places }] = await Promise.all([
      supabase.from('projects').select('id, name').eq('owner_id', uid).neq('status', 'archived').order('updated_at', { ascending: false }),
      supabase.from('project_members').select('project_id').eq('user_id', uid).eq('status', 'active'),
      supabase.from('subscriptions').select('subject_id').eq('user_id', uid).eq('subject_type', 'project'),
      supabase.from('change_sets').select('project_id').eq('author_id', uid),
      supabase.from('comment_threads').select('project_id').eq('created_by', uid),
      supabase.from('user_folders').select('id, name').eq('user_id', uid).order('position').order('created_at'),
      supabase.from('project_placements').select('project_id, folder_id').eq('user_id', uid),
    ])
    const ownedList = owned ?? []
    setMine(ownedList)
    setUserFolders(folders ?? [])
    setPlacement(new Map((places ?? []).map((p: any) => [p.project_id, p.folder_id])))
    const ownedIds = new Set(ownedList.map(p => p.id))
    const partIds = new Set<string>()
    for (const m of members ?? []) partIds.add(m.project_id)
    for (const f of follows ?? []) partIds.add(f.subject_id)
    for (const s of mySugs ?? []) partIds.add(s.project_id)
    for (const th of myThreads ?? []) partIds.add(th.project_id)
    const otherIds = [...partIds].filter(id => !ownedIds.has(id))
    if (otherIds.length) {
      const { data: others } = await supabase.from('projects').select('id, name').in('id', otherIds).neq('status', 'archived').order('updated_at', { ascending: false })
      setParticipating(others ?? [])
    } else setParticipating([])
  }
  useEffect(() => { loadTree() }, [])

  async function toggleDocs(pid: string) {
    const next = new Set(docsOf)
    if (next.has(pid)) next.delete(pid)
    else {
      next.add(pid)
      const [{ data: ds }, { data: fs }] = await Promise.all([
        supabase.from('documents').select('id, title, folder_id').eq('project_id', pid).eq('is_guide', false).neq('status', 'archived').order('created_at'),
        supabase.from('document_folders').select('id, name').eq('project_id', pid).order('position').order('created_at'),
      ])
      setDocs(m => new Map(m).set(pid, (ds as any) ?? []))
      setDocFolders(m => new Map(m).set(pid, (fs as any) ?? []))
    }
    setDocsOf(next)
  }
  async function reloadDocs(pid: string) {
    const [{ data: ds }, { data: fs }] = await Promise.all([
      supabase.from('documents').select('id, title, folder_id').eq('project_id', pid).eq('is_guide', false).neq('status', 'archived').order('created_at'),
      supabase.from('document_folders').select('id, name').eq('project_id', pid).order('position').order('created_at'),
    ])
    setDocs(m => new Map(m).set(pid, (ds as any) ?? []))
    setDocFolders(m => new Map(m).set(pid, (fs as any) ?? []))
  }

  async function toggleOutline(docId: string) {
    const next = new Set(outlineOf)
    if (next.has(docId)) next.delete(docId)
    else {
      next.add(docId)
      const { data } = await supabase.from('document_nodes').select('id, text_plain, content')
        .eq('document_id', docId).eq('node_type', 'heading').eq('status', 'active').order('position')
      setOutlines(m => new Map(m).set(docId, (data ?? []).map((n: any) => ({ id: n.id, text: n.text_plain || '(sem título)', level: n.content?.attrs?.level ?? 1 }))))
    }
    setOutlineOf(next)
  }

  // ===== ações de pasta (projetos) =====
  async function newUserFolder() {
    const name = prompt('Nome da pasta:'); if (!name) return
    const { error } = await supabase.from('user_folders').insert({ user_id: uid, name })
    if (error) alert(error.message); else loadTree()
  }
  async function renameUserFolder(f: Folder) {
    const name = prompt('Renomear pasta:', f.name); if (!name || name === f.name) return
    await supabase.from('user_folders').update({ name }).eq('id', f.id); loadTree()
  }
  async function deleteUserFolder(f: Folder) {
    if (!confirm(`Apagar a pasta "${f.name}"? Os projetos voltam para a raiz — nada é excluído.`)) return
    await supabase.from('user_folders').delete().eq('id', f.id); loadTree()
  }
  async function moveProject(projectId: string, folderId: string | null) {
    await supabase.from('project_placements').upsert({ user_id: uid, project_id: projectId, folder_id: folderId }, { onConflict: 'user_id,project_id' })
    loadTree()
  }
  // ===== ações de pasta (documentos) =====
  async function newDocFolder(pid: string) {
    const name = prompt('Nome da pasta de textos:'); if (!name) return
    const { error } = await supabase.from('document_folders').insert({ project_id: pid, name, created_by: uid })
    if (error) alert(error.message.includes('row-level security') ? 'Só o dono e responsáveis criam pastas de textos.' : error.message)
    else reloadDocs(pid)
  }
  async function deleteDocFolder(pid: string, f: Folder) {
    if (!confirm(`Apagar a pasta "${f.name}"? Os textos voltam para a raiz — nada é excluído.`)) return
    await supabase.from('document_folders').delete().eq('id', f.id); reloadDocs(pid)
  }
  async function moveDoc(docId: string, folderId: string | null, pid: string) {
    const { error } = await supabase.from('documents').update({ folder_id: folderId }).eq('id', docId)
    if (error) alert(error.message.includes('row-level security') ? 'Só o dono e responsáveis movem textos.' : error.message)
    else reloadDocs(pid)
  }

  const link = ({ isActive }: { isActive: boolean }) => `navlink${isActive ? ' active' : ''}`

  function ProjectRow({ p, isOwned }: { p: P; isOwned: boolean }) {
    const expanded = docsOf.has(p.id)
    const pdocs = docs.get(p.id) ?? []
    const pfolders = docFolders.get(p.id) ?? []
    const rootDocs = pdocs.filter(d => !d.folder_id)
    return (
      <div>
        <div className="tree-row tree-l1" draggable={isOwned}
          onDragStart={e => { setDrag({ type: 'project', id: p.id }); e.dataTransfer.effectAllowed = 'move' }}
          onDragEnd={() => setDrag(null)}>
          <button className="chev" onClick={() => toggleDocs(p.id)} title={expanded ? 'Ocultar textos' : 'Mostrar textos'}><IconChevron open={expanded} /></button>
          <NavLink to={`/projetos/${p.id}`} className={link} title={p.name}>{p.name}</NavLink>
        </div>
        {expanded && (
          <>
            {isOwned && (
              <div className="tree-l2"><button className="mini-link" title="Criar pasta de textos" onClick={() => newDocFolder(p.id)}>+ pasta de textos</button></div>
            )}
            {pfolders.map(f => {
              const fo = openDocFolders.has(f.id)
              return (
                <div key={f.id}>
                  <div className="tree-row tree-l2 folder"
                    onDragOver={e => { if (drag?.type === 'doc' && drag.pid === p.id) e.preventDefault() }}
                    onDrop={() => { if (drag?.type === 'doc' && drag.pid === p.id) moveDoc(drag.id, f.id, p.id) }}>
                    <button className="chev" onClick={() => setOpenDocFolders(s => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n })}><IconChevron open={fo} /></button>
                    <span className="folder-name" title="Pasta de textos">📁 {f.name}</span>
                    {isOwned && <button className="x-mini" title="Apagar pasta (textos vão para a raiz)" onClick={() => deleteDocFolder(p.id, f)}>×</button>}
                  </div>
                  {fo && pdocs.filter(d => d.folder_id === f.id).map(d => <DocRow key={d.id} d={d} pid={p.id} isOwned={isOwned} />)}
                </div>
              )
            })}
            <div onDragOver={e => { if (drag?.type === 'doc' && drag.pid === p.id) e.preventDefault() }}
              onDrop={() => { if (drag?.type === 'doc' && drag.pid === p.id) moveDoc(drag.id, null, p.id) }}>
              {rootDocs.map(d => <DocRow key={d.id} d={d} pid={p.id} isOwned={isOwned} />)}
              {rootDocs.length === 0 && pfolders.length === 0 && <span className="muted small tree-l2" style={{ display: 'block', padding: '2px 8px' }}>sem textos</span>}
            </div>
          </>
        )}
      </div>
    )
  }

  function DocRow({ d, pid, isOwned }: { d: Doc; pid: string; isOwned: boolean }) {
    const ex = outlineOf.has(d.id)
    return (
      <div>
        <div className="tree-row tree-l2" draggable={isOwned}
          onDragStart={e => { e.stopPropagation(); setDrag({ type: 'doc', id: d.id, pid }); e.dataTransfer.effectAllowed = 'move' }}
          onDragEnd={() => setDrag(null)}>
          <button className="chev" onClick={() => toggleOutline(d.id)} title={ex ? 'Ocultar estrutura' : 'Mostrar títulos'}><IconChevron open={ex} /></button>
          <NavLink to={`/documentos/${d.id}`} className={link} title={d.title}>{d.title}</NavLink>
        </div>
        {ex && (outlines.get(d.id) ?? []).map(h => (
          <div className={`tree-row tree-l3${h.level >= 3 ? ' h3' : h.level === 2 ? ' h2' : ''}`} key={h.id}>
            <NavLink to={`/documentos/${d.id}#b=${h.id}`} className={link} title={h.text}>{h.text}</NavLink>
          </div>
        ))}
      </div>
    )
  }

  const rootProjects = mine.filter(p => !placement.get(p.id))

  return (
    <div className="app-shell">
      <nav className="sidebar no-print">
        <div className="brand">Colab<span>MB</span></div>
        <button className="primary" title="Criar um novo projeto e definir suas regras"
          onClick={() => navigate('/projetos/novo')} style={{ margin: '2px 4px 6px' }}>+ Criar projeto</button>
        <div className="section-label">Trabalho</div>
        <NavLink to="/" end className={link} title="Descobrir projetos e acompanhar a comunidade">Página inicial</NavLink>
        <NavLink to="/mensagens" className={link} title="Mensagens privadas entre você e outras pessoas">
          Mensagens {dmUnread > 0 && <span className="badge count">{dmUnread}</span>}
        </NavLink>
        <NavLink to="/calendario" className={link} title="Prazos de projetos, textos e tarefas">Calendário</NavLink>
        <NavLink to="/notificacoes" className={link} title="Notificações e pendências">Notificações {unread > 0 && <span className="badge count">{unread}</span>}</NavLink>

        <div className="tree-row">
          <button className="chev" onClick={() => setMineOpen(!mineOpen)}><IconChevron open={mineOpen} /></button>
          <span className="section-label" style={{ padding: '4px 0', cursor: 'pointer', flex: 1 }} onClick={() => setMineOpen(!mineOpen)}>Meus projetos</span>
          <button className="mini-link" title="Criar pasta para organizar projetos" onClick={newUserFolder}>+ pasta</button>
        </div>
        {mineOpen && (
          <>
            {userFolders.map(f => {
              const fo = openFolders.has(f.id)
              const inFolder = mine.filter(p => placement.get(p.id) === f.id)
              return (
                <div key={f.id}>
                  <div className="tree-row tree-l1 folder"
                    onDragOver={e => { if (drag?.type === 'project') e.preventDefault() }}
                    onDrop={() => { if (drag?.type === 'project') moveProject(drag.id, f.id) }}>
                    <button className="chev" onClick={() => setOpenFolders(s => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n })}><IconChevron open={fo} /></button>
                    <span className="folder-name" onDoubleClick={() => renameUserFolder(f)} title="Pasta (clique duplo para renomear)">📁 {f.name}</span>
                    <button className="x-mini" title="Apagar pasta (projetos vão para a raiz)" onClick={() => deleteUserFolder(f)}>×</button>
                  </div>
                  {fo && inFolder.map(p => <ProjectRow key={p.id} p={p} isOwned />)}
                  {fo && inFolder.length === 0 && <span className="muted small tree-l2" style={{ display: 'block', padding: '2px 8px' }}>arraste projetos para cá</span>}
                </div>
              )
            })}
            <div onDragOver={e => { if (drag?.type === 'project') e.preventDefault() }}
              onDrop={() => { if (drag?.type === 'project') moveProject(drag.id, null) }}>
              {rootProjects.map(p => <ProjectRow key={p.id} p={p} isOwned />)}
              {mine.length === 0 && <span className="muted small tree-l1" style={{ padding: '2px 8px' }}>nenhum</span>}
            </div>
          </>
        )}

        <div className="tree-row">
          <button className="chev" onClick={() => setPartOpen(!partOpen)}><IconChevron open={partOpen} /></button>
          <span className="section-label" style={{ padding: '4px 0', cursor: 'pointer' }} onClick={() => setPartOpen(!partOpen)}>Participo e sigo</span>
        </div>
        {partOpen && (participating.length === 0
          ? <span className="muted small tree-l1" style={{ padding: '2px 8px' }}>nenhum</span>
          : participating.map(p => <ProjectRow key={p.id} p={p} isOwned={false} />))}

        <div className="spacer" />
        <NavLink to="/perfil" className={link} title="Editar seu perfil">
          <span className="row" style={{ gap: 8 }}><Avatar profile={profile} /> {profile?.display_name || 'Perfil'}</span>
        </NavLink>
        <button className="quiet small" onClick={() => supabase.auth.signOut()} title="Encerrar a sessão" style={{ alignSelf: 'flex-start', marginLeft: 4 }}>Sair</button>
      </nav>
      <main className="main">{children}</main>
    </div>
  )
}
