import { pmText } from './blocks'

// Detecção de estrutura em texto colado sem formatação:
// identifica títulos (capítulos, seções, linhas numeradas, CAIXA ALTA, linhas curtas),
// listas de tópicos e listas numeradas. Conteúdo já estruturado (colado de Word/Docs/web)
// chega com headings próprios e passa por aqui sem alterações indevidas.

const text = (s: string) => ({ type: 'text', text: s })
const para = (s: string) => ({ type: 'paragraph', content: s ? [text(s)] : [] })
const heading = (s: string, level: number) => ({ type: 'heading', attrs: { level }, content: [text(s)] })
const listItem = (s: string) => ({ type: 'listItem', content: [para(s)] })

export function detectStructure(doc: any): any {
  // 1) separa parágrafos com quebras de linha (hardBreak) em blocos individuais
  const lines: any[] = []
  for (const node of doc?.content ?? []) {
    if (node.type === 'paragraph' && (node.content ?? []).some((c: any) => c.type === 'hardBreak')) {
      let cur: any[] = []
      const flush = () => { lines.push({ type: 'paragraph', content: cur }); cur = [] }
      for (const c of node.content) {
        if (c.type === 'hardBreak') flush()
        else cur.push(c)
      }
      flush()
    } else {
      lines.push(node)
    }
  }

  const hasHeadings = lines.some(n => n.type === 'heading')

  // 2) varredura com buffers de lista
  const out: any[] = []
  let bullets: string[] = []
  let ordered: string[] = []

  const flushBullets = () => {
    if (bullets.length) out.push({ type: 'bulletList', content: bullets.map(listItem) })
    bullets = []
  }
  const flushOrdered = () => {
    if (ordered.length >= 2) {
      out.push({ type: 'orderedList', content: ordered.map(t => listItem(t.replace(/^\d{1,3}[.)]\s+/, ''))) })
    } else {
      // sequência de 1 item: trata pelas regras de título/parágrafo
      for (const t of ordered) out.push(classifyLine(t, null, hasHeadings))
    }
    ordered = []
  }

  for (let i = 0; i < lines.length; i++) {
    const node = lines[i]
    if (node.type !== 'paragraph') {
      flushBullets(); flushOrdered()
      out.push(node)
      continue
    }
    const t = pmText(node).replace(/\s+/g, ' ').trim()
    if (!t) { flushBullets(); flushOrdered(); continue }  // descarta linhas vazias

    const bullet = t.match(/^[-•*·–]\s+(.+)/)
    if (bullet) { flushOrdered(); bullets.push(bullet[1]); continue }
    flushBullets()

    // lista numerada: sequência 1., 2., 3. …
    const num = t.match(/^(\d{1,3})[.)]\s+.+/)
    if (num) {
      const expected = ordered.length === 0 ? 1 : ordered.length + 1
      if (Number(num[1]) === expected && t.length <= 300) { ordered.push(t); continue }
    }
    flushOrdered()

    const next = lines.slice(i + 1).map(n => pmText(n).trim()).find(s => s.length > 0) ?? null
    out.push(classifyLine(t, next, hasHeadings, node))
  }
  flushBullets(); flushOrdered()

  return { type: 'doc', content: out.length ? out : [para('')] }
}

function classifyLine(t: string, next: string | null, hasHeadings: boolean, original?: any): any {
  const shortNoPunct = t.length <= 80 && !/[.,;:!?…]$/.test(t)
  const words = t.split(/\s+/).length

  // "Capítulo II", "Parte I", "Seção 3", "Título IV", "Anexo A"
  if (/^(cap[íi]tulo|parte|livro|t[íi]tulo|se[çc][ãa]o|anexo)\b/i.test(t) && shortNoPunct && words <= 8) {
    return heading(t, 1)
  }
  // CAIXA ALTA
  if (t.length >= 3 && t.length <= 90 && t === t.toUpperCase() && /[A-ZÀ-Ü]{3}/.test(t)) {
    return heading(t, t.length <= 40 ? 1 : 2)
  }
  // numeração hierárquica: "1 Introdução", "2.1 Objetivos", "3.2.1 Detalhe"
  const numbered = t.match(/^(\d+(?:\.\d+){0,2})[.)]?\s+\S/)
  if (numbered && shortNoPunct && !hasHeadings) {
    return heading(t, Math.min(3, numbered[1].split('.').length))
  }
  // linha curta sem pontuação final, seguida de parágrafo longo (só quando a fonte não trouxe títulos)
  // nunca em padrões jurídicos (Art., §, inciso, alínea)
  if (!hasHeadings && shortNoPunct && words <= 8
    && !/^(art\.?|§|par[áa]grafo|inciso|al[íi]nea)\b/i.test(t)
    && next !== null && next.length > 100) {
    return heading(t, 2)
  }
  return original ?? para(t)
}
