import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { createProject } from '../lib/api'
import { capabilityLevelLabels } from '../lib/labels'
import MemberManager from '../components/MemberManager'

// Wizard "Como este projeto vai funcionar?" (docs/project-contract.md §3)
const CAPABILITIES: { key: string; label: string; default: string }[] = [
  { key: 'comment', label: 'Comentar', default: 'collaborators' },
  { key: 'react', label: 'Reagir', default: 'collaborators' },
  { key: 'suggest', label: 'Sugerir alterações', default: 'collaborators' },
  { key: 'workspace', label: 'Criar versões de trabalho', default: 'editors' },
  { key: 'edit', label: 'Editar diretamente', default: 'editors' },
  { key: 'review', label: 'Revisar', default: 'reviewers' },
  { key: 'merge', label: 'Integrar contribuições', default: 'stewards' },
  { key: 'publish', label: 'Publicar versões oficiais', default: 'owner' },
  { key: 'manage_rules', label: 'Mudar regras do projeto', default: 'owner' },
  { key: 'invite', label: 'Convidar novas pessoas', default: 'stewards' },
]
const LEVELS = ['nobody', 'owner', 'stewards', 'editors', 'reviewers', 'collaborators', 'all_participants', 'all_associates']

// Prazo escolhido no <input type=date> vale até o FIM do dia, no fuso local
// (new Date('YYYY-MM-DD') seria meia-noite UTC = ~21h do dia anterior no Brasil)
const endOfDayISO = (d: string) => new Date(`${d}T23:59:59`).toISOString()

