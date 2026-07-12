import { useState } from 'react'
import type { Editor } from '@tiptap/react'

// Barra de formatação profissional: estilos, B/I/U, cor, fonte, tamanho, listas, recuo
const COLORS = ['#1b1b19', '#b3261e', '#a05e03', '#1a7a44', '#2a5db0', '#6d4fc4']
const SIZES = ['14px', '16px', '19px', '22px', '26px', '32px']
const FAMILIES: { label: string; value: string }[] = [
  { label: 'Serifada', value: "'Source Serif 4', Georgia, serif" },
  { label: 'Sem serifa', value: "'Inter', system-ui, sans-serif" },
  { label: 'Mono', value: "'JetBrains Mono', monospace" },
]

export default function FormatBar({ editor }: { editor: Editor }) {
  const [colorOpen, setColorOpen] = useState(false)
  if (!editor) return null

  const style = editor.isActive('heading', { level: 1 }) ? 'h1'
    : editor.isActive('heading', { level: 2 }) ? 'h2'
    : editor.isActive('heading', { level: 3 }) ? 'h3'
    : editor.isActive('blockquote') ? 'quote'
    : 'p'

  function setStyle(v: string) {
    const chain = editor.chain().focus()
    if (v === 'p') chain.setParagraph().run()
    else if (v === 'quote') chain.setBlockquote().run()
    else chain.setHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run()
  }

  const curSize = editor.getAttributes('textStyle').fontSize ?? ''
  const curFamily = editor.getAttributes('textStyle').fontFamily ?? ''
  const curColor = editor.getAttributes('textStyle').color ?? ''

  return (
    <div className="fmt-bar no-print" role="toolbar" aria-label="Formatação">
      <select value={style} onChange={e => setStyle(e.target.value)} title="Estilo de parágrafo" style={{ minWidth: 118 }}>
        <option value="p">Corpo de texto</option>
        <option value="h1">Nível 1</option>
        <option value="h2">Nível 2</option>
        <option value="h3">Nível 3</option>
        <option value="quote">Citação</option>
      </select>
      <span className="sep" />
      <button className={editor.isActive('bold') ? 'on' : ''} title="Negrito (Ctrl+B)"
        onClick={() => editor.chain().focus().toggleBold().run()}><b>N</b></button>
      <button className={editor.isActive('italic') ? 'on' : ''} title="Itálico (Ctrl+I)"
        onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></button>
      <button className={editor.isActive('underline') ? 'on' : ''} title="Sublinhado (Ctrl+U)"
        onClick={() => editor.chain().focus().toggleUnderline().run()}><u>S</u></button>
      <span className="sep" />
      <span className="color-wrap">
        <button title="Cor do texto — clique para escolher" onClick={() => setColorOpen(!colorOpen)} style={{ padding: '3px 5px' }}>
          <span className="swatch" style={{ background: curColor || 'var(--ink)' }} />
        </button>
        {colorOpen && (
          <span className="color-pop" onMouseLeave={() => setColorOpen(false)}>
            {COLORS.map(c => (
              <button key={c} title={`Aplicar cor ${c}`} style={{ padding: '3px 4px' }}
                onClick={() => { editor.chain().focus().setColor(c).run(); setColorOpen(false) }}>
                <span className="swatch" style={{ background: c, outline: curColor === c ? `2px solid ${c}` : 'none', outlineOffset: 1 }} />
              </button>
            ))}
            <button className="quiet" title="Remover cor do texto"
              onClick={() => { editor.chain().focus().unsetColor().run(); setColorOpen(false) }}>✕</button>
          </span>
        )}
      </span>
      <span className="sep" />
      <select value={curFamily} onChange={e => e.target.value
        ? editor.chain().focus().setFontFamily(e.target.value).run()
        : editor.chain().focus().unsetFontFamily().run()} title="Fonte da seleção" style={{ minWidth: 92 }}>
        <option value="">Fonte padrão</option>
        {FAMILIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>
      <select value={curSize} onChange={e => e.target.value
        ? editor.chain().focus().setFontSize(e.target.value).run()
        : editor.chain().focus().unsetFontSize().run()} title="Tamanho da seleção" style={{ minWidth: 66 }}>
        <option value="">Tam.</option>
        {SIZES.map(s => <option key={s} value={s}>{s.replace('px', '')}</option>)}
      </select>
      <span className="sep" />
      <button className={editor.isActive('bulletList') ? 'on' : ''} title="Lista de tópicos"
        onClick={() => editor.chain().focus().toggleBulletList().run()}>•≡</button>
      <button className={editor.isActive('orderedList') ? 'on' : ''} title="Lista numerada"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}>1≡</button>
      <button title="Aumentar recuo" disabled={!editor.can().sinkListItem('listItem')}
        onClick={() => editor.chain().focus().sinkListItem('listItem').run()}>→|</button>
      <button title="Diminuir recuo" disabled={!editor.can().liftListItem('listItem')}
        onClick={() => editor.chain().focus().liftListItem('listItem').run()}>|←</button>
      <span className="sep" />
      <button title="Desfazer (Ctrl+Z)" onClick={() => editor.chain().focus().undo().run()}>↶</button>
      <button title="Refazer (Ctrl+Y)" onClick={() => editor.chain().focus().redo().run()}>↷</button>
    </div>
  )
}
