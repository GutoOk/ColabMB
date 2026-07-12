import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import { supabase } from '../lib/supabase'
import type { Doc, Project, ProjectSettings, ProjectRole, DocNode, Revision, Snapshot, PublishedVersion, ChangeSet, Activity } from '../lib/types'
import { docStatusLabel, documentStatusLabels, editModeLabels, fmtDateTime } from '../lib/labels'
import { clientCan } from '../lib/permissions'
import { saveDocument, publishDocument, createMilestone, restoreSnapshot, createWorkspace, registerExport, setBlockProtection, setExternalPublication, changeSetAction } from '../lib/api'
import { BlockId } from '../editor/BlockId'
import { TextStyleExtra } from '../editor/TextStyleExtra'
import { nodesToDoc, docToBlocks, pmText } from '../editor/blocks'
import { useAuth } from '../auth/AuthContext'
import UnifiedPanel from '../components/UnifiedPanel'
import TextPermissionsModal from '../components/TextPermissionsModal'
import FormatBar from '../components/FormatBar'
import FollowButton from '../components/FollowButton'
import Avatar from '../components/Avatar'
import { IconComment, IconPencil, IconFlag, IconLock, IconPanel, IconMore } from '../components/icons'

type View = 'editor' | 'history' | 'versions'

const HIGHLIGHT_TYPES: Record<string, string> = {
  controversial: 'Ponto controverso', needs_source: 'Precisa de fonte',
  needs_legal_review: 'Precisa de revisão jurídica', needs_simplification: 'Precisa de simplificação',
  possible_duplicate: 'Possível duplicidade', well_written: 'Boa formulação',
  conflict_risk: 'Risco de conflito', pending_decision: 'Decisão pendente',
}

interface Prefs { zoom: number; font: 'serif' | 'sans'; size: number }
const defaultPrefs: Prefs = { zoom: 1, font: 'serif', size: 19 }
function loadPrefs(): Prefs {
  try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem('colabmb-prefs') ?? '{}') } } catch { return defaultPrefs }
}

