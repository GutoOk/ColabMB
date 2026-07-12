import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import ImportModal from '../components/ImportModal'
import MemberManager from '../components/MemberManager'
import { supabase } from '../lib/supabase'
import type { Project, ProjectSettings, Doc, ChangeSet, Decision, Activity, Workspace, ProjectRole } from '../lib/types'
import {
  projStatusLabel, docStatusLabel, visibilityLabels, roleLabels, changeSetStatusLabels,
  fmtDate, fmtDateTime, capabilityLevelLabels,
} from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import FollowButton from '../components/FollowButton'
import Avatar from '../components/Avatar'
import UserActions from '../components/UserActions'
import AttachmentsTab from '../components/AttachmentsTab'
import { IconPencil, IconComment, IconCheck } from '../components/icons'

const TABS = ['Documentos', 'Sugestões', 'Anexos', 'Versões de trabalho', 'Guia', 'Participantes', 'Decisões', 'Atividade', 'Regras'] as const

interface ProjectStats { docs: number; people: number; suggestions: number; tasks: number; comments: number }

export default function ProjectPage() {
  const { projectId } = useParams()
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get('aba') || 'Documentos'
  const [project, setProject] = useState<Project | null>(null)
  const [settings, setSettings] = useState<ProjectSettings | null>(null)
  const [myRole, setMyRole] = useState<ProjectRole | null>(null)
  const [stats, setStats] = useState<ProjectStats>({ docs: 0, people: 0, suggestions: 0, tasks: 0, comments: 0 })
  const [notFound, setNotFound] = useState(false)

  async function load() {
    const { data: p } = await supabase.from('projects').select('*').eq('id', projectId!).maybeSingle()
    if (!p) { setNotFound(true); return }
    setProject(p)
    const { data: s } = await supabase.from('project_settings').select('*').eq('project_id', projectId!).maybeSingle()
    setSettings(s)
    if (p.owner_id === session?.user.id) setMyRole('owner')
    else {
      const { data: m } = await supabase.from('project_members').select('role')
        .eq('project_id', projectId!).eq('user_id', session!.user.id).eq('status', 'active').maybeSingle()
      setMyRole((m?.role as ProjectRole) ?? null)
    }
    const [d, mb, cs, tk, th] = await Promise.all([
      supabase.from('documents').select('id', { count: 'exact', head: true }).eq('project_id', projectId!).eq('is_guide', false),
      supabase.from('project_members').select('id', { count: 'exact', head: true }).eq('project_id', projectId!).eq('status', 'active'),
      supabase.from('change_sets').select('id', { count: 'exact', head: true }).eq('project_id', projectId!)
        .in('status', ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict']),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('project_id', projectId!).in('status', ['open', 'in_progress']),
      supabase.from('comment_threads').select('id', { count: 'exact', head: true }).eq('project_id', projectId!)
        .is('change_set_id', null).is('task_id', null).in('status', ['open', 'reopened']),
    ])
    setStats({ docs: d.count ?? 0, people: (mb.count ?? 0) + 1, suggestions: cs.count ?? 0, tasks: tk.count ?? 0, comments: th.count ?? 0 })
  }
  useEffect(() => { load() }, [projectId])

  if (notFound) return <div className="card"><p>Projeto não encontrado ou sem acesso.</p></div>
  if (!project) return <p className="muted">Carregando…</p>

  const isSteward = myRole === 'owner' || myRole === 'steward'

  return (
    <div>
      <div className="row between">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontFamily: 'var(--doc-serif)', fontSize: '1.6rem' }}>{project.name}</h1>
          <div className="row">
            <span className="badge primary">{projStatusLabel(project.status, project.status_labels)}</span>
            <span className="badge">{visibilityLabels[project.visibility]}</span>
            {myRole && <span className="badge ok" title="Seu papel neste projeto">{roleLabels[myRole]}</span>}
            {project.deadline && <span className="badge warn" title="Prazo geral do projeto">Prazo: {fmtDate(project.deadline)}</span>}
          </div>
        </div>
        <div className="row" style={{ flexShrink: 0 }}>
          <span className="head-stats">
            <span className="stat" title={`${stats.people} participante(s)`}>👤 {stats.people}</span>
            <span className="stat sug" title={`${stats.suggestions} sugestão(ões) pendente(s)`}><IconPencil /> {stats.suggestions}</span>
            <span className="stat com" title={`${stats.comments} comentário(s) em aberto`}><IconComment /> {stats.comments}</span>
            <span className="stat" title={`${stats.tasks} tarefa(s) ativa(s)`}><IconCheck /> {stats.tasks}</span>
          </span>
          <FollowButton subjectType="project" subjectId={project.id} projectId={project.id} />
        </div>
      </div>
      {project.objective && <p className="muted" style={{ maxWidth: '70ch' }}>{project.objective}</p>}

      <div className="tabs">
        {TABS.map(t => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setParams({ aba: t })}>{t}</button>
        ))}
      </div>

      {tab === 'Documentos' && <DocumentsTab projectId={project.id}
        canCreate={!!myRole && ['owner', 'steward', 'editor'].includes(myRole)} canDescribe={isSteward} />}
      {tab === 'Sugestões' && <ChangeSetsTab projectId={project.id} />}
      {tab === 'Anexos' && <AttachmentsTab projectId={project.id} canManage={isSteward} />}
      {tab === 'Versões de trabalho' && <WorkspacesTab projectId={project.id} />}
      {tab === 'Guia' && <GuideTab projectId={project.id} canEdit={isSteward} />}
      {tab === 'Participantes' && <MembersTab projectId={project.id} isSteward={isSteward} />}
      {tab === 'Decisões' && <DecisionsTab projectId={project.id} />}
      {tab === 'Atividade' && <ActivityTab projectId={project.id} />}
      {tab === 'Regras' && <RulesTab project={project} settings={settings} isOwner={myRole === 'owner'} onChanged={load} />}
    </div>
  )
}

