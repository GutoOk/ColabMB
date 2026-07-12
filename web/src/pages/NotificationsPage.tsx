import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Notification } from '../lib/types'
import { fmtSmart, fmtDate, changeSetStatusLabels } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'

const eventLabels: Record<string, string> = {
  suggestion_received: 'Nova sugestão',
  suggestion_replied: 'Responderam sua sugestão',
  change_set_integrated: 'Sugestão integrada',
  change_set_rejected: 'Sugestão recusada',
  change_set_conflicted: 'Sua sugestão entrou em conflito',
  conflict_returned: 'Conflito devolvido para você',
  version_published: 'Versão publicada',
  review_approve: 'Sugestão aprovada por revisor',
  review_request_changes: 'Revisor pediu ajustes',
  review_recommend_reject: 'Revisor recomendou rejeição',
  task_assigned: 'Tarefa atribuída a você',
  task_replied: 'Responderam uma tarefa',
  mention: 'Você foi mencionado',
  access_granted: 'Acesso concedido',
  access_removed: 'Acesso removido',
}

function linkFor(subject: any): string {
  const s = subject ?? {}
  if (s.change_set_id && s.document_id) return `/documentos/${s.document_id}`
  if (s.task_id && s.document_id) return `/documentos/${s.document_id}`
  if (s.document_id) return `/documentos/${s.document_id}`
  if (s.project_id) return `/projetos/${s.project_id}`
  return '/'
}

interface Group {
  key: string
  docId: string | null
  docTitle: string
  items: Notification[]
  latest: string
  unread: number
}

