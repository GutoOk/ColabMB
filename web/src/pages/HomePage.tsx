import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Project, Activity } from '../lib/types'
import { fmtSmart, visibilityLabels } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from '../components/Avatar'
import { IconPencil, IconComment } from '../components/icons'

const activityLabels: Record<string, string> = {
  project_created: 'criou o projeto',
  document_created: 'criou um texto em',
  change_set_opened: 'sugeriu uma alteração em',
  change_set_integrated: 'integrou uma sugestão em',
  version_published: 'publicou uma versão em',
  decision_recorded: 'registrou uma decisão em',
  milestone_created: 'criou um marco em',
}

interface PubProject extends Project { stats?: { sug: number; com: number } }

export default function HomePage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [publics, setPublics] = useState<PubProject[]>([])
  const [projNames, setProjNames] = useState<Map<string, string>>(new Map())
  const [activity, setActivity] = useState<Activity[]>([])
  const carouselRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    async function load() {
      const { data: pubs } = await supabase.from('projects').select('*')
        .eq('visibility', 'internal_public').neq('status', 'archived')
        .order('updated_at', { ascending: false }).limit(16)
      const list = (pubs as PubProject[]) ?? []
      const ids = list.map(p => p.id)
      if (ids.length) {
        const [{ data: cs }, { data: th }] = await Promise.all([
          supabase.from('change_sets').select('project_id').in('project_id', ids)
            .in('status', ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict']),
          supabase.from('comment_threads').select('project_id').in('project_id', ids)
            .is('change_set_id', null).is('task_id', null).in('status', ['open', 'reopened']),
        ])
        const sug = new Map<string, number>(), com = new Map<string, number>()
        for (const r of cs ?? []) sug.set(r.project_id, (sug.get(r.project_id) ?? 0) + 1)
        for (const r of th ?? []) com.set(r.project_id, (com.get(r.project_id) ?? 0) + 1)
        for (const p of list) p.stats = { sug: sug.get(p.id) ?? 0, com: com.get(p.id) ?? 0 }
        // atividade da comunidade (projetos públicos)
        const { data: act } = await supabase.from('project_activity')
          .select('*, actor:profiles!project_activity_actor_id_fkey(*)')
          .in('project_id', ids).order('created_at', { ascending: false }).limit(20)
        setActivity((act as any) ?? [])
        setProjNames(new Map(list.map(p => [p.id, p.name])))
      }
      setPublics(list)
    }
    load()
  }, [])

  const allTags = useMemo(() => {
    const count = new Map<string, number>()
    for (const p of publics) for (const t of p.tags ?? []) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t)
  }, [publics])

  function scrollCarousel(dir: number) {
    carouselRef.current?.scrollBy({ left: dir * 640, behavior: 'smooth' })
  }

  return (
    <div>
      <h1>Olá, {profile?.display_name?.split(' ')[0] ?? 'associado'} — o que a comunidade está construindo</h1>
      <form className="hero-search" onSubmit={e => { e.preventDefault(); if (q.trim()) navigate(`/busca?q=${encodeURIComponent(q)}`) }}>
        <input placeholder="Buscar projetos, textos, sugestões, decisões…" value={q} onChange={e => setQ(e.target.value)} />
        <button className="primary" title="Buscar em tudo que você tem acesso">Buscar</button>
      </form>
      {allTags.length > 0 && (
        <div className="tag-cloud">
          {allTags.map(t => <button key={t} title={`Buscar projetos com a tag ${t}`} onClick={() => navigate(`/busca?q=${encodeURIComponent(t)}`)}>{t}</button>)}
        </div>
      )}

      <div className="row between" style={{ marginTop: 14 }}>
        <h2 style={{ margin: 0 }}>Projetos públicos da comunidade</h2>
        <Link to="/publicos" className="small" title="Lista completa de projetos públicos internos">ver todos</Link>
      </div>
      <div className="carousel-wrap" style={{ marginTop: 10 }}>
        {publics.length > 2 && <button className="carousel-nav prev" title="Anteriores" onClick={() => scrollCarousel(-1)}>←</button>}
        <div className="carousel" ref={carouselRef}>
          {publics.length === 0 && <p className="muted">Nenhum projeto público interno ainda. Crie o primeiro e marque a visibilidade como "Público interno".</p>}
          {publics.map(p => (
            <div className="proj-card" key={p.id}>
              <Link to={`/projetos/${p.id}`} className="name">{p.name}</Link>
              <div className="desc">{p.description || p.objective || '—'}</div>
              <div className="row between">
                <span className="mini-stats">
                  <span title="Sugestões pendentes"><IconPencil /> {p.stats?.sug ?? 0}</span>
                  <span title="Comentários em aberto"><IconComment /> {p.stats?.com ?? 0}</span>
                </span>
                <span className="row" style={{ gap: 4 }}>
                  {(p.tags ?? []).slice(0, 2).map(t => <span className="badge" key={t}>{t}</span>)}
                </span>
              </div>
            </div>
          ))}
        </div>
        {publics.length > 2 && <button className="carousel-nav next" title="Próximos" onClick={() => scrollCarousel(1)}>→</button>}
      </div>

      <h2>Atividade da comunidade</h2>
      <div className="card">
        {activity.length === 0 && <p className="muted">Sem atividade pública recente.</p>}
        {activity.map(a => (
          <div className="list-item" key={a.id}>
            <span className="row" style={{ gap: 8, minWidth: 0 }}>
              <Avatar profile={a.actor} />
              <span style={{ minWidth: 0 }}>
                <strong>{a.actor?.display_name ?? 'Alguém'}</strong>{' '}
                {activityLabels[a.event_type] ?? a.event_type.replace(/_/g, ' ')}{' '}
                <Link to={`/projetos/${a.project_id}`}>{projNames.get(a.project_id) ?? 'um projeto'}</Link>
                {a.payload?.title ? <em> — {String(a.payload.title).slice(0, 60)}</em> : null}
              </span>
            </span>
            <span className="muted small" style={{ flexShrink: 0 }}>{fmtSmart(a.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