function DocumentsTab({ projectId, canCreate, canDescribe }: { projectId: string; canCreate: boolean; canDescribe: boolean }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [docs, setDocs] = useState<(Doc & { description?: string; deadline?: string | null })[]>([])
  const [counts, setCounts] = useState<Map<string, { sug: number; task: number; com: number }>>(new Map())
  const [title, setTitle] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [editingDesc, setEditingDesc] = useState<string | null>(null)
  const [descDraft, setDescDraft] = useState('')

  async function load() {
    const { data } = await supabase.from('documents').select('*')
      .eq('project_id', projectId).eq('is_guide', false).order('created_at')
    setDocs((data as any) ?? [])
    const [{ data: cs }, { data: tk }, { data: th }] = await Promise.all([
      supabase.from('change_sets').select('document_id').eq('project_id', projectId)
        .in('status', ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict']),
      supabase.from('tasks').select('document_id').eq('project_id', projectId).in('status', ['open', 'in_progress']),
      supabase.from('comment_threads').select('document_id').eq('project_id', projectId)
        .is('change_set_id', null).is('task_id', null).in('status', ['open', 'reopened']),
    ])
    const m = new Map<string, { sug: number; task: number; com: number }>()
    const bump = (id: string | null, k: 'sug' | 'task' | 'com') => {
      if (!id) return
      const c = m.get(id) ?? { sug: 0, task: 0, com: 0 }; c[k]++; m.set(id, c)
    }
    for (const r of cs ?? []) bump(r.document_id, 'sug')
    for (const r of tk ?? []) bump(r.document_id, 'task')
    for (const r of th ?? []) bump(r.document_id, 'com')
    setCounts(m)
  }
  useEffect(() => { load() }, [projectId])

  async function create() {
    if (!title.trim()) return
    const { error } = await supabase.from('documents').insert({
      project_id: projectId, title: title.trim(), created_by: session!.user.id,
    })
    if (error) { alert(error.message); return }
    setTitle(''); load()
  }
  async function saveDesc(docId: string) {
    const { error } = await supabase.from('documents')
      .update({ description: descDraft.trim(), updated_at: new Date().toISOString() }).eq('id', docId)
    if (error) alert(error.message.includes('row-level security') ? 'Só dono e responsáveis editam a descrição.' : error.message)
    setEditingDesc(null); load()
  }

  return (
    <div>
      {docs.length === 0 && <div className="card"><p className="muted">Nenhum texto ainda. Textos começam em branco — não há modelos prontos.</p></div>}
      <div className="doc-cards">
        {docs.map(d => {
          const c = counts.get(d.id) ?? { sug: 0, task: 0, com: 0 }
          return (
            <div className="doc-card" key={d.id}>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <Link to={`/documentos/${d.id}`} className="doc-card-title" title="Abrir o texto">{d.title}</Link>
                <span className="badge primary" style={{ flexShrink: 0 }}>{docStatusLabel(d.status, d.status_labels)}</span>
              </div>
              {editingDesc === d.id ? (
                <div>
                  <input value={descDraft} onChange={e => setDescDraft(e.target.value)} autoFocus
                    placeholder="Uma frase sobre este texto"
                    onKeyDown={e => e.key === 'Enter' && saveDesc(d.id)} />
                  <div className="row" style={{ gap: 4, marginTop: 4 }}>
                    <button className="primary small" onClick={() => saveDesc(d.id)}>Salvar</button>
                    <button className="quiet small" onClick={() => setEditingDesc(null)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <p className="doc-card-desc" title={canDescribe ? 'Clique para editar a descrição' : undefined}
                  onClick={() => { if (canDescribe) { setEditingDesc(d.id); setDescDraft((d as any).description ?? '') } }}
                  style={{ cursor: canDescribe ? 'text' : 'default' }}>
                  {(d as any).description || <span className="muted">{canDescribe ? 'Adicionar descrição…' : ''}</span>}
                </p>
              )}
              <div className="row between" style={{ marginTop: 'auto' }}>
                <span className="mini-stats">
                  <span title={`${c.sug} sugestão(ões) pendente(s)`}><IconPencil /> {c.sug}</span>
                  <span title={`${c.com} comentário(s) em aberto`}><IconComment /> {c.com}</span>
                  <span title={`${c.task} tarefa(s) ativa(s)`}><IconCheck /> {c.task}</span>
                </span>
                <span className="row" style={{ gap: 4 }}>
                  {(d as any).deadline && <span className="badge warn" title="Prazo do texto">{fmtDate((d as any).deadline)}</span>}
                  <span className="muted small" title="Última atualização">{fmtDate(d.updated_at)}</span>
                </span>
              </div>
            </div>
          )
        })}
      </div>
      {canCreate && (
        <div className="row" style={{ marginTop: 12 }}>
          <input placeholder="Título do novo documento" value={title} onChange={e => setTitle(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()} style={{ maxWidth: 380 }} />
          <button className="primary" title="Criar um documento em branco neste projeto" onClick={create}>Criar documento</button>
          <button onClick={() => setShowImport(true)} title="Cole um texto existente — títulos e parágrafos são identificados automaticamente">
            Importar texto
          </button>
        </div>
      )}
      {showImport && (
        <ImportModal projectId={projectId}
          onClose={() => setShowImport(false)}
          onCreated={docId => { setShowImport(false); navigate(`/documentos/${docId}`) }} />
      )}
    </div>
  )
}

function ChangeSetsTab({ projectId }: { projectId: string }) {
  const [list, setList] = useState<(ChangeSet & { doc?: { id: string; title: string } })[]>([])
  useEffect(() => {
    supabase.from('change_sets')
      .select('*, author:profiles!change_sets_author_id_fkey(*), doc:documents!change_sets_document_id_fkey(id,title)')
      .eq('project_id', projectId).neq('status', 'draft').order('updated_at', { ascending: false })
      .then(({ data }) => setList((data as any) ?? []))
  }, [projectId])
  return (
    <div className="card">
      {list.length === 0 && <p className="muted">Nenhuma sugestão neste projeto.</p>}
      {list.map(cs => (
        <div className="list-item" key={cs.id}>
          <div style={{ minWidth: 0 }}>
            <Link to={`/documentos/${cs.document_id}`} style={{ fontWeight: 600 }} title="Abrir o texto com o painel de sugestões">
              {(cs as any).justification?.slice(0, 90) || 'Sugestão'}
            </Link>
            <div className="muted small">em {cs.doc?.title} · por {cs.author?.display_name}
              <UserActions userId={cs.author_id} name={cs.author?.display_name} /> · {fmtDateTime(cs.created_at)}</div>
          </div>
          <CsBadge status={cs.status} />
        </div>
      ))}
    </div>
  )
}

export function CsBadge({ status }: { status: string }) {
  const cls = ['integrated', 'partially_integrated', 'approved'].includes(status) ? 'ok'
    : ['rejected', 'in_conflict'].includes(status) ? 'danger'
    : ['changes_requested', 'in_review'].includes(status) ? 'warn' : 'primary'
  return <span className={`badge ${cls}`}>{changeSetStatusLabels[status] ?? status}</span>
}

function WorkspacesTab({ projectId }: { projectId: string }) {
  const [list, setList] = useState<(Workspace & { doc?: { title: string } })[]>([])
  useEffect(() => {
    supabase.from('workspaces')
      .select('*, creator:profiles!workspaces_created_by_fkey(*), doc:documents!workspaces_document_id_fkey!inner(title, project_id)')
      .eq('doc.project_id', projectId)
      .order('created_at', { ascending: false })
      .then(({ data }) => setList((data as any) ?? []))
  }, [projectId])
  const statusLabel: Record<string, string> = {
    active: 'Ativa', integration_requested: 'Integração solicitada', integrated: 'Integrada', closed: 'Encerrada',
  }
  return (
    <div className="card">
      <p className="muted small">Versões de trabalho são cópias vinculadas ao documento principal, para mudanças maiores. O texto principal não é afetado até a integração.</p>
      {list.length === 0 && <p className="muted">Nenhuma versão de trabalho.</p>}
      {list.map(w => (
        <div className="list-item" key={w.id}>
          <div>
            <Link to={`/versoes-de-trabalho/${w.id}`} style={{ fontWeight: 600 }}>{w.name}</Link>
            <div className="muted small">de "{w.doc?.title}" · por {w.creator?.display_name} · {fmtDateTime(w.created_at)}</div>
          </div>
          <span className={`badge ${w.status === 'active' ? 'ok' : ''}`}>{statusLabel[w.status]}</span>
        </div>
      ))}
    </div>
  )
}

function GuideTab({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const { session } = useAuth()
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const [exists, setExists] = useState(false)
  useEffect(() => {
    supabase.from('project_guides').select('content').eq('project_id', projectId).maybeSingle()
      .then(({ data }) => {
        setExists(!!data)
        if (data?.content?.content) {
          setText((data.content.content as any[])
            .map(n => (n.content ?? []).map((c: any) => c.text ?? '').join('')).join('\n\n'))
        }
      })
  }, [projectId])
  async function save() {
    const content = {
      type: 'doc',
      content: text.split(/\n\n+/).filter(Boolean).map(p => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
    }
    const { error } = await supabase.from('project_guides').upsert({
      project_id: projectId, content, updated_by: session!.user.id, updated_at: new Date().toISOString(),
    })
    if (error) { alert(error.message); return }
    setEditing(false); setExists(true)
  }
  return (
    <div className="card">
      <div className="row between">
        <h3>Guia do Projeto</h3>
        {canEdit && !editing && <button className="small" onClick={() => setEditing(true)}>{exists ? 'Editar' : 'Escrever guia'}</button>}
      </div>
      <p className="muted small">Orientações humanas para colaborar melhor — o sistema exibe, as pessoas aplicam.</p>
      {editing ? (
        <>
          <textarea rows={10} value={text} onChange={e => setText(e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" onClick={save}>Salvar</button>
            <button onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </>
      ) : text ? text.split('\n\n').map((p, i) => <p key={i}>{p}</p>) : <p className="muted">Este projeto ainda não tem guia.</p>}
    </div>
  )
}

function MembersTab({ projectId, isSteward }: { projectId: string; isSteward: boolean }) {
  return (
    <div className="card">
      <h3>Pessoas e papéis</h3>
      <p className="muted small">Adicione pessoas e defina o papel de cada uma. Passe o mouse sobre um papel para entender o que ele permite.</p>
      <MemberManager projectId={projectId} canManage={isSteward} />
    </div>
  )
}

function DecisionsTab({ projectId }: { projectId: string }) {
  const { session } = useAuth()
  const [list, setList] = useState<Decision[]>([])
  const [text, setText] = useState(''); const [reason, setReason] = useState(''); const [resp, setResp] = useState('')
  async function load() {
    const { data } = await supabase.from('decisions')
      .select('*, recorder:profiles!decisions_recorded_by_fkey(*)')
      .eq('project_id', projectId).order('created_at', { ascending: false })
    setList((data as any) ?? [])
  }
  useEffect(() => { load() }, [projectId])
  async function record() {
    const { error } = await supabase.from('decisions').insert({
      project_id: projectId, decision_text: text, reason, responsible: resp, recorded_by: session!.user.id,
    })
    if (error) { alert(error.message); return }
    setText(''); setReason(''); setResp(''); load()
  }
  return (
    <div className="card">
      <p className="muted small">Decisões registram o encerramento de discussões. São imutáveis — correções geram nova decisão.</p>
      {list.map(d => (
        <div className="thread" key={d.id}>
          <strong>Decisão:</strong> {d.decision_text}
          {d.reason && <div><strong>Motivo:</strong> {d.reason}</div>}
          {d.responsible && <div><strong>Responsável:</strong> {d.responsible}</div>}
          <div className="muted small">registrada por {d.recorder?.display_name} em {fmtDateTime(d.created_at)}</div>
        </div>
      ))}
      <h3>Registrar decisão</h3>
      <label>Decisão *</label>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Ex.: Manter a redação original." />
      <label>Motivo</label>
      <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: A proposta criaria conflito com o Art. 12." />
      <label>Responsável</label>
      <input value={resp} onChange={e => setResp(e.target.value)} placeholder="Ex.: Equipe de revisão" />
      <div style={{ marginTop: 10 }}><button className="primary" disabled={!text.trim()} onClick={record}>Registrar</button></div>
    </div>
  )
}

const activityLabels: Record<string, string> = {
  project_created: 'criou o projeto',
  project_status_changed: 'mudou o status do projeto',
  document_created: 'criou o documento',
  change_set_opened: 'abriu a sugestão',
  change_set_integrated: 'integrou a sugestão',
  change_set_rejected: 'recusou a sugestão',
  decision_recorded: 'registrou uma decisão',
  version_published: 'publicou uma versão',
  milestone_created: 'criou um marco',
  document_restored: 'restaurou o documento',
  workspace_created: 'criou uma versão de trabalho',
  workspace_integration_requested: 'solicitou integração de versão de trabalho',
}

function ActivityTab({ projectId }: { projectId: string }) {
  const [list, setList] = useState<Activity[]>([])
  useEffect(() => {
    supabase.from('project_activity')
      .select('*, actor:profiles!project_activity_actor_id_fkey(*)')
      .eq('project_id', projectId).order('created_at', { ascending: false }).limit(80)
      .then(({ data }) => setList((data as any) ?? []))
  }, [projectId])
  return (
    <div className="card">
      {list.length === 0 && <p className="muted">Sem atividade registrada.</p>}
      {list.map(a => (
        <div className="list-item" key={a.id}>
          <span>
            <strong>{a.actor?.display_name ?? 'Sistema'}</strong> {activityLabels[a.event_type] ?? a.event_type}
            {a.payload?.title ? <> — <em>{a.payload.title}</em></> : a.payload?.label ? <> — <em>{a.payload.label}</em></> : null}
          </span>
          <span className="muted small">{fmtDateTime(a.created_at)}</span>
        </div>
      ))}
    </div>
  )
}

const CAP_LABELS: [string, string][] = [
  ['comment', 'Comentar'], ['react', 'Reagir'], ['suggest', 'Sugerir alterações'],
  ['workspace', 'Criar versões de trabalho'], ['edit', 'Editar diretamente'],
  ['review', 'Revisar'], ['merge', 'Integrar contribuições'],
  ['publish', 'Publicar versões'], ['invite', 'Convidar pessoas'],
]
const CAP_DEFAULTS: Record<string, string> = {
  comment: 'collaborators', react: 'collaborators', suggest: 'collaborators', workspace: 'editors',
  edit: 'editors', review: 'reviewers', merge: 'stewards', publish: 'owner', invite: 'stewards',
}
const LEVEL_OPTS = ['nobody', 'owner', 'stewards', 'reviewers', 'editors', 'collaborators', 'all_participants', 'all_associates']

function RulesTab({ project, settings, isOwner, onChanged }: {
  project: Project; settings: ProjectSettings | null; isOwner: boolean; onChanged: () => void
}) {
  const [visibility, setVisibility] = useState(project.visibility)
  const [status, setStatus] = useState(project.status)
  const [matrix, setMatrix] = useState<Record<string, string>>({})
  const [savingCaps, setSavingCaps] = useState(false)
  useEffect(() => {
    setMatrix(Object.fromEntries(CAP_LABELS.map(([k]) => [k, settings?.capability_matrix?.[k] ?? CAP_DEFAULTS[k]])))
  }, [settings])
  async function save() {
    if (visibility !== project.visibility &&
      !confirm(`Mudar a visibilidade para "${visibilityLabels[visibility]}"? Isso altera quem pode localizar e ler o projeto.`)) return
    const { error } = await supabase.from('projects').update({ visibility, status, updated_at: new Date().toISOString() }).eq('id', project.id)
    if (error) alert(error.message); else onChanged()
  }
  async function saveCaps() {
    setSavingCaps(true)
    const { error } = await supabase.from('project_settings')
      .update({ capability_matrix: matrix, updated_at: new Date().toISOString() }).eq('project_id', project.id)
    setSavingCaps(false)
    if (error) alert(error.message); else onChanged()
  }
  return (
    <div>
      <div className="card">
        <h3>Poderes — quem pode fazer o quê</h3>
        <p className="muted small">Regras aplicadas automaticamente pelo sistema. "Todos os associados" só vale em projetos públicos internos.</p>
        {isOwner ? (
          <>
            {CAP_LABELS.map(([cap, label]) => (
              <div className="row between" key={cap} style={{ padding: '3px 0' }}>
                <span className="small">{label}</span>
                <select style={{ width: 230, fontSize: '.82rem' }} value={matrix[cap] ?? CAP_DEFAULTS[cap]}
                  onChange={e => setMatrix({ ...matrix, [cap]: e.target.value })}>
                  {LEVEL_OPTS.filter(l => project.visibility === 'internal_public' || l !== 'all_associates')
                    .map(l => <option key={l} value={l}>{capabilityLevelLabels[l]}</option>)}
                </select>
              </div>
            ))}
            <div style={{ marginTop: 10 }}><button className="primary small" disabled={savingCaps} onClick={saveCaps}>Salvar poderes</button></div>
          </>
        ) : settings ? (
          <>
            {Object.entries(settings.capability_matrix ?? {}).map(([cap, lvl]) => (
              <div className="row between small" key={cap} style={{ padding: '2px 0' }}>
                <span>{CAP_LABELS.find(c => c[0] === cap)?.[1] ?? cap}</span><span className="badge">{capabilityLevelLabels[lvl as string] ?? lvl}</span>
              </div>
            ))}
          </>
        ) : <p className="muted">Sem configuração registrada.</p>}
        {settings && (
            <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
              <span className="badge">{settings.allow_direct_edit ? 'Edição direta permitida' : 'Sem edição direta'}</span>
              {settings.suggestions_only && <span className="badge warn">Mudanças apenas por sugestão</span>}
              <span className="badge">{settings.allow_workspaces ? 'Versões de trabalho permitidas' : 'Sem versões de trabalho'}</span>
              {settings.approval_required && <span className="badge warn">Aprovação obrigatória: {settings.approvals_needed} revisor(es)</span>}
              {settings.min_discussion_days && <span className="badge">Discussão mínima: {settings.min_discussion_days} dias</span>}
              {settings.suggestions_deadline && <span className="badge warn">Sugestões até {fmtDate(settings.suggestions_deadline)}</span>}
              {settings.comments_deadline && <span className="badge warn">Comentários até {fmtDate(settings.comments_deadline)}</span>}
            </div>
        )}
      </div>
      {isOwner && (
        <div className="card">
          <h3>Administração (dono)</h3>
          <div className="grid2">
            <div>
              <label>Visibilidade</label>
              <select value={visibility} onChange={e => setVisibility(e.target.value as any)}>
                {Object.entries(visibilityLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label>Status do projeto</label>
              <select value={status} onChange={e => setStatus(e.target.value as any)}>
                {['draft', 'open', 'in_review', 'frozen', 'published', 'archived'].map(s =>
                  <option key={s} value={s}>{projStatusLabel(s)}</option>)}
              </select>
            </div>
          </div>
          <div style={{ marginTop: 12 }}><button className="primary" onClick={save}>Salvar</button></div>
        </div>
      )}
    </div>
  )
}
