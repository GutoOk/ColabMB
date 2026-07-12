import type { DocNode } from '../lib/types'

// Conversões entre linhas de document_nodes e o doc Tiptap/ProseMirror

export function nodesToDoc(nodes: DocNode[]): any {
  const content = [...nodes]
    .sort((a, b) => a.position - b.position)
    .map(n => ({ ...n.content, attrs: { ...(n.content?.attrs ?? {}), blockId: n.id, protection: n.protection } }))
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

export function docToBlocks(doc: any): { id: string; type: string; content: any }[] {
  const out: { id: string; type: string; content: any }[] = []
  for (const node of doc?.content ?? []) {
    const id = node?.attrs?.blockId
    if (!id) continue
    out.push({ id, type: node.type, content: node })
  }
  return out
}

export function pmText(node: any): string {
  if (!node) return ''
  if (typeof node.text === 'string') return node.text
  return (node.content ?? []).map(pmText).join('')
}

// Tamanho do conteúdo de um bloco em offsets ProseMirror (texto = comprimento; folha não-texto = 1)
export function pmNodeSize(node: any): number {
  return (node?.content ?? []).reduce((s: number, c: any) => s + (typeof c.text === 'string' ? c.text.length : 1), 0)
}

// Texto de um intervalo [start,end) em offsets ProseMirror (hardBreak vira espaço)
export function pmTextRange(node: any, start: number, end: number): string {
  let pos = 0, out = ''
  for (const c of node?.content ?? []) {
    const size = typeof c.text === 'string' ? c.text.length : 1
    const from = pos, to = pos + size
    pos = to
    if (to <= start || from >= end) continue
    if (typeof c.text === 'string') out += c.text.slice(Math.max(0, start - from), Math.min(size, end - from))
    else out += ' '
  }
  return out
}

// Substitui o intervalo [start,end) do bloco por `replacement` PRESERVANDO a formatação
// (marks) do restante do parágrafo; o texto novo herda as marks do ponto de inserção.
export function pmSplice(node: any, start: number, end: number, replacement: string): any {
  const children: any[] = node?.content ?? []
  const out: any[] = []
  let pos = 0
  let inserted = false
  let marksAtStart: any[] | undefined
  const pushReplacement = () => {
    inserted = true
    if (replacement) {
      const t: any = { type: 'text', text: replacement }
      if (marksAtStart?.length) t.marks = marksAtStart
      out.push(t)
    }
  }
  for (const child of children) {
    const size = typeof child.text === 'string' ? child.text.length : 1
    const from = pos, to = pos + size
    pos = to
    if (to <= start) {
      out.push(child)
      if (to === start && typeof child.text === 'string') marksAtStart = child.marks
      continue
    }
    if (from >= end) {
      if (!inserted) pushReplacement()
      out.push(child)
      continue
    }
    // filho intersecta o intervalo substituído
    if (typeof child.text === 'string') {
      const prefix = child.text.slice(0, Math.max(0, start - from))
      const suffix = child.text.slice(Math.min(size, end - from))
      if (from <= start) marksAtStart = child.marks
      if (prefix) out.push({ ...child, text: prefix })
      if (!inserted) pushReplacement()
      if (suffix) out.push({ ...child, text: suffix })
    } else if (!inserted && from >= start) {
      pushReplacement()
    }
  }
  if (!inserted) pushReplacement()
  const res: any = { type: node?.type ?? 'paragraph', content: out }
  if (node?.attrs) res.attrs = { ...node.attrs }
  return res
}

export function textToPmBlocks(text: string, type: string = 'paragraph'): any[] {
  return text.split(/\n\n+/).filter(Boolean).map(p => ({
    type,
    content: [{ type: 'text', text: p }],
  }))
}

export function textToPmNode(text: string, base?: any): any {
  const t = (base?.type && base.type !== 'horizontalRule') ? base.type : 'paragraph'
  const node: any = { type: t, content: text ? [{ type: 'text', text }] : [] }
  if (base?.attrs) node.attrs = { ...base.attrs }
  return node
}

// Rótulos amigáveis para o painel de estrutura
export function outlineOf(doc: any): { id: string; text: string; level: number }[] {
  const items: { id: string; text: string; level: number }[] = []
  for (const node of doc?.content ?? []) {
    if (node.type === 'heading') {
      items.push({ id: node.attrs?.blockId, text: pmText(node) || '(sem título)', level: node.attrs?.level ?? 1 })
    }
  }
  return items
}