export default function DocumentPage() {
  const { documentId } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [doc, setDoc] = useState<Doc | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [settings, setSettings] = useState<ProjectSettings | null>(null)
  const [myRole, setMyRole] = useState<ProjectRole | null>(null)
  const [nodes, setNodes] = useState<DocNode[]>([])
  const [baseSeq, setBaseSeq] = useState(0)
  const [view, setView] = useState<View>('editor')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [notFound, setNotFound] = useState(false)

  const [selBlockId, setSelBlockId] = useState<string | null>(null)
  const [selText, setSelText] = useState('')
  const [selRange, setSelRange] = useState<{ start: number; end: number } | null>(null)
  const [hover, setHover] = useState<{ id: string; top: number } | null>(null)
  const [marks, setMarks] = useState<{ id: string; top: number; comments: number; suggestions: number; protection: string }[]>([])
  const [counts, setCounts] = useState<{ threads: Map<string, number>; sugs: Map<string, number> }>({ threads: new Map(), sugs: new Map() })
  const [openCs, setOpenCs] = useState<(ChangeSet & { items?: { count: number }[] })[]>([])
  const [activity, setActivity] = useState<Activity[]>([])

  const [panelOpen, setPanelOpen] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [totalOpenThreads, setTotalOpenThreads] = useState(0)
  const [selMenu, setSelMenu] = useState<{ top: number; left: number } | null>(null)
  const [selHlOpen, setSelHlOpen] = useState(false)
  const [sugPop, setSugPop] = useState<{ nodeId: string; top: number } | null>(null)
  const [itemsByNode, setItemsByNode] = useState<Map<string, any[]>>(new Map())
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState('')
  const [suggestSignal, setSuggestSignal] = useState(0)

  function showToast(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(''), 2600)
  }
  function requestSuggest(blockId?: string) {
    if (blockId) setSelBlockId(blockId)
    setPanelOpen(true)
    setSelMenu(null)
    setSuggestSignal(s => s + 1)
  }
  const [hlMenu, setHlMenu] = useState(false)
  const [showTextPerms, setShowTextPerms] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)

  const saveTimer = useRef<number | null>(null)
  const columnRef = useRef<HTMLDivElement | null>(null)
  const canEditRef = useRef(false)
  const saveStateRef = useRef<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const baseSeqRef = useRef(0)
  // último conteúdo carregado/gravado: só salva quando o texto realmente mudou
  // (evita o autosave fantasma na abertura, que criava revisões vazias)
  const lastSentRef = useRef<string | null>(null)
  const [showPublish, setShowPublish] = useState(false)
  useEffect(() => { saveStateRef.current = saveState }, [saveState])
  useEffect(() => { baseSeqRef.current = baseSeq }, [baseSeq])

  const canEdit = useMemo(() =>
    !!doc && !!project && clientCan(myRole, settings, 'edit') && doc.edit_mode === 'direct'
    && !['archived', 'superseded'].includes(doc.status)
    && !['frozen', 'archived'].includes(project.status),
    [doc, project, settings, myRole])
  const canComment = clientCan(myRole, settings, 'comment', true)
  const canSuggest = clientCan(myRole, settings, 'suggest', true)
  const isSteward = myRole === 'owner' || myRole === 'steward'

  function savePrefs(p: Prefs) { setPrefs(p); localStorage.setItem('colabmb-prefs', JSON.stringify(p)) }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline, TextStyle, Color, TextStyleExtra, BlockId,
    ],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    editable: false,
    onUpdate: ({ editor }) => {
      if (!canEditRef.current || lastSentRef.current === null) return
      setSaveState('saving')
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(async () => {
        saveTimer.current = null
        const blocks = docToBlocks(editor.getJSON())
        const serialized = JSON.stringify(blocks)
        if (serialized === lastSentRef.current) { setSaveState('idle'); return }
        try {
          const res: any = await saveDocument(documentId!, blocks, baseSeqRef.current)
          lastSentRef.current = serialized
          setBaseSeq(res?.revision_seq ?? 0)
          setSaveState('saved')
        } catch (e: any) {
          console.error(e)
          if (String(e?.message).includes('CONCORRENTE')) {
            // outra pessoa gravou primeiro: nunca sobrescrever — recarrega o texto dela
            showToast('O texto foi alterado por outra pessoa — recarregando a versão atual.')
            await reloadDocument()
            setSaveState('idle')
          } else setSaveState('error')
        }
      }, 1400)
      window.setTimeout(measure, 50)
    },
    onSelectionUpdate: ({ editor }) => {
      const { $from, $to, from, to } = editor.state.selection
      const node = $from.depth >= 1 ? $from.node(1) : null
      setSelBlockId(node?.attrs?.blockId ?? null)
      setSelText(editor.state.doc.textBetween(from, to, ' '))
      // offsets do trecho dentro do bloco — só em bloco de texto simples (parágrafo/título),
      // para splice seguro; em listas/tabelas cai para o bloco inteiro (selRange null)
      setSelRange(
        to > from && $from.depth === 1 && $to.depth === 1 && $from.parent === $to.parent
          ? { start: $from.parentOffset, end: $to.parentOffset }
          : null,
      )
      // popover de seleção (G1): surge junto ao texto selecionado
      if (to > from && columnRef.current) {
        const coords = editor.view.coordsAtPos(from)
        const colRect = columnRef.current.getBoundingClientRect()
        setSelMenu({ top: coords.top - colRect.top - 38, left: Math.max(0, coords.left - colRect.left) })
      } else {
        setSelMenu(null); setSelHlOpen(false)
      }
    },
  })
  useEffect(() => { canEditRef.current = canEdit; editor?.setEditable(canEdit) }, [canEdit, editor])

  const measure = useCallback(() => {
    const col = columnRef.current
    if (!col) return
    const colRect = col.getBoundingClientRect()
    const els = col.querySelectorAll<HTMLElement>('[data-block-id]')
    const out: typeof marks = []
    els.forEach(el => {
      const id = el.getAttribute('data-block-id')!
      const c = counts.threads.get(id) ?? 0
      const s = counts.sugs.get(id) ?? 0
      const prot = el.getAttribute('data-protected') ?? 'free'
      if (c || s || prot !== 'free') {
        out.push({ id, top: el.getBoundingClientRect().top - colRect.top, comments: c, suggestions: s, protection: prot })
      }
    })
    setMarks(out)
  }, [counts])

  async function loadCounts() {
    const [{ data: threads }, { data: items }] = await Promise.all([
      supabase.from('comment_threads')
        .select('id, status, anchor:comment_anchors(node_id)')
        .eq('document_id', documentId!).is('change_set_id', null).is('task_id', null).in('status', ['open', 'reopened']),
      supabase.from('change_set_items')
        .select('id, item_type, target_node_id, original_content, proposed_content, status, change_set_id, cs:change_sets!inner(id, title, status, document_id, author:profiles!change_sets_author_id_fkey(display_name))')
        .eq('cs.document_id', documentId!)
        .in('status', ['proposed', 'conflicted'])
        .in('cs.status', ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict']),
    ])
    const tm = new Map<string, number>()
    for (const t of (threads as any[]) ?? []) {
      const nid = Array.isArray(t.anchor) ? t.anchor[0]?.node_id : t.anchor?.node_id
      if (nid) tm.set(nid, (tm.get(nid) ?? 0) + 1)
    }
    const sm = new Map<string, number>()
    const ibn = new Map<string, any[]>()
    for (const i of (items as any[]) ?? []) {
      if (i.target_node_id) {
        sm.set(i.target_node_id, (sm.get(i.target_node_id) ?? 0) + 1)
        const arr = ibn.get(i.target_node_id) ?? []
        arr.push(i); ibn.set(i.target_node_id, arr)
      }
    }
    setItemsByNode(ibn)
    setCounts({ threads: tm, sugs: sm })
    setTotalOpenThreads(((threads as any[]) ?? []).length)
  }

  async function load() {
    const { data: d } = await supabase.from('documents').select('*').eq('id', documentId!).maybeSingle()
    if (!d) { setNotFound(true); return }
    setDoc(d)
    const [{ data: p }, { data: s }, { data: ns }, { data: rev }, { data: cs }, { data: act }] = await Promise.all([
      supabase.from('projects').select('*').eq('id', d.project_id).maybeSingle(),
      supabase.from('project_settings').select('*').eq('project_id', d.project_id).maybeSingle(),
      supabase.from('document_nodes').select('*').eq('document_id', documentId!).eq('status', 'active').order('position'),
      supabase.from('document_revisions').select('seq').eq('document_id', documentId!).order('seq', { ascending: false }).limit(1),
      supabase.from('change_sets').select('*, author:profiles!change_sets_author_id_fkey(*), items:change_set_items(count), threads:comment_threads(count)')
        .eq('document_id', documentId!).in('status', ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict'])
        .order('created_at', { ascending: false }),
      supabase.from('project_activity').select('*, actor:profiles!project_activity_actor_id_fkey(*)')
        .eq('document_id', documentId!).order('created_at', { ascending: false }).limit(25),
    ])
    setProject(p); setSettings(s); setNodes(ns ?? [])
    setBaseSeq(rev?.[0]?.seq ?? 0)
    setOpenCs((cs as any) ?? [])
    setActivity((act as any) ?? [])
    if (p) {
      if (p.owner_id === session?.user.id) setMyRole('owner')
      else {
        const { data: m } = await supabase.from('project_members').select('role')
          .eq('project_id', p.id).eq('user_id', session!.user.id).eq('status', 'active').maybeSingle()
        setMyRole((m?.role as ProjectRole) ?? null)
      }
    }
    loadCounts()
  }
  useEffect(() => { load() }, [documentId])

  // recarrega o texto principal no editor (após integrar/resolver, ou mudança de outra pessoa)
  async function reloadDocument() {
    const { data: ns } = await supabase.from('document_nodes').select('*')
      .eq('document_id', documentId!).eq('status', 'active').order('position')
    const fresh = (ns ?? []) as DocNode[]
    setNodes(fresh)
    editor?.commands.setContent(nodesToDoc(fresh), false)
    if (editor) lastSentRef.current = JSON.stringify(docToBlocks(editor.getJSON()))
    const { data: rev } = await supabase.from('document_revisions').select('seq')
      .eq('document_id', documentId!).order('seq', { ascending: false }).limit(1)
    setBaseSeq(rev?.[0]?.seq ?? 0)
    window.setTimeout(measure, 80)
    loadCounts()
  }

  // Tempo real: quando o texto muda no servidor e você não está digitando, atualiza sozinho.
  // (canal estável — o estado de save é lido via ref para não recriar a assinatura a cada save;
  //  com save em curso ou com erro, NÃO recarrega, para não descartar texto ainda não persistido)
  useEffect(() => {
    if (!editor || !documentId) return
    const ch = supabase.channel(`doc-${documentId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'document_nodes', filter: `document_id=eq.${documentId}` },
        () => {
          if (!editor.isFocused && saveTimer.current == null
            && saveStateRef.current !== 'saving' && saveStateRef.current !== 'error') reloadDocument()
        })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [editor, documentId])

  // Fechar a aba com gravação pendente (janela de debounce) pediria confirmação
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveTimer.current != null || saveStateRef.current === 'saving' || saveStateRef.current === 'error') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  useEffect(() => {
    if (editor && nodes.length) {
      editor.commands.setContent(nodesToDoc(nodes))
      // registra o conteúdo pós-normalização: saves só acontecem quando algo divergir disto
      lastSentRef.current = JSON.stringify(docToBlocks(editor.getJSON()))
      window.setTimeout(measure, 80)
    }
  }, [editor, nodes.map(n => n.id).join(',')])

  useEffect(() => { window.setTimeout(measure, 60) }, [counts, prefs, view, measure])
  useEffect(() => {
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  // navegação por referência: /documentos/:id#b=<bloco> (G2) — links, árvore lateral e hash
  function jumpToHash(hash: string) {
    const m = hash.match(/^#b=([0-9a-f-]{36})/i)
    if (!m) return
    window.setTimeout(() => {
      const el = columnRef.current?.querySelector(`[data-block-id="${m[1]}"]`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el.classList.add('flash-block')
        window.setTimeout(() => el.classList.remove('flash-block'), 2600)
        setSelBlockId(m[1])
      }
    }, 120)
  }
  useEffect(() => {
    if (!editor || nodes.length === 0) return
    jumpToHash(location.hash)
    const onHash = () => jumpToHash(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [editor, nodes.length > 0, location.hash])

  function copyBlockRef(nodeId: string) {
    navigator.clipboard.writeText(`${window.location.origin}/documentos/${documentId}#b=${nodeId}`)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  // marca sutil no trecho selecionado
  useEffect(() => {
    const col = columnRef.current
    if (!col) return
    col.querySelectorAll('.selected-block').forEach(e => e.classList.remove('selected-block'))
    if (selBlockId && view === 'editor') {
      col.querySelector(`[data-block-id="${selBlockId}"]`)?.classList.add('selected-block')
    }
  }, [selBlockId, view, nodes])

  function onCanvasMouseMove(e: React.MouseEvent) {
    const el = (e.target as HTMLElement).closest?.('[data-block-id]') as HTMLElement | null
    if (!el || !columnRef.current) return
    const id = el.getAttribute('data-block-id')!
    if (hover?.id === id) return
    const colRect = columnRef.current.getBoundingClientRect()
    setHover({ id, top: el.getBoundingClientRect().top - colRect.top })
    columnRef.current.querySelectorAll('.hovered-block').forEach(x => x.classList.remove('hovered-block'))
    el.classList.add('hovered-block')
  }
  function clearHover() {
    setHover(null); setHlMenu(false)
    columnRef.current?.querySelectorAll('.hovered-block').forEach(x => x.classList.remove('hovered-block'))
  }

  // memoizados por transação do editor (evita reconverter o doc inteiro a cada render)
  const docJson = useMemo(() => editor?.getJSON(), [editor, editor?.state.doc])
  const blocks = useMemo(() => (docJson ? docToBlocks(docJson) : []), [docJson])

  if (notFound) return <div className="card"><p>Documento não encontrado ou sem acesso.</p></div>
  if (!doc || !project || !editor) return <p className="muted">Carregando…</p>
  const selNode = selBlockId ? blocks.find(b => b.id === selBlockId) : null
  const hoverNode = hover ? blocks.find(b => b.id === hover.id) : null
  const words = editor.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length

  function blockById(id: string) { return blocks.find(b => b.id === id) ?? null }
  function focusBlock(id: string) {
    setSelBlockId(id); setPanelOpen(true)
    columnRef.current?.querySelector(`[data-block-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  async function doPublish(label: string, summary: string) {
    await publishDocument(doc!.id, label, summary)
    setShowPublish(false)
    showToast(`Versão ${label} publicada.`)
    load()
  }
  async function doMilestone() {
    const label = prompt('Nome do marco de trabalho:')
    if (!label) return
    try { await createMilestone(doc!.id, label); alert('Marco criado.') } catch (e: any) { alert(e.message) }
  }
  async function doWorkspace() {
    const name = prompt('Nome da versão de trabalho:')
    if (!name) return
    try { navigate(`/versoes-de-trabalho/${await createWorkspace(doc!.id, name)}`) } catch (e: any) { alert(e.message) }
  }
  async function doExport() { await registerExport(doc!.id, 'print'); window.print() }
  async function updateDocField(fields: any) {
    const { error } = await supabase.from('documents').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', doc!.id)
    if (error) alert(error.message); else load()
  }
  async function addHighlight(nodeId: string, type: string) {
    const { error } = await supabase.from('highlights').insert({
      project_id: project!.id, document_id: doc!.id, node_id: nodeId, highlight_type: type, author_id: session!.user.id,
    })
    if (error) alert(error.message)
    setHlMenu(false)
  }
  async function changeProtection(nodeId: string, level: string) {
    try { await setBlockProtection(nodeId, level); load() } catch (e: any) { alert(e.message) }
  }
  const docFontVar = prefs.font === 'serif' ? 'var(--doc-serif)' : 'var(--doc-sans)'

  const contributors: any[] = (() => {
    const seen = new Map<string, any>()
    for (const cs of openCs) if (cs.author && !seen.has(cs.author_id)) seen.set(cs.author_id, cs.author)
    for (const a of activity) if (a.actor && a.actor_id && !seen.has(a.actor_id)) seen.set(a.actor_id!, a.actor)
    return [...seen.values()].slice(0, 8)
  })()

  return (
    <div className="doc-full">
      <div className="doc-topbar no-print">
        <div className="row" style={{ minWidth: 0, gap: 10, flex: 1, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div className="muted small"><Link to={`/projetos/${project.id}`}>{project.name}</Link>/</div>
            <div className="doc-title" title={doc.title}>{doc.title}</div>
          </div>
          <span className="head-stats">
            <span className="stat" title={`${contributors.length} participante(s)`}>
              <span className="avatar-stack">{contributors.slice(0, 3).map(c => <Avatar key={c.id} profile={c} />)}</span> {contributors.length}
            </span>
            <button className="stat sug" title={`${openCs.length} sugestão(ões) aberta(s) — abrir painel`}
              onClick={() => { setPanelOpen(true); setSelBlockId(null) }}>
              <IconPencil /> {openCs.length}
            </button>
            <button className="stat com" title={`${totalOpenThreads} comentário(s) em aberto — abrir painel`}
              onClick={() => { setPanelOpen(true); setSelBlockId(null) }}>
              <IconComment /> {totalOpenThreads}
            </button>
          </span>
          {isSteward ? (
            <>
              <select value={doc.status} title="Status do documento" style={{ width: 158, fontSize: '.8rem', padding: '2px 6px' }}
                onChange={e => updateDocField({ status: e.target.value })}>
                {Object.entries(documentStatusLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <select value={doc.edit_mode} title="Modo de edição do documento" style={{ width: 136, fontSize: '.8rem', padding: '2px 6px' }}
                onChange={e => updateDocField({ edit_mode: e.target.value })}>
                {Object.entries(editModeLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </>
          ) : (
            <>
              <span className="badge primary">{docStatusLabel(doc.status, doc.status_labels)}</span>
              <span className="badge">{editModeLabels[doc.edit_mode]}</span>
            </>
          )}
          <span className="badge" title="Revisão interna atual">rev. {baseSeq}</span>
          {saveState === 'saving' && <span className="badge warn">salvando…</span>}
          {saveState === 'saved' && <span className="badge ok">salvo</span>}
          {saveState === 'error' && <span className="badge danger">erro ao salvar</span>}
        </div>
        <div className="row" style={{ flexShrink: 0 }}>
          <FollowButton subjectType="document" subjectId={doc.id} projectId={project.id} />
          {clientCan(myRole, settings, 'publish') && <button className="primary small" title="Publicar uma versão oficial imutável deste texto" onClick={() => setShowPublish(true)}>Publicar</button>}
          <button className="quiet small icon-btn" title={panelOpen ? 'Recolher o painel lateral' : 'Abrir o painel lateral'}
            onClick={() => setPanelOpen(!panelOpen)}><IconPanel /></button>
          <div className="menu-wrap">
            <button className="quiet small icon-btn" title="Mais ações" onClick={() => setMenuOpen(!menuOpen)}><IconMore /></button>
            {menuOpen && (
              <div className="menu-pop" onMouseLeave={() => setMenuOpen(false)}>
                <button onClick={() => { setMenuOpen(false); setView(view === 'history' ? 'editor' : 'history') }}>
                  {view === 'history' ? '← Voltar ao texto' : 'Histórico e restauração'}
                </button>
                <button onClick={() => { setMenuOpen(false); setView(view === 'versions' ? 'editor' : 'versions') }}>
                  {view === 'versions' ? '← Voltar ao texto' : 'Versões publicadas'}
                </button>
                {settings?.allow_workspaces && clientCan(myRole, settings, 'workspace') &&
                  <button onClick={() => { setMenuOpen(false); doWorkspace() }}>Criar versão de trabalho</button>}
                {canEdit && <button onClick={() => { setMenuOpen(false); doMilestone() }}>Criar marco</button>}
                {isSteward && <button onClick={() => { setMenuOpen(false); setShowTextPerms(true) }}>Permissões do texto</button>}
                <button onClick={() => { setMenuOpen(false); doExport() }}>Exportar / Imprimir</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {view === 'editor' && (
        <div className="doc-page">
          <div className="doc-main">
            {canEdit && <FormatBar editor={editor} />}
            <div className="doc-scroll">
            <div className="doc-canvas" onMouseMove={onCanvasMouseMove} onMouseLeave={clearHover}
              style={{ ['--doc-zoom' as any]: prefs.zoom, ['--doc-size' as any]: `${prefs.size}px`, ['--doc-font' as any]: docFontVar }}>
              {!canEdit && doc.edit_mode === 'suggestions_only' && (
                <div className="success-box no-print" style={{ maxWidth: '72ch', margin: '0 auto 14px' }}>
                  Este documento aceita mudanças <strong>apenas por sugestão</strong> — passe o mouse sobre um trecho e use ✎.
                </div>
              )}
              <div className="doc-column" ref={columnRef}>
                <EditorContent editor={editor} />

                {hover && (canComment || canSuggest || canEdit) && (
                  <div className="block-gutter no-print" style={{ top: hover.top, left: -8, transform: 'translateX(-100%)' }}
                    onMouseEnter={() => {}}>
                    {canComment && <button title="Comentar este trecho" onClick={() => focusBlock(hover.id)}><IconComment /></button>}
                    {(canSuggest || canEdit) && <button title="Sugerir alteração neste trecho" onClick={() => requestSuggest(hover.id)}><IconPencil /></button>}
                    {canComment && <button title="Destacar" onClick={() => setHlMenu(!hlMenu)}><IconFlag /></button>}
                    {hlMenu && (
                      <div style={{ position: 'absolute', top: '110%', left: 0, background: 'var(--surface)', border: '1px solid var(--hairline)', borderRadius: 6, boxShadow: 'var(--pop-shadow)', zIndex: 40, width: 210 }}>
                        {Object.entries(HIGHLIGHT_TYPES).map(([k, l]) => (
                          <button key={k} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none' }}
                            onClick={() => addHighlight(hover.id, k)}>{l}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {selMenu && selBlockId && (canComment || canSuggest || canEdit) && (
                  <div className="selection-menu no-print" style={{ top: selMenu.top, left: selMenu.left }}>
                    {canComment && <button onClick={() => { setPanelOpen(true); setSelMenu(null) }}><IconComment /> Comentar</button>}
                    {(canSuggest || canEdit) && <button onClick={() => requestSuggest()}><IconPencil /> Sugerir</button>}
                    {canComment && <button onClick={() => setSelHlOpen(!selHlOpen)}><IconFlag /> Destacar</button>}
                    <button onClick={() => copyBlockRef(selBlockId)}>{copied ? '✓ Copiada' : 'Referência'}</button>
                    {selHlOpen && (
                      <div style={{ position: 'absolute', top: '110%', left: 0, background: 'var(--surface)', border: '1px solid var(--hairline)', borderRadius: 6, boxShadow: 'var(--pop-shadow)', width: 210, zIndex: 60 }}>
                        {Object.entries(HIGHLIGHT_TYPES).map(([k, l]) => (
                          <button key={k} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', background: 'var(--surface)', color: 'var(--ink)' }}
                            onClick={() => { addHighlight(selBlockId, k); setSelHlOpen(false) }}>{l}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {sugPop && (
                  <div className="sug-pop no-print" style={{ top: sugPop.top + 26, right: 0 }} onMouseLeave={() => setSugPop(null)}>
                    <div className="row between" style={{ marginBottom: 6 }}>
                      <strong className="small">Propostas para este trecho</strong>
                      <button className="quiet small" onClick={() => setSugPop(null)}>✕</button>
                    </div>
                    {(itemsByNode.get(sugPop.nodeId) ?? []).map((i: any) => (
                      <div className="item" key={i.id}>
                        <div className="mini-diff">
                          {i.item_type !== 'insert' && i.original_content && <del>{pmText(i.original_content).slice(0, 180)}</del>}{' '}
                          {i.item_type !== 'remove' && i.proposed_content && <ins>{pmText(i.proposed_content).slice(0, 180)}</ins>}
                          {i.item_type === 'remove' && <ins>(remover o trecho)</ins>}
                        </div>
                        <div className="row between">
                          <span className="muted small">{i.cs?.author?.display_name} · {i.cs?.title}</span>
                          <Link className="small" to={`/sugestoes/${i.change_set_id}`}>Abrir sugestão →</Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="margin-marks no-print">
                  {marks.map(m => (
                    <div className="margin-mark" key={m.id} style={{ top: m.top }}
                      title={`${m.comments ? `${m.comments} comentário(s)` : ''}${m.comments && m.suggestions ? ' · ' : ''}${m.suggestions ? `${m.suggestions} sugestão(ões)` : ''}${m.protection !== 'free' ? ' · bloco protegido' : ''}`}>
                      {m.protection !== 'free' && <span className="margin-chip lock"><IconLock /></span>}
                      {m.comments > 0 && (
                        <span className="margin-chip comments" onClick={() => focusBlock(m.id)}>
                          <IconComment /> {m.comments}
                        </span>
                      )}
                      {m.suggestions > 0 && (
                        <span className="margin-chip suggestions" onClick={() => setSugPop(sugPop?.nodeId === m.id ? null : { nodeId: m.id, top: m.top })}>
                          <IconPencil /> {m.suggestions}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

            </div>
            </div>
              <div className="doc-footer no-print">
                <span>{words.toLocaleString('pt-BR')} palavras · ~{Math.max(1, Math.round(words / 200))} min de leitura</span>
                <span className="row" style={{ gap: 10 }}>
                  <select value={prefs.font} onChange={e => savePrefs({ ...prefs, font: e.target.value as any })}
                    style={{ width: 'auto', border: 'none', background: 'transparent', fontSize: '.76rem', color: 'var(--ink-soft)' }}>
                    <option value="serif">Serifada</option>
                    <option value="sans">Sem serifa</option>
                  </select>
                  <span className="zoom-ctl">
                    <button title="Diminuir zoom" onClick={() => savePrefs({ ...prefs, zoom: Math.max(.9, +(prefs.zoom - .1).toFixed(2)) })}>−</button>
                    <span>{Math.round(prefs.zoom * 100)}%</span>
                    <button title="Aumentar zoom" onClick={() => savePrefs({ ...prefs, zoom: Math.min(1.5, +(prefs.zoom + .1).toFixed(2)) })}>+</button>
                  </span>
                </span>
              </div>
            </div>

            {panelOpen && (
            <div className="side-panel no-print">
              {selNode && (
                <div className="row between" style={{ marginBottom: 8 }}>
                  <button className="quiet small" title="Copiar link direto para este trecho"
                    onClick={() => copyBlockRef(selNode.id)}>{copied ? '✓ referência copiada' : 'Copiar referência'}</button>
                  {isSteward && (
                    <select style={{ width: 128, fontSize: '.78rem', padding: '2px 6px' }}
                      title="Proteção deste bloco"
                      value={nodes.find(n => n.id === selNode.id)?.protection ?? 'free'}
                      onChange={e => changeProtection(selNode.id, e.target.value)}>
                      <option value="free">Livre</option>
                      <option value="guided">Orientado</option>
                      <option value="protected">Protegido</option>
                    </select>
                  )}
                </div>
              )}
              <UnifiedPanel projectId={project.id} documentId={doc.id}
                selBlockId={selBlockId} selContent={selNode?.content ?? null} selText={selText} selRange={selRange}
                onClearSelection={() => { setSelBlockId(null); setSelRange(null); editor.commands.blur() }}
                currentRev={baseSeq} canComment={canComment} canSuggest={canSuggest || canEdit} canMerge={clientCan(myRole, settings, 'merge')}
                suggestSignal={suggestSignal} onChanged={loadCounts} onMainTextChanged={reloadDocument} />
            </div>
            )}
          </div>
      )}

      {view === 'history' && <div className="view-scroll"><HistoryView documentId={doc.id} canRestore={clientCan(myRole, settings, 'merge')}
        currentContent={blocks.map(b => ({ id: b.id, node_type: b.type, content: b.content }))}
        onRestored={() => { setView('editor'); load() }} /></div>}
      {view === 'versions' && <div className="view-scroll"><VersionsView documentId={doc.id} isOwner={myRole === 'owner'} /></div>}

      {showTextPerms && <TextPermissionsModal documentId={doc.id} projectId={project.id} canManageMembers={isSteward} onClose={() => setShowTextPerms(false)} onSaved={load} />}
      {showPublish && <PublishModal onClose={() => setShowPublish(false)} onPublish={doPublish} />}
      {toast && <div className="toast no-print">{toast}</div>}
    </div>
  )
}

function PublishModal({ onClose, onPublish }: { onClose: () => void; onPublish: (label: string, summary: string) => Promise<void> }) {
  const [label, setLabel] = useState('')
  const [summary, setSummary] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit() {
    if (!label.trim()) { setErr('Informe o número da versão.'); return }
    setBusy(true); setErr('')
    try { await onPublish(label.trim(), summary.trim()) }
    catch (e: any) { setErr(e.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal" style={{ width: 440 }} onClick={e => e.stopPropagation()}>
        <h3>Publicar versão oficial</h3>
        <p className="muted small">A versão publicada é imutável e pode ser reconstruída a qualquer momento.</p>
        <label>Número da versão *</label>
        <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Ex.: 1.0, 1.1, 2.0" autoFocus
          onKeyDown={e => e.key === 'Enter' && submit()} />
        <label>Resumo das mudanças</label>
        <textarea rows={3} value={summary} onChange={e => setSummary(e.target.value)} placeholder="O que mudou nesta versão (opcional)" />
        {err && <div className="error-box">{err}</div>}
        <div className="row between" style={{ marginTop: 12 }}>
          <button onClick={onClose}>Cancelar</button>
          <button className="primary" disabled={busy} onClick={submit}>{busy ? 'Publicando…' : 'Publicar'}</button>
        </div>
      </div>
    </div>
  )
}

function HistoryView({ documentId, canRestore, currentContent, onRestored }: {
  documentId: string; canRestore: boolean; currentContent: any[]; onRestored: () => void
}) {
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [cmp, setCmp] = useState<string[]>([])
  const [vsCurrent, setVsCurrent] = useState<Snapshot | null>(null)

  useEffect(() => {
    supabase.from('document_revisions')
      .select('*, author:profiles!document_revisions_author_id_fkey(*)')
      .eq('document_id', documentId).is('workspace_id', null)
      .order('seq', { ascending: false }).limit(60)
      .then(({ data }) => setRevisions((data as any) ?? []))
    supabase.from('document_snapshots').select('*').eq('document_id', documentId)
      .order('created_at', { ascending: false }).limit(40)
      .then(({ data }) => setSnapshots((data as any) ?? []))
  }, [documentId])

  async function restore(s: Snapshot) {
    if (!confirm('Restaurar este estado? Isto cria uma nova revisão — nada será apagado.')) return
    try { await restoreSnapshot(documentId, s.id); onRestored() } catch (e: any) { alert(e.message) }
  }

  const kindLabel: Record<string, string> = {
    auto: 'Automático', milestone: 'Marco', published: 'Publicação',
    pre_restore: 'Antes de restauração', pre_integration: 'Antes de integração',
  }
  const originLabel: Record<string, string> = {
    edit_session: 'Sessão de edição', integration: 'Integração de sugestão',
    restore: 'Restauração', undo_integration: 'Integração desfeita', workspace_update: 'Versão de trabalho',
  }
  const a = snapshots.find(s => s.id === cmp[0])
  const b = snapshots.find(s => s.id === cmp[1])

  return (
    <div className="grid2">
      <div className="card">
        <h3>Revisões internas</h3>
        <p className="muted small">Mudanças agrupadas por sessão de edição.</p>
        {revisions.map(r => (
          <div className="list-item" key={r.id}>
            <div>
              <strong>Revisão {r.seq}</strong> <span className="badge">{originLabel[r.origin] ?? r.origin}</span>
              <div className="muted small">
                {r.author?.display_name} · {fmtDateTime(r.started_at)}
                {r.summary && (r.summary.modified || r.summary.inserted || r.summary.removed) ?
                  ` · ${r.summary.modified ?? 0} modificados, ${r.summary.inserted ?? 0} inseridos, ${r.summary.removed ?? 0} removidos` : ''}
              </div>
            </div>
          </div>
        ))}
        {revisions.length === 0 && <p className="muted">Sem revisões ainda.</p>}
      </div>
      <div className="card">
        <h3>Marcos e snapshots</h3>
        <p className="muted small">Selecione dois para comparar; restaurar cria nova revisão.</p>
        {snapshots.map(s => (
          <div className="list-item" key={s.id}>
            <div className="row">
              <input type="checkbox" style={{ width: 'auto' }} checked={cmp.includes(s.id)}
                onChange={e => setCmp(e.target.checked ? [...cmp, s.id].slice(-2) : cmp.filter(x => x !== s.id))} />
              <div>
                <strong>{s.label || kindLabel[s.kind]}</strong> <span className="badge">{kindLabel[s.kind]}</span>
                <div className="muted small">{fmtDateTime(s.created_at)}</div>
              </div>
            </div>
            <span className="row" style={{ gap: 4 }}>
              <button className="quiet small" onClick={() => setVsCurrent(vsCurrent?.id === s.id ? null : s)}>
                {vsCurrent?.id === s.id ? 'Fechar' : 'Comparar com o atual'}
              </button>
              {canRestore && <button className="small" onClick={() => restore(s)}>Restaurar</button>}
            </span>
          </div>
        ))}
        {snapshots.length === 0 && <p className="muted">Sem snapshots — crie um marco ou publique uma versão.</p>}
        {vsCurrent && <SnapshotDiff a={vsCurrent} b={{
          id: 'current', document_id: documentId, kind: 'auto',
          label: 'Estado atual', content: currentContent, created_at: new Date().toISOString(),
        } as Snapshot} />}
        {a && b && <SnapshotDiff a={a} b={b} />}
      </div>
    </div>
  )
}

function SnapshotDiff({ a, b }: { a: Snapshot; b: Snapshot }) {
  const [older, newer] = new Date(a.created_at) < new Date(b.created_at) ? [a, b] : [b, a]
  const mapA = new Map((older.content ?? []).map((n: any) => [n.id, pmText(n.content)]))
  const mapB = new Map((newer.content ?? []).map((n: any) => [n.id, pmText(n.content)]))
  const rows: { id: string; before?: string; after?: string; change: string }[] = []
  for (const [id, t] of mapB) {
    if (!mapA.has(id)) rows.push({ id, after: t, change: 'Inserido' })
    else if (mapA.get(id) !== t) rows.push({ id, before: mapA.get(id), after: t, change: 'Modificado' })
  }
  for (const [id, t] of mapA) if (!mapB.has(id)) rows.push({ id, before: t, change: 'Removido' })
  return (
    <div style={{ marginTop: 14 }}>
      <h3>Comparação</h3>
      <p className="muted small">{older.label || 'snapshot'} → {newer.label || 'snapshot'} · {rows.length} bloco(s) diferentes</p>
      {rows.length === 0 && <p className="muted">Sem diferenças de conteúdo.</p>}
      {rows.map(r => (
        <div key={r.id} style={{ marginBottom: 10 }}>
          <span className={`badge ${r.change === 'Removido' ? 'danger' : r.change === 'Inserido' ? 'ok' : 'warn'}`}>{r.change}</span>
          <div className="block-diff">
            <div>{r.before !== undefined && <><div className="label">Antes</div><div className="before">{r.before || '(vazio)'}</div></>}</div>
            <div>{r.after !== undefined && <><div className="label">Depois</div><div className="after">{r.after || '(vazio)'}</div></>}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function VersionsView({ documentId, isOwner }: { documentId: string; isOwner: boolean }) {
  const [versions, setVersions] = useState<(PublishedVersion & { external_slug?: string | null })[]>([])
  const [selected, setSelected] = useState<PublishedVersion | null>(null)
  const [content, setContent] = useState<any[] | null>(null)

  function load() {
    supabase.from('published_versions')
      .select('*, publisher:profiles!published_versions_published_by_fkey(*)')
      .eq('document_id', documentId).order('published_at', { ascending: false })
      .then(({ data }) => setVersions((data as any) ?? []))
  }
  useEffect(load, [documentId])

  async function open(v: PublishedVersion) {
    setSelected(v)
    const { data } = await supabase.from('document_snapshots').select('content').eq('id', v.snapshot_id).maybeSingle()
    setContent(data?.content ?? [])
  }
  async function exportVersion(v: PublishedVersion) {
    await registerExport(documentId, 'print', v.id)
    window.print()
  }
  async function toggleExternal(v: PublishedVersion & { external_slug?: string | null }) {
    const turnOn = !v.external
    if (turnOn && !confirm('Publicar esta versão FORA da Mensa? Apenas o conteúdo desta versão ficará acessível publicamente — nunca discussões ou histórico.')) return
    try {
      const slug = await setExternalPublication(v.id, turnOn)
      if (turnOn && slug) alert(`Versão pública em: ${window.location.origin}/publicado/${slug}`)
      load()
    } catch (e: any) { alert(e.message) }
  }

  return (
    <div>
      <div className="card no-print">
        <h3>Versões oficiais publicadas</h3>
        <p className="muted small">Versões publicadas são imutáveis e podem ser reconstruídas a qualquer momento.</p>
        {versions.length === 0 && <p className="muted">Nenhuma versão publicada ainda.</p>}
        {versions.map(v => (
          <div className="list-item" key={v.id}>
            <div>
              <strong>Versão {v.version_label}</strong>
              {v.external && <span className="badge warn" style={{ marginLeft: 6 }}>pública externa</span>}
              <div className="muted small">{v.publisher?.display_name} · {fmtDateTime(v.published_at)} {v.summary && `· ${v.summary}`}</div>
              {v.external && v.external_slug && (
                <div className="small"><a href={`/publicado/${v.external_slug}`} target="_blank" rel="noreferrer">{window.location.origin}/publicado/{v.external_slug}</a></div>
              )}
            </div>
            <div className="row">
              <button className="small" onClick={() => open(v)}>Ver conteúdo</button>
              <button className="small" onClick={() => exportVersion(v)}>Exportar</button>
              {isOwner && <button className="small" onClick={() => toggleExternal(v)}>{v.external ? 'Retirar do público' : 'Tornar pública'}</button>}
            </div>
          </div>
        ))}
      </div>
      {selected && content && (
        <div className="doc-canvas" style={{ background: 'var(--surface)', border: '1px solid var(--hairline)', borderRadius: 8 }}>
          <div className="doc-column">
            <p className="muted small no-print">Conteúdo da versão {selected.version_label} (somente leitura)</p>
            <div style={{ fontFamily: 'var(--doc-serif)', fontSize: 19, lineHeight: 1.75 }}>
              {content.map((n: any) => {
                const t = pmText(n.content)
                if (n.node_type === 'heading') {
                  const lvl = n.content?.attrs?.level ?? 1
                  return lvl === 1 ? <h1 key={n.id} style={{ fontSize: '1.9em' }}>{t}</h1>
                    : lvl === 2 ? <h2 key={n.id} style={{ fontSize: '1.45em' }}>{t}</h2>
                    : <h3 key={n.id} style={{ fontSize: '1.18em' }}>{t}</h3>
                }
                if (n.node_type === 'blockquote') return <blockquote key={n.id}>{t}</blockquote>
                return <p key={n.id}>{t}</p>
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
