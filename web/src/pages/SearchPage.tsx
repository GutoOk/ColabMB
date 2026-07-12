import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { searchAll } from '../lib/api'
import type { SearchResult } from '../lib/types'
import { fmtDate } from '../lib/labels'

const kindLabels: Record<string, string> = {
  project: 'Projeto', document: 'Documento', change_set: 'Sugestão',
  comment: 'Comentário', decision: 'Decisão', task: 'Tarefa',
}

function linkFor(r: SearchResult): string {
  switch (r.kind) {
    case 'project': return `/projetos/${r.id}`
    case 'document': return `/documentos/${r.id}`
    case 'change_set': return `/sugestoes/${r.id}`
    case 'decision': return `/projetos/${r.project_id}?aba=Decis%C3%B5es`
    case 'task': return r.document_id ? `/documentos/${r.document_id}` : `/projetos/${r.project_id}`
    case 'comment': return r.document_id ? `/documentos/${r.document_id}` : `/projetos/${r.project_id}`
    default: return `/projetos/${r.project_id}`
  }
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<SearchResult[]>([])
  const [kind, setKind] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setInput(q)
    if (!q.trim()) { setResults([]); return }
    setLoading(true)
    searchAll(q).then(setResults).catch(e => alert(e.message)).finally(() => setLoading(false))
  }, [q])

  const filtered = kind ? results.filter(r => r.kind === kind) : results

  return (
    <div>
      <h1>Busca</h1>
      <p className="muted small">A busca respeita as permissões: projetos privados não aparecem para quem não tem acesso.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); setParams({ q: input }) }}>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Conteúdo, títulos, sugestões, decisões, tarefas…" style={{ maxWidth: 480 }} />
        <select value={kind} onChange={e => setKind(e.target.value)} style={{ width: 160 }}>
          <option value="">Todos os tipos</option>
          {Object.entries(kindLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="primary">Buscar</button>
      </form>
      <div className="card" style={{ marginTop: 14 }}>
        {loading && <p className="muted">Buscando…</p>}
        {!loading && q && filtered.length === 0 && <p className="muted">Nenhum resultado para "{q}".</p>}
        {filtered.map(r => (
          <div className="list-item" key={`${r.kind}:${r.id}`}>
            <div>
              <span className="badge primary">{kindLabels[r.kind] ?? r.kind}</span>{' '}
              <Link to={linkFor(r)} style={{ fontWeight: 600 }}>{r.title}</Link>
              {r.snippet && <div className="muted small">{r.snippet}…</div>}
            </div>
            <span className="muted small">{fmtDate(r.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