export default function NewProjectPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [objective, setObjective] = useState('')
  const [visibility, setVisibility] = useState('private')
  const [tags, setTags] = useState('')
  const [deadline, setDeadline] = useState('')

  const [matrix, setMatrix] = useState<Record<string, string>>(
    Object.fromEntries(CAPABILITIES.map(c => [c.key, c.default])))

  const [allowDirectEdit, setAllowDirectEdit] = useState(true)
  const [suggestionsOnly, setSuggestionsOnly] = useState(false)
  const [allowWorkspaces, setAllowWorkspaces] = useState(true)
  const [approvalRequired, setApprovalRequired] = useState(false)
  const [approvalsNeeded, setApprovalsNeeded] = useState(1)
  const [minDiscussionDays, setMinDiscussionDays] = useState('')
  const [suggestionsDeadline, setSuggestionsDeadline] = useState('')
  const [commentsDeadline, setCommentsDeadline] = useState('')

  const [guideText, setGuideText] = useState('')
  const [people, setPeople] = useState<{ userId: string; name: string; mb: string | null; role: string }[]>([])

  async function submit() {
    setErr(''); setBusy(true)
    try {
      const guide = guideText.trim()
        ? { type: 'doc', content: guideText.split(/\n\n+/).map(p => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })) }
        : null
      const pid = await createProject({
        name, description, objective, visibility,
        tags: tags.split(',').map(t => t.trim()).filter(Boolean),
        deadline: deadline || null,
        capability_matrix: matrix,
        allow_direct_edit: allowDirectEdit,
        suggestions_only: suggestionsOnly,
        allow_workspaces: allowWorkspaces,
        approval_required: approvalRequired,
        approvals_needed: approvalsNeeded,
        min_discussion_days: minDiscussionDays ? Number(minDiscussionDays) : null,
        suggestions_deadline: suggestionsDeadline ? endOfDayISO(suggestionsDeadline) : null,
        comments_deadline: commentsDeadline ? endOfDayISO(commentsDeadline) : null,
        guide,
      })
      if (people.length) {
        const uid = (await supabase.auth.getUser()).data.user!.id
        const { error: em } = await supabase.from('project_members').insert(
          people.map(p => ({ project_id: pid, user_id: p.userId, role: p.role, invited_by: uid })))
        if (em) alert(`O projeto foi criado, mas houve um erro ao adicionar participantes: ${em.message}. Adicione-os pela aba Participantes.`)
      }
      navigate(`/projetos/${pid}`)
    } catch (e: any) {
      setErr(e.message)
    } finally { setBusy(false) }
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <h1>Criar projeto</h1>
      <p className="muted">Como este projeto vai funcionar? Você define as regras — não há modelos prontos.</p>
      <div className="wizard-steps">{[1, 2, 3, 4].map(s => <span key={s} className={s <= step ? 'done' : ''} />)}</div>

      {step === 1 && (
        <div className="card">
          <h3>1 · Informações básicas e visibilidade</h3>
          <label>Nome do projeto *</label>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Reforma do Regimento dos SIGs" />
          <label>Descrição</label>
          <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Uma linha para as listagens" />
          <label>Objetivo</label>
          <textarea rows={2} value={objective} onChange={e => setObjective(e.target.value)} />
          <label>Visibilidade</label>
          <select value={visibility} onChange={e => setVisibility(e.target.value)}>
            <option value="private">Privado — apenas pessoas convidadas localizam e acessam</option>
            <option value="shared">Compartilhado — visível para pessoas e grupos escolhidos</option>
            <option value="internal_public">Público interno — todos os associados podem localizar e ler</option>
          </select>
          <div className="grid2">
            <div>
              <label>Tags <span className="hint">(separadas por vírgula)</span></label>
              <input value={tags} onChange={e => setTags(e.target.value)} placeholder="regimento, sigs" />
            </div>
            <div>
              <label>Prazo geral <span className="hint">(opcional)</span></label>
              <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
            </div>
          </div>
          <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="primary" disabled={!name.trim()} onClick={() => setStep(2)}>Avançar</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h3>2 · Pessoas e papéis</h3>
          <p className="muted small">Adicione quem vai participar e o papel de cada um (você é o dono). Passe o mouse sobre um papel para ver o que ele permite. Dá para adicionar mais pessoas depois.</p>
          <MemberManager draft={people} onDraftChange={setPeople} />
          <h3 style={{ marginTop: 18 }}>Quem pode fazer o quê</h3>
          <p className="muted small">Cada capacidade é definida separadamente. "Todos os associados" vale apenas em projetos públicos internos.</p>
          {CAPABILITIES.map(c => (
            <div className="row between" key={c.key} style={{ padding: '4px 0' }}>
              <span>{c.label}</span>
              <select style={{ width: 260 }} value={matrix[c.key]}
                onChange={e => setMatrix({ ...matrix, [c.key]: e.target.value })}
                disabled={c.key === 'manage_rules'}>
                {LEVELS.filter(l => (visibility === 'internal_public' || l !== 'all_associates'))
                  .map(l => <option key={l} value={l}>{capabilityLevelLabels[l]}</option>)}
              </select>
            </div>
          ))}
          <div className="row between" style={{ marginTop: 16 }}>
            <button onClick={() => setStep(1)}>Voltar</button>
            <button className="primary" onClick={() => setStep(3)}>Avançar</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h3>3 · Regras de funcionamento <span className="muted small">(todas opcionais)</span></h3>
          <label className="row" style={{ fontWeight: 400 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={allowDirectEdit} onChange={e => setAllowDirectEdit(e.target.checked)} />
            Permitir edição direta do texto principal
          </label>
          <label className="row" style={{ fontWeight: 400 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={suggestionsOnly} onChange={e => setSuggestionsOnly(e.target.checked)} />
            Mudanças apenas por sugestão (documentos nascem em modo sugestão)
          </label>
          <label className="row" style={{ fontWeight: 400 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={allowWorkspaces} onChange={e => setAllowWorkspaces(e.target.checked)} />
            Permitir versões de trabalho
          </label>
          <label className="row" style={{ fontWeight: 400 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={approvalRequired} onChange={e => setApprovalRequired(e.target.checked)} />
            Exigir aprovação de revisores antes de integrar sugestões
          </label>
          {approvalRequired && (
            <div>
              <label>Número de revisores necessários</label>
              <input type="number" min={1} value={approvalsNeeded} onChange={e => setApprovalsNeeded(Number(e.target.value))} style={{ width: 120 }} />
            </div>
          )}
          <div className="grid2">
            <div>
              <label>Prazo mínimo de discussão <span className="hint">(dias)</span></label>
              <input type="number" min={0} value={minDiscussionDays} onChange={e => setMinDiscussionDays(e.target.value)} placeholder="sem mínimo" />
            </div>
            <div>
              <label>Data final para sugestões</label>
              <input type="date" value={suggestionsDeadline} onChange={e => setSuggestionsDeadline(e.target.value)} />
            </div>
          </div>
          <label>Data final para comentários</label>
          <input type="date" value={commentsDeadline} onChange={e => setCommentsDeadline(e.target.value)} style={{ maxWidth: 260 }} />
          <div className="row between" style={{ marginTop: 16 }}>
            <button onClick={() => setStep(2)}>Voltar</button>
            <button className="primary" onClick={() => setStep(4)}>Avançar</button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="card">
          <h3>4 · Guia do Projeto <span className="muted small">(opcional)</span></h3>
          <p className="muted small">
            Orientações em linguagem humana: objetivo, como colaborar, estilo esperado, como justificar sugestões,
            o que está fora do escopo, como conflitos serão tratados e quem decide. O sistema exibe o guia, mas quem o aplica são as pessoas.
          </p>
          <textarea rows={8} value={guideText} onChange={e => setGuideText(e.target.value)}
            placeholder={'Ex.: Ao sugerir alteração em artigo normativo, explique o impacto e indique eventual conflito com outro artigo.'} />
          {err && <div className="error-box">{err}</div>}
          <div className="row between" style={{ marginTop: 16 }}>
            <button onClick={() => setStep(3)}>Voltar</button>
            <button className="primary" disabled={busy} onClick={submit}>{busy ? 'Criando…' : 'Criar projeto'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
