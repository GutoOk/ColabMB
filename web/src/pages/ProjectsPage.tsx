import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'
import { projStatusLabel, visibilityLabels, fmtDate } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'

export default function ProjectsPage({ filter }: { filter: 'mine' | 'public' }) {
  const { session } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      let list: Project[] = []
      if (filter === 'public') {
        const { data } = await supabase.from('projects').select('*')
          .eq('visibility', 'internal_public').neq('status', 'archived')
          .order('updated_at', { ascending: false }).limit(100)
        list = data ?? []
      } else {
        // meus projetos: dono ou participante (RLS filtra o resto)
        const { data: memberOf } = await supabase.from('project_members')
          .select('project_id').eq('user_id', session!.user.id).eq('status', 'active')
        const ids = (memberOf ?? []).map(m => m.project_id)
        const { data } = await supabase.from('projects').select('*')
          .or(`owner_id.eq.${session!.user.id}${ids.length ? `,id.in.(${ids.join(',')})` : ''}`)
          .order('updated_at', { ascending: false })
        list = data ?? []
      }
      setProjects(list)
      setLoading(false)
    }
    load()
  }, [filter])

  return (
    <div>
      <div className="row between">
        <h1>{filter === 'public' ? 'Projetos públicos internos' : 'Meus projetos'}</h1>
        <Link to="/projetos/novo"><button className="primary">Criar projeto</button></Link>
      </div>
      {loading ? <p className="muted">Carregando…</p> : projects.length === 0 ? (
        <div className="card">
          <p className="muted">
            {filter === 'public' ? 'Nenhum projeto público interno ainda.' : 'Você ainda não participa de nenhum projeto.'}
          </p>
        </div>
      ) : (
        <div className="card">
          {projects.map(p => (
            <div className="list-item" key={p.id}>
              <div>
                <Link to={`/projetos/${p.id}`} style={{ fontWeight: 600 }}>{p.name}</Link>
                <div className="muted">{p.description}</div>
                {p.tags.length > 0 && <div className="row" style={{ marginTop: 4 }}>
                  {p.tags.map(t => <span className="badge" key={t}>{t}</span>)}
                </div>}
              </div>
              <div className="row">
                <span className="badge primary">{projStatusLabel(p.status, p.status_labels)}</span>
                <span className="badge">{visibilityLabels[p.visibility]}</span>
                {p.deadline && <span className="badge warn">Prazo: {fmtDate(p.deadline)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
