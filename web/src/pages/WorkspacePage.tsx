import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import { TextStyleExtra } from '../editor/TextStyleExtra'
import FormatBar from '../components/FormatBar'
import { supabase } from '../lib/supabase'
import type { Workspace } from '../lib/types'
import { fmtDateTime } from '../lib/labels'
import { saveWorkspace, requestWorkspaceIntegration } from '../lib/api'
import { BlockId } from '../editor/BlockId'
import { docToBlocks, pmText } from '../editor/blocks'
import { useAuth } from '../auth/AuthContext'

export default function WorkspacePage() {
  const { workspaceId } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [ws, setWs] = useState<(Workspace & { doc?: any; creator?: any }) | null>(null)
  const [loading, setLoading] = useState(true)
  const [saveState, setSaveState] = useState('')
  const saveStateRef = useRef('')
  useEffect(() => { saveStateRef.current = saveState }, [saveState])
  const [showDiff, setShowDiff] = useState(false)
  const [mainNodes, setMainNodes] = useState<any[]>([])
  const saveTimer = useRef<number | null>(null)

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), Underline, TextStyle, Color, TextStyleExtra, BlockId],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    editable: false,
    onUpdate: ({ editor }) => {
      if (!editableRef.current || lastSentRef.current === null) return
      setSaveState('Salvando…')
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(async () => {
        saveTimer.current = null
        const blocks = docToBlocks(editor.getJSON())
        const serialized = JSON.stringify(blocks)
        if (serialized === lastSentRef.current) { setSaveState(''); return }
        try {
          await saveWorkspace(workspaceId!, blocks)
          lastSentRef.current = serialized
          setSaveState('Salvo')
        } catch { setSaveState('Erro ao salvar') }
      }, 1400)
    },
  })
  const editableRef = useRef(false)
  // último conteúdo carregado/gravado — evita autosave fantasma na abertura
  const lastSentRef = useRef<string | null>(null)

  async function load() {
    const { data } = await supabase.from('workspaces')
      .select('*, doc:documents!workspaces_document_id_fkey(id,title,project_id), creator:profiles!workspaces_created_by_fkey(*)')
      .eq('id', workspaceId!).maybeSingle()
    setLoading(false)
    if (!data) { setWs(null); return }
    setWs(data as any)
    const editable = data.status === 'active' &&
      (data.created_by === session?.user.id ||
        !!(await supabase.from('workspace_members').select('user_id')
          .eq('workspace_id', workspaceId!).eq('user_id', session!.user.id).maybeSingle()).data)
    editableRef.current = editable
    if (editor) {
      const content = (data.content ?? []).map((b: any) => ({ ...b.content, attrs: { ...(b.content?.attrs ?? {}), blockId: b.id } }))
      editor.commands.setContent({ type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] })
      lastSentRef.current = JSON.stringify(docToBlocks(editor.getJSON()))
      editor.setEditable(editable)
    }
  }
  useEffect(() => { if (editor) load() }, [workspaceId, editor])

  // fechar a aba com gravação pendente pede confirmação
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveTimer.current != null || saveStateRef.current === 'Salvando…' || saveStateRef.current === 'Erro ao salvar') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  if (loading) return <p className="muted">Carregando…</p>
  if (!ws) return <div className="card"><p>Versão de trabalho não encontrada ou sem acesso.</p></div>

  async function compare() {
    const { data } = await supabase.from('document_nodes').select('*')
      .eq('document_id', ws!.document_id).eq('status', 'active').order('position')
    setMainNodes(data ?? [])
    setShowDiff(true)
  }

  async function requestIntegration() {
    if (!confirm('Solicitar integração? As diferenças em relação ao texto principal virarão uma sugestão de alteração.')) return
    try {
      const csId = await requestWorkspaceIntegration(ws!.id)
      navigate(`/sugestoes/${csId}`)
    } catch (e: any) { alert(e.message) }
  }

  async function close() {
    if (!confirm('Encerrar esta versão de trabalho? O conteúdo fica preservado, somente leitura.')) return
    const { error } = await supabase.from('workspaces')
      .update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', ws!.id)
    if (error) alert(error.message); else load()
  }

  // diff workspace × principal
  const wsBlocks = editor ? docToBlocks(editor.getJSON()) : []
  const mainMap = new Map(mainNodes.map(n => [n.id, pmText(n.content)]))
  const wsMap = new Map(wsBlocks.map(b => [b.id, pmText(b.content)]))
  const diffRows: { change: string; before?: string; after?: string }[] = []
  if (showDiff) {
    for (const [id, t] of wsMap) {
      if (!mainMap.has(id)) diffRows.push({ change: 'Inserido', after: t })
      else if (mainMap.get(id) !== t) diffRows.push({ change: 'Modificado', before: mainMap.get(id), after: t })
    }
    for (const [id, t] of mainMap) if (!wsMap.has(id)) diffRows.push({ change: 'Removido', before: t })
  }

  const statusLabel: Record<string, string> = {
    active: 'Ativa', integration_requested: 'Integração solicitada', integrated: 'Integrada', closed: 'Encerrada',
  }

  return (
    <div>
      <div className="muted small">
        Documento principal: <Link to={`/documentos/${ws.document_id}`}>{ws.doc?.title}</Link>
      </div>
      <div className="row between">
        <h1>Versão de trabalho: {ws.name}</h1>
        <span className={`badge ${ws.status === 'active' ? 'ok' : ''}`}>{statusLabel[ws.status]}</span>
      </div>
      <div className="success-box no-print">
        Você está numa <strong>versão de trabalho</strong> — o texto principal não é afetado até a integração ser solicitada e aceita.
        {saveState && <span className="badge" style={{ marginLeft: 8 }}>{saveState}</span>}
      </div>
      <div className="row no-print" style={{ marginBottom: 10 }}>
        <button onClick={compare}>Comparar com texto principal</button>
        {ws.status === 'active' && <button className="primary" onClick={requestIntegration}>Solicitar integração</button>}
        {ws.status === 'active' && <button onClick={close}>Encerrar versão de trabalho</button>}
        {ws.change_set_id && <Link to={`/sugestoes/${ws.change_set_id}`}><button>Ver proposta de integração</button></Link>}
      </div>

      {showDiff && (
        <div className="card">
          <div className="row between">
            <h3>Diferenças em relação ao texto principal</h3>
            <button className="ghost small" onClick={() => setShowDiff(false)}>Fechar</button>
          </div>
          {diffRows.length === 0 && <p className="muted">Sem diferenças.</p>}
          {diffRows.map((r, i) => (
            <div key={i} style={{ marginBottom: 8 }}>
              <span className={`badge ${r.change === 'Removido' ? 'danger' : r.change === 'Inserido' ? 'ok' : 'warn'}`}>{r.change}</span>
              <div className="block-diff">
                <div>{r.before !== undefined && <div className="before">{r.before || '(vazio)'}</div>}</div>
                <div>{r.after !== undefined && <div className="after">{r.after || '(vazio)'}</div>}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editableRef.current && editor && <FormatBar editor={editor} />}
      <div className="doc-canvas">
        <div className="doc-column">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}
