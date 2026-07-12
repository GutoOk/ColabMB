import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ilikePattern } from '../lib/api'
import type { ProjectMember } from '../lib/types'
import { roleLabels, roleDescriptions } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from './Avatar'
import UserActions from './UserActions'

const ROLES = ['steward', 'editor', 'reviewer', 'collaborator', 'reader']

// Gerenciador de pessoas e papéis do projeto, reutilizável.
// Modo "live" (projectId): adiciona/remove/altera direto no banco.
// Modo "draft" (onDraftChange): coleta uma lista para usar na criação do projeto.
export default function MemberManager({ projectId, canManage = true, draft, onDraftChange }: {
  projectId?: string
  canManage?: boolean
  draft?: { userId: string; name: string; mb: string | null; role: string }[]
  onDraftChange?: (list: { userId: string; name: string; mb: string | null; role: string }[]) => void
}) {
  const { session } = useAuth()
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<{ id: string; display_name: string; mb_number: string | null }[]>([])
  const [role, setRole] = useState('collaborator')
  const [err, setErr] = useState('')

  const isDraft = !projectId

  async function load() {
    if (isDraft) return
    const { data } = await supabase.from('project_members')
      .select('*, profile:profiles!project_members_user_id_fkey(*)')
      .eq('project_id', projectId!).eq('status', 'active')
    setMembers((data as any) ?? [])
  }
  useEffect(() => { load() }, [projectId])

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); return }
    const t = setTimeout(async () => {
      const pat = ilikePattern(query.trim())
      const { data } = await supabase.from('profiles').select('id, display_name, mb_number')
        .or(`display_name.ilike.${pat},mb_number.ilike.${pat}`).limit(8)
      setMatches(data ?? [])
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  async function add(person: { id: string; display_name: string; mb_number: string | null }) {
    setErr('')
    if (isDraft) {
      if (draft!.some(d => d.userId === person.id)) return
      onDraftChange!([...draft!, { userId: person.id, name: person.display_name, mb: person.mb_number, role }])
    } else {
      const { error } = await supabase.from('project_members').insert({
        project_id: projectId!, user_id: person.id, role, invited_by: session!.user.id,
      })
      if (error) { setErr(error.message.includes('duplicate') ? 'Esta pessoa já participa do projeto.' : error.message); return }
      load()
    }
    setQuery(''); setMatches([])
  }
  async function changeRole(m: ProjectMember, newRole: string) {
    const { error } = await supabase.from('project_members').update({ role: newRole }).eq('id', m.id)
    if (error) alert(error.message); else load()
  }
  async function remove(m: ProjectMember) {
    if (!confirm('Remover participante? O histórico das contribuições é preservado.')) return
    const { error } = await supabase.from('project_members')
      .update({ status: 'removed', removed_at: new Date().toISOString() }).eq('id', m.id)
    if (error) alert(error.message); else load()
  }

  const RoleSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <select value={value} onChange={e => onChange(e.target.value)} style={{ width: 150 }} title={roleDescriptions[value]}>
      {ROLES.map(r => <option key={r} value={r} title={roleDescriptions[r]}>{roleLabels[r]}</option>)}
    </select>
  )

  return (
    <div>
      {!isDraft && members.map(m => (
        <div className="list-item" key={m.id}>
          <span className="row" title={roleDescriptions[m.role]}><Avatar profile={m.profile} /> {m.profile?.display_name ?? '(grupo)'}
            {m.profile?.mb_number && <span className="muted small">MB {m.profile.mb_number}</span>}
            <UserActions userId={m.user_id} name={m.profile?.display_name} /></span>
          <div className="row">
            {canManage ? <RoleSelect value={m.role} onChange={r => changeRole(m, r)} /> : <span className="badge" title={roleDescriptions[m.role]}>{roleLabels[m.role]}</span>}
            {canManage && <button className="small danger" title="Remover do projeto (o histórico é preservado)" onClick={() => remove(m)}>Remover</button>}
          </div>
        </div>
      ))}
      {isDraft && draft!.map((d, i) => (
        <div className="list-item" key={d.userId}>
          <span>{d.name} {d.mb && <span className="muted small">MB {d.mb}</span>}</span>
          <div className="row">
            <RoleSelect value={d.role} onChange={r => onDraftChange!(draft!.map((x, j) => j === i ? { ...x, role: r } : x))} />
            <button className="small danger" onClick={() => onDraftChange!(draft!.filter((_, j) => j !== i))}>Tirar</button>
          </div>
        </div>
      ))}
      {(canManage || isDraft) && (
        <div style={{ marginTop: 10 }}>
          <div className="row">
            <input placeholder="Buscar pessoa por nome ou MB…" value={query} onChange={e => setQuery(e.target.value)} style={{ maxWidth: 260 }}
              title="A pessoa precisa ter entrado no ColabMB ao menos uma vez para aparecer" />
            <RoleSelect value={role} onChange={setRole} />
          </div>
          {matches.map(p => (
            <div className="list-item" key={p.id}>
              <span>{p.display_name} {p.mb_number && <span className="muted small">MB {p.mb_number}</span>}</span>
              <button className="small primary" title={`Adicionar como ${roleLabels[role]}`} onClick={() => add(p)}>Adicionar</button>
            </div>
          ))}
          {query.trim().length >= 2 && matches.length === 0 && (
            <p className="muted small">Ninguém encontrado — a pessoa precisa ter entrado no ColabMB ao menos uma vez.</p>
          )}
          {err && <div className="error-box">{err}</div>}
          <p className="muted small" style={{ marginTop: 6 }}>Passe o mouse sobre um papel para ver o que ele permite. Os papéis valem para o projeto inteiro.</p>
        </div>
      )}
    </div>
  )
}
