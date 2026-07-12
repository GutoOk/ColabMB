import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getPublicVersion } from '../lib/api'
import { pmText } from '../editor/blocks'
import { fmtDate } from '../lib/labels'

// Publicação externa controlada: SOMENTE o conteúdo da versão marcada — sem login,
// sem discussões, sem histórico (docs/permissions.md §3).
export default function PublicVersionPage() {
  const { slug } = useParams()
  const [data, setData] = useState<any | undefined>(undefined)

  useEffect(() => {
    getPublicVersion(slug!).then(setData).catch(() => setData(null))
  }, [slug])

  if (data === undefined) return <div className="public-page"><p className="muted">Carregando…</p></div>
  if (data === null) return (
    <div className="public-page">
      <h1>Documento não disponível</h1>
      <p className="muted">Este endereço não corresponde a uma versão publicada externamente.</p>
    </div>
  )

  return (
    <div className="public-page">
      <p className="muted small" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>
        Mensa Brasil · versão {data.version_label} · publicada em {fmtDate(data.published_at)}
      </p>
      <h1 style={{ fontFamily: 'var(--doc-serif)', fontSize: '2rem' }}>{data.title}</h1>
      {data.summary && <p className="muted">{data.summary}</p>}
      <hr style={{ border: 'none', borderTop: '1px solid var(--hairline)', margin: '20px 0' }} />
      <div className="doc-body">
        {(data.content ?? []).map((n: any) => {
          const t = pmText(n.content)
          if (n.node_type === 'heading') {
            const lvl = n.content?.attrs?.level ?? 1
            return lvl === 1 ? <h1 key={n.id} style={{ fontSize: '1.8em', fontFamily: 'inherit' }}>{t}</h1>
              : lvl === 2 ? <h2 key={n.id} style={{ fontSize: '1.4em', fontFamily: 'inherit' }}>{t}</h2>
              : <h3 key={n.id} style={{ fontSize: '1.15em', fontFamily: 'inherit' }}>{t}</h3>
          }
          if (n.node_type === 'blockquote') return <blockquote key={n.id} style={{ borderLeft: '2.5px solid var(--hairline-strong)', margin: '0.8em 0', paddingLeft: '1.1em', fontStyle: 'italic', color: 'var(--ink-soft)' }}>{t}</blockquote>
          return <p key={n.id}>{t}</p>
        })}
      </div>
    </div>
  )
}
