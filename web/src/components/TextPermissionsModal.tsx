import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import MemberManager from './MemberManager'

// Permissões próprias do texto: só podem RESTRINGIR além do projeto (docs/permissions.md §6).
const VIEW_LEVELS: [string, string][] = [
  ['', 'Herdar do projeto'],
  ['all_participants', 'Todos os participantes'],
  ['collaborators', 'Colaboradores (e acima)'],
  ['reviewers', 'Revisores (e responsáveis)'],
  ['editors', 'Editores (e acima)'],
  ['stewards', 'Dono e responsáveis'],
  ['owner', 'Apenas o dono'],
]
const CAP_LEVELS: [string, string][] = [
  ['', 'Herdar do projeto'],
  ['all_participants', 'Todos os participantes'],
  ['collaborators', 'Colaboradores (e acima)'],
  ['reviewers', 'Revisores (e responsáveis)'],
  ['editors', 'Editores (e acima)'],
  ['stewards', 'Dono e responsáveis'],
  ['owner', 'Apenas o dono'],
  ['nobody', 'Ninguém'],
]

export default function TextPermissionsModal({ documentId, projectId, canManageMembers, onClose, onSaved }: {
  documentId: string; projectId?: string; canManageMembers?: boolean; onClose: () => void; onSaved: () => void
}) {
  const [rules, setRules] = useState<any>({})
  const [view, setView] = useState('')
  const [comment, setComment] = useState('')
  const [suggest, setSuggest] = useState('')
  const [edit, setEdit] = useState('')
  const [deadline, setDeadline] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('documents').select('rules, deadline').eq('id', documentId).maybeSingle().then(({ data }) => {
      const r = data?.rules ?? {}
      setRules(r)
      setView(r.restrict_view_to ?? '')
      setComment(r.caps?.comment ?? '')
      setSuggest(r.caps?.suggest ?? '')
      setEdit(r.caps?.edit ?? '')
      setDeadline((data as any)?.deadline ?? '')
    })
  }, [documentId])

  async function save() {
    setBusy(true)
    const caps: any = {}
    if (comment) caps.comment = comment
    if (suggest) caps.suggest = suggest
    if (edit) caps.edit = edit
    const next = { ...rules }
    if (view) next.restrict_view_to = view; else delete next.restrict_view_to
    if (Object.keys(caps).length) next.caps = caps; else delete next.caps
    const { error } = await supabase.from('documents').update({ rules: next, deadline: deadline || null, updated_at: new Date().toISOString() }).eq('id', documentId)
    setBusy(false)
    if (error) alert(error.message); else { onSaved(); onClose() }
  }

  const Row = ({ label, value, onChange, options, hint }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; hint: string }) => (
    <div className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--hairline)' }}>
      <div><div style={{ fontWeight: 600, fontSize: '.88rem' }}>{label}</div><div className="muted small">{hint}</div></div>
      <select value={value} onChange={e => onChange(e.target.value)} style={{ width: 230 }}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal" style={{ width: 560 }} onClick={e => e.stopPropagation()}>
        <h3>Configurações deste texto</h3>
        <p className="muted small">As regras do texto só podem <strong>restringir</strong> além do projeto — nunca ampliar. "Herdar do projeto" usa a regra geral.</p>
        <div className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--hairline)' }}>
          <div><div style={{ fontWeight: 600, fontSize: '.88rem' }}>Prazo do texto</div><div className="muted small">Aparece no calendário (opcional)</div></div>
          <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} style={{ width: 170 }} />
        </div>
        <Row label="Quem pode ver" value={view} onChange={setView} options={VIEW_LEVELS} hint="Visualizar este texto" />
        <Row label="Quem pode comentar" value={comment} onChange={setComment} options={CAP_LEVELS} hint="Criar comentários" />
        <Row label="Quem pode sugerir" value={suggest} onChange={setSuggest} options={CAP_LEVELS} hint="Propor alterações" />
        <Row label="Quem pode editar" value={edit} onChange={setEdit} options={CAP_LEVELS} hint="Edição direta do texto" />
        {projectId && (
          <div style={{ marginTop: 16 }}>
            <h3 style={{ marginBottom: 2 }}>Pessoas e papéis do projeto</h3>
            <p className="muted small">Papéis valem para o projeto inteiro. As restrições acima limitam o que cada papel pode fazer <em>neste texto</em>.</p>
            <MemberManager projectId={projectId} canManage={!!canManageMembers} />
          </div>
        )}
        <div className="row between" style={{ marginTop: 14 }}>
          <button onClick={onClose}>Cancelar</button>
          <button className="primary" disabled={busy} onClick={save}>Salvar permissões</button>
        </div>
      </div>
    </div>
  )
}
