import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import { supabase } from '../lib/supabase'
import { saveDocument } from '../lib/api'
import { BlockId } from '../editor/BlockId'
import { TextStyleExtra } from '../editor/TextStyleExtra'
import { docToBlocks, pmText } from '../editor/blocks'
import { detectStructure } from '../editor/detectStructure'
import { useAuth } from '../auth/AuthContext'

// Importar texto existente: cole de qualquer lugar (Word, Google Docs, web, texto puro).
// Conteúdo formatado preserva títulos e listas automaticamente; texto puro passa pelo
// detector de estrutura. O resultado é editável antes de criar o documento.
export default function ImportModal({ projectId, onClose, onCreated }: {
  projectId: string
  onClose: () => void
  onCreated: (docId: string) => void
}) {
  const { session } = useAuth()
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [detected, setDetected] = useState(false)
  const autoRan = useRef(false)

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), Underline, TextStyle, Color, TextStyleExtra, BlockId],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    autofocus: true,
    onUpdate: ({ editor }) => {
      const json = editor.getJSON()
      const blocks = json.content ?? []
      // detecção automática na primeira colagem de texto sem formatação
      if (!autoRan.current && blocks.length >= 3 && !blocks.some((b: any) => b.type === 'heading')) {
        autoRan.current = true
        window.setTimeout(() => runDetect(), 60)
      }
    },
  })

  useEffect(() => () => editor?.destroy(), [editor])

  function runDetect() {
    if (!editor) return
    const structured = detectStructure(editor.getJSON())
    editor.commands.setContent(structured)
    setDetected(true)
  }

  function stats() {
    if (!editor) return { headings: 0, paragraphs: 0, lists: 0, words: 0 }
    const c = editor.getJSON().content ?? []
    return {
      headings: c.filter((b: any) => b.type === 'heading').length,
      paragraphs: c.filter((b: any) => b.type === 'paragraph' && pmText(b).trim()).length,
      lists: c.filter((b: any) => b.type === 'bulletList' || b.type === 'orderedList').length,
      words: editor.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length,
    }
  }

  function suggestedTitle(): string {
    if (title.trim()) return title.trim()
    const c = editor?.getJSON().content ?? []
    const h = c.find((b: any) => b.type === 'heading')
    const first = h ? pmText(h) : pmText(c[0] ?? {})
    return first.slice(0, 120).trim() || 'Documento importado'
  }

  async function doImport() {
    setErr('')
    if (!editor) return
    const blocks = docToBlocks(editor.getJSON()).filter(b => pmText(b.content).trim() || ['bulletList', 'orderedList'].includes(b.type))
    if (blocks.length === 0) { setErr('Cole ou digite o texto a importar.'); return }
    setBusy(true)
    try {
      const docTitle = suggestedTitle()
      const { data: d, error } = await supabase.from('documents').insert({
        project_id: projectId, title: docTitle, created_by: session!.user.id,
      }).select('id').single()
      if (error) throw new Error(error.message)
      await saveDocument(d!.id, blocks)
      onCreated(d!.id)
    } catch (e: any) {
      setErr(e.message.includes('row-level security') ? 'Você não tem permissão para criar documentos neste projeto.' : e.message)
    } finally { setBusy(false) }
  }

  const s = stats()

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal" style={{ width: 860 }} onClick={e => e.stopPropagation()}>
        <h3>Importar texto</h3>
        <p className="muted small">
          Cole o texto abaixo (de Word, Google Docs, páginas web ou texto puro). Formatação e títulos são preservados;
          texto sem formatação passa pelo <strong>detector de estrutura</strong>, que identifica títulos, capítulos e listas.
          Revise e ajuste antes de criar — o documento nasce pronto para construção colaborativa.
        </p>
        <label>Título do documento <span className="hint">(se vazio, usa o primeiro título do texto)</span></label>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder={suggestedTitle()} />
        <label>Conteúdo</label>
        <div className="doc-canvas" style={{ border: '1px solid var(--hairline-strong)', borderRadius: 8, minHeight: 280, maxHeight: '45vh', overflowY: 'auto', padding: '18px 24px' }}>
          <div style={{ ['--doc-size' as any]: '16px' }}>
            <EditorContent editor={editor} />
          </div>
        </div>
        <div className="row between" style={{ marginTop: 8 }}>
          <span className="muted small">
            {s.words} palavras · {s.headings} título(s) · {s.paragraphs} parágrafo(s) · {s.lists} lista(s)
            {detected && <span className="badge ok" style={{ marginLeft: 6 }}>estrutura detectada</span>}
          </span>
          <button className="small" onClick={runDetect} title="Identifica títulos, capítulos e listas em texto sem formatação">
            Detectar estrutura {detected ? 'novamente' : ''}
          </button>
        </div>
        {err && <div className="error-box">{err}</div>}
        <div className="row between" style={{ marginTop: 12 }}>
          <button onClick={onClose}>Cancelar</button>
          <button className="primary" disabled={busy || !editor} onClick={doImport}>
            {busy ? 'Importando…' : 'Criar documento com este texto'}
          </button>
        </div>
      </div>
    </div>
  )
}
