import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { searchAll } from '../lib/api'
import type { SearchResult } from '../lib/types'
import { fmtDate } from '../lib/labels'

const kindLabels: Record<string, string> = {
  project: 'Projeto', document: 'Documento', change_set: 'Sugestão',
  comment: 'Comentário', decision: 'Decisão', task: 'Tarefa', attachment: 'Anexo',
}

function linkFor(r: SearchResult): string {
  switch (r.kind) {
    case 'project': return `/projetos/${r.id}`
    case 'document': return `/documentos/${r.id}`
    case 'change_set': return `/sugestoes/${r.id}`
    case 'decision': return `/projetos/${r.project_id}?aba=Decis%C3%B5es`
    case 'task': return r.document_id ? `/documentos/${r.document_id}` : `/projetos/${r.project_id}`
    case 'comment': return r.document_id ? `/documentos/${r.document_id}` : `/projetos/${r.project_id}`
    case 'attachment': return `/projetos/${r.project_id}?aba=Anexos`
    default: return `/projetos/${r.project_id}`
  }
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setInput(q)
    if (!q.trim()) { setResults([]); return }
    setLoading(true)
    searchAll(q).then(setResults).catch(e => alert(e.message)).finally(() => setLoading(false))
  }, [q])

  const kind = params.get('tipo') ?? ''
  const project = params.get('projeto') ?? ''
  const from = params.get('de') ?? ''
  const to = params.get('ate') ?? ''
  const order = params.get('ordem') ?? 'relevance'
  const projects = Array.from(new Map(results.filter(r => r.project_id).map(r => [r.project_id, r.project_name || 'Projeto'])).entries())
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  const counts = results.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.kind]: (acc[r.kind] ?? 0) + 1 }), {})
  const filtered = results.filter(r => (!kind || r.kind === kind)
    && (!project || r.project_id === project)
    && (!from || r.created_at >= `${from}T00:00:00`)
    && (!to || r.created_at < `${to}T23:59:59.999`))
    .sort((a, b) => order === 'oldest'
      ? a.created_at.localeCompare(b.created_at)
      : order === 'newest' ? b.created_at.localeCompare(a.created_at)
      : (b.rank ?? 0) - (a.rank ?? 0) || b.created_at.localeCompare(a.created_at))

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next)
  }

  return (
    <div>
      <h1>Busca</h1>
      <p className="muted small">A busca respeita as permissões: projetos privados não aparecem para quem não tem acesso.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); const next = new URLSearchParams(params); next.set('q', input); setParams(next) }}>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Conteúdo, títulos, sugestões, decisões, tarefas…" style={{ maxWidth: 480 }} />
        <button className="primary">Buscar</button>
      </form>
      <div className="row search-filters">
        <select value={kind} onChange={e => setFilter('tipo', e.target.value)} style={{ width: 180 }}>
          <option value="">Todos os tipos</option>
          {Object.entries(kindLabels).map(([k, l]) => <option key={k} value={k}>{l}{counts[k] ? ` (${counts[k]})` : ''}</option>)}
        </select>
        <select value={project} onChange={e => setFilter('projeto', e.target.value)} style={{ width: 220 }}>
          <option value="">Todos os projetos</option>
          {projects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <label className="small muted">De <input type="date" value={from} onChange={e => setFilter('de', e.target.value)} /></label>
        <label className="small muted">Até <input type="date" value={to} onChange={e => setFilter('ate', e.target.value)} /></label>
        <select value={order} onChange={e => setFilter('ordem', e.target.value)} style={{ width: 150 }}>
          <option value="relevance">Relevância</option>
          <option value="newest">Mais recentes</option>
          <option value="oldest">Mais antigos</option>
        </select>
        {(kind || project || from || to || order !== 'relevance') && <button className="quiet small" onClick={() => setParams({ q })}>Limpar filtros</button>}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        {loading && <p className="muted">Buscando…</p>}
        {!loading && q && <p className="muted small">{filtered.length} resultado(s) exibido(s).</p>}
        {!loading && q && filtered.length === 0 && <p className="muted">Nenhum resultado para "{q}" com os filtros selecionados.</p>}
        {filtered.map(r => (
          <div className="list-item" key={`${r.kind}:${r.id}`}>
            <div>
              <span className="badge primary">{kindLabels[r.kind] ?? r.kind}</span>{' '}
              <Link to={linkFor(r)} style={{ fontWeight: 600 }}>{r.title}</Link>
              {r.snippet && <div className="muted small">{r.snippet}…</div>}
              {r.project_name && r.kind !== 'project' && <div className="muted small">Projeto: {r.project_name}</div>}
            </div>
            <span className="muted small">{fmtDate(r.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