export default function NotificationsPage() {
  const [list, setList] = useState<Notification[]>([])
  const [docTitles, setDocTitles] = useState<Map<string, string>>(new Map())

  async function load() {
    const { data } = await supabase.from('notifications').select('*')
      .order('created_at', { ascending: false }).limit(200)
    const items = (data as any as Notification[]) ?? []
    setList(items)
    const docIds = [...new Set(items.map(n => n.subject?.document_id).filter(Boolean))]
    if (docIds.length) {
      const { data: docs } = await supabase.from('documents').select('id, title').in('id', docIds)
      setDocTitles(new Map((docs ?? []).map((d: any) => [d.id, d.title])))
    }
  }
  useEffect(() => { load() }, [])

  async function markAll() {
    await supabase.from('notifications').update({ status: 'read', read_at: new Date().toISOString() }).eq('status', 'unread')
    load()
  }
  async function markRead(ids: string[]) {
    if (!ids.length) return
    await supabase.from('notifications').update({ status: 'read', read_at: new Date().toISOString() }).in('id', ids)
    load()
  }

  // Menções aparecem individualmente; sugestões e demais eventos agrupam por documento.
  const mentions = list.filter(n => n.event_type === 'mention')
  const grouped = list.filter(n => n.event_type !== 'mention')
  const groups = new Map<string, Group>()
  for (const n of grouped) {
    const docId = n.subject?.document_id ?? null
    const key = docId ?? n.subject?.project_id ?? n.id
    const g: Group = groups.get(key) ?? { key, docId, docTitle: docId ? (docTitles.get(docId) ?? 'Documento') : 'Projeto', items: [], latest: n.created_at, unread: 0 }
    g.items.push(n)
    if (n.created_at > g.latest) g.latest = n.created_at
    if (n.status === 'unread') g.unread++
    groups.set(key, g)
  }
  const groupList = [...groups.values()].sort((a, b) => b.latest.localeCompare(a.latest))

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="row between">
        <h1>Notificações</h1>
        <button className="small" title="Marcar todas como lidas" onClick={markAll}>Marcar tudo como lido</button>
      </div>
      <p className="muted small">Apenas o essencial: sugestões nos seus textos, respostas às suas sugestões, tarefas e menções. Comentários comuns não geram notificação.</p>

      {mentions.length > 0 && (
        <div className="card">
          <h3>Menções a você</h3>
          {mentions.map(n => (
            <div className="list-item" key={n.id} style={{ opacity: n.status === 'read' ? .6 : 1 }}>
              <div>
                <Link to={linkFor(n.subject)} onClick={() => markRead([n.id])} style={{ fontWeight: n.status === 'unread' ? 700 : 400 }}>
                  {n.payload?.body ?? 'Você foi mencionado'}
                </Link>
                {n.subject?.document_id && <div className="muted small">em {docTitles.get(n.subject.document_id) ?? 'documento'}</div>}
              </div>
              <span className="muted small">{fmtSmart(n.created_at)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        {groupList.length === 0 && mentions.length === 0 && <p className="muted">Nenhuma notificação.</p>}
        {groupList.map(g => (
          <div key={g.key} style={{ padding: '8px 0', borderBottom: '1px solid var(--hairline)' }}>
            <div className="row between">
              <Link to={g.docId ? `/documentos/${g.docId}` : linkFor(g.items[0].subject)}
                onClick={() => markRead(g.items.filter(i => i.status === 'unread').map(i => i.id))}
                style={{ fontWeight: 600 }}>
                {g.docTitle} {g.unread > 0 && <span className="badge count">{g.unread}</span>}
              </Link>
              <span className="muted small">{fmtSmart(g.latest)}</span>
            </div>
            {g.items.slice(0, 6).map(n => (
              <div key={n.id} className="muted small" style={{ paddingLeft: 4, marginTop: 2, opacity: n.status === 'read' ? .6 : 1 }}>
                • {eventLabels[n.event_type] ?? n.event_type}{n.payload?.body ? ` — ${String(n.payload.body).slice(0, 60)}` : ''}
              </div>
            ))}
            {g.items.length > 6 && <div className="muted small" style={{ paddingLeft: 4 }}>e mais {g.items.length - 6}…</div>}
          </div>
        ))}
      </div>

      <Pendencias />
    </div>
  )
}

// Gestão consolidada: sugestões abertas, conflitos, versões de trabalho e tarefas suas
function Pendencias() {
  const { session } = useAuth()
  const [sugs, setSugs] = useState<any[]>([])
  const [conflicts, setConflicts] = useState<any[]>([])
  const [workspaces, setWorkspaces] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])

  useEffect(() => {
    async function load() {
      const uid = session!.user.id
      // pendências de gestão só fazem sentido onde você é dono ou responsável
      const [{ data: owned }, { data: stew }] = await Promise.all([
        supabase.from('projects').select('id').eq('owner_id', uid),
        supabase.from('project_members').select('project_id').eq('user_id', uid).eq('status', 'active').eq('role', 'steward'),
      ])
      const manageIds = [...new Set([...(owned ?? []).map(p => p.id), ...(stew ?? []).map((m: any) => m.project_id)])]
      if (manageIds.length) {
        supabase.from('change_sets')
          .select('id, justification, status, document_id, updated_at, doc:documents!change_sets_document_id_fkey(title), author:profiles!change_sets_author_id_fkey(display_name)')
          .in('project_id', manageIds)
          .in('status', ['open', 'in_review', 'approved', 'changes_requested'])
          .order('updated_at', { ascending: false }).limit(20)
          .then(({ data }) => setSugs((data as any) ?? []))
        supabase.from('merge_conflicts')
          .select('id, change_set_id, cs:change_sets!merge_conflicts_change_set_id_fkey!inner(project_id, document_id, justification, doc:documents!change_sets_document_id_fkey(title))')
          .eq('status', 'open').in('cs.project_id', manageIds).limit(20)
          .then(({ data }) => setConflicts((data as any) ?? []))
        supabase.from('workspaces')
          .select('id, name, doc:documents!workspaces_document_id_fkey!inner(id,title,project_id)')
          .eq('status', 'integration_requested').in('doc.project_id', manageIds).limit(20)
          .then(({ data }) => setWorkspaces((data as any) ?? []))
      }
      supabase.from('tasks').select('id, title, description, due_date, document_id, project_id')
        .eq('assignee_user_id', uid).in('status', ['open', 'in_progress'])
        .order('due_date', { ascending: true, nullsFirst: false }).limit(20)
        .then(({ data }) => setTasks((data as any) ?? []))
    }
    load()
  }, [])

  const total = sugs.length + conflicts.length + workspaces.length + tasks.length

  return (
    <div>
      <h2 style={{ marginTop: 26 }}>Pendências {total > 0 && <span className="badge count">{total}</span>}</h2>
      <p className="muted small">O que espera uma ação sua ou dos responsáveis nos projetos em que você participa.</p>

      {conflicts.length > 0 && (
        <div className="card">
          <h3>Conflitos — decisão humana obrigatória</h3>
          {conflicts.map(c => (
            <div className="list-item" key={c.id}>
              <Link to={`/documentos/${c.cs?.document_id}`}>{c.cs?.justification?.slice(0, 80) || 'Sugestão'} <span className="muted small">em {c.cs?.doc?.title}</span></Link>
              <span className="badge danger">conflito</span>
            </div>
          ))}
        </div>
      )}

      {sugs.length > 0 && (
        <div className="card">
          <h3>Sugestões aguardando análise</h3>
          {sugs.map(s => (
            <div className="list-item" key={s.id}>
              <div style={{ minWidth: 0 }}>
                <Link to={`/documentos/${s.document_id}`}>{s.justification?.slice(0, 80) || 'Sugestão'}</Link>
                <div className="muted small">em {s.doc?.title} · por {s.author?.display_name}</div>
              </div>
              <span className="badge primary">{changeSetStatusLabels[s.status] ?? s.status}</span>
            </div>
          ))}
        </div>
      )}

      {workspaces.length > 0 && (
        <div className="card">
          <h3>Versões de trabalho aguardando integração</h3>
          {workspaces.map(w => (
            <div className="list-item" key={w.id}>
              <Link to={`/versoes-de-trabalho/${w.id}`}>{w.name}</Link>
              <span className="muted small">de "{w.doc?.title}"</span>
            </div>
          ))}
        </div>
      )}

      {tasks.length > 0 && (
        <div className="card">
          <h3>Suas tarefas</h3>
          {tasks.map(t => (
            <div className="list-item" key={t.id}>
              <Link to={t.document_id ? `/documentos/${t.document_id}` : `/projetos/${t.project_id}`}>{t.title || t.description?.slice(0, 60)}</Link>
              {t.due_date && <span className={`badge ${t.due_date < new Date().toISOString().slice(0, 10) ? 'danger' : 'warn'}`}>{fmtDate(t.due_date)}</span>}
            </div>
          ))}
        </div>
      )}

      {total === 0 && <div className="card"><p className="muted">Nada pendente. Tudo em dia.</p></div>}
    </div>
  )
}
