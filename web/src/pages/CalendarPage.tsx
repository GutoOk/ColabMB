import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { fmtDate, taskStatusLabels } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from '../components/Avatar'

interface CalEvent { date: string; kind: 'project' | 'document' | 'task'; label: string; link: string }
interface TaskRow {
  id: string; title: string; description: string; due_date: string | null; status: string
  document_id: string | null; project_id: string
  assignee?: { id: string; display_name: string; photo_url: string | null } | null
  project?: { name: string } | null
  doc?: { title: string } | null
  created_by: string
  assignee_user_id: string | null
}

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const kindLabel = { project: 'Prazo do projeto', document: 'Prazo do texto', task: 'Tarefa' }

export default function CalendarPage() {
  const { session } = useAuth()
  const [events, setEvents] = useState<CalEvent[]>([])
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const [view, setView] = useState<'month' | 'week'>('month')
  const [ref, setRef] = useState(() => new Date())

  async function load() {
    const uid = session!.user.id
    const { data: memberOf } = await supabase.from('project_members').select('project_id').eq('user_id', uid).eq('status', 'active')
    const ids = (memberOf ?? []).map(m => m.project_id)
    const [{ data: projects }, { data: docs }, { data: tks }] = await Promise.all([
      supabase.from('projects').select('id, name, deadline')
        .or(`owner_id.eq.${uid}${ids.length ? `,id.in.(${ids.join(',')})` : ''}`).not('deadline', 'is', null),
      supabase.from('documents').select('id, title, deadline').not('deadline', 'is', null),
      supabase.from('tasks')
        .select('*, assignee:profiles!tasks_assignee_user_id_fkey(id,display_name,photo_url), project:projects!tasks_project_id_fkey(name), doc:documents!tasks_document_id_fkey(title)')
        .in('status', ['open', 'in_progress'])
        .order('due_date', { ascending: true, nullsFirst: false }),
    ])
    const ev: CalEvent[] = []
    for (const p of projects ?? []) ev.push({ date: p.deadline!, kind: 'project', label: p.name, link: `/projetos/${p.id}` })
    for (const d of docs ?? []) ev.push({ date: (d as any).deadline, kind: 'document', label: d.title, link: `/documentos/${d.id}` })
    for (const t of (tks as any[]) ?? []) if (t.due_date) ev.push({
      date: t.due_date, kind: 'task', label: t.title || t.description?.slice(0, 40),
      link: t.document_id ? `/documentos/${t.document_id}` : `/projetos/${t.project_id}`,
    })
    setEvents(ev)
    setTasks((tks as any) ?? [])
  }
  useEffect(() => { load() }, [])

  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>()
    for (const e of events) { const arr = m.get(e.date) ?? []; arr.push(e); m.set(e.date, arr) }
    return m
  }, [events])

  const todayIso = iso(new Date())
  const year = ref.getFullYear(), month = ref.getMonth()

  function navigate(dir: number) {
    if (view === 'month') setRef(new Date(year, month + dir, 1))
    else { const d = new Date(ref); d.setDate(d.getDate() + dir * 7); setRef(d) }
  }

  // células do mês / dias da semana
  const monthCells: (Date | null)[] = useMemo(() => {
    const first = new Date(year, month, 1)
    const cells: (Date | null)[] = Array(first.getDay()).fill(null)
    const dim = new Date(year, month + 1, 0).getDate()
    for (let d = 1; d <= dim; d++) cells.push(new Date(year, month, d))
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [year, month])

  const weekDays: Date[] = useMemo(() => {
    const start = new Date(ref); start.setDate(ref.getDate() - ref.getDay())
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [ref])

  const title = view === 'month'
    ? `${MONTHS[month]} ${year}`
    : `${weekDays[0].getDate()} ${MONTHS[weekDays[0].getMonth()].slice(0, 3)} – ${weekDays[6].getDate()} ${MONTHS[weekDays[6].getMonth()].slice(0, 3)} ${weekDays[6].getFullYear()}`

  async function setTaskStatus(t: TaskRow, status: string) {
    const { error } = await supabase.from('tasks').update({ status, updated_at: new Date().toISOString() }).eq('id', t.id)
    if (error) alert(error.message); else load()
  }

  const uid = session!.user.id
  const overdue = (t: TaskRow) => t.due_date && t.due_date < todayIso

  function EventChip({ e }: { e: CalEvent }) {
    return <Link to={e.link} className={`cal-event ${e.kind}`} title={`${kindLabel[e.kind]}: ${e.label}`}>{e.label}</Link>
  }

  return (
    <div>
      <div className="row between">
        <h1>Calendário</h1>
        <div className="row">
          <span className="rev-filter">
            <button className={view === 'month' ? 'on' : ''} title="Visão mensal" onClick={() => setView('month')}>Mês</button>
            <button className={view === 'week' ? 'on' : ''} title="Visão semanal" onClick={() => setView('week')}>Semana</button>
          </span>
          <button className="small" title={view === 'month' ? 'Mês anterior' : 'Semana anterior'} onClick={() => navigate(-1)}>←</button>
          <strong style={{ minWidth: 170, textAlign: 'center' }}>{title}</strong>
          <button className="small" title={view === 'month' ? 'Próximo mês' : 'Próxima semana'} onClick={() => navigate(1)}>→</button>
          <button className="small" title="Voltar para hoje" onClick={() => setRef(new Date())}>Hoje</button>
        </div>
      </div>
      <div className="cal-legend">
        <span><span className="dot" style={{ background: 'var(--accent)' }} /> Prazo do projeto</span>
        <span><span className="dot" style={{ background: 'var(--violet)' }} /> Prazo do texto</span>
        <span><span className="dot" style={{ background: 'var(--warn)' }} /> Tarefa</span>
      </div>

      <div className="card">
        <div className="cal-grid">
          {WEEK.map(w => <div key={w} className="cal-head">{w}</div>)}
          {view === 'month' && monthCells.map((d, i) => {
            if (!d) return <div key={i} className="cal-cell empty" />
            const dISO = iso(d)
            const evs = byDate.get(dISO) ?? []
            return (
              <div key={i} className={`cal-cell${dISO === todayIso ? ' today' : ''}${evs.length ? ' has-ev' : ''}`}>
                <div className="daynum">{d.getDate()}</div>
                {evs.slice(0, 3).map((e, j) => <EventChip key={j} e={e} />)}
                {evs.length > 3 && <span className="cal-more" title={evs.slice(3).map(e => e.label).join(' · ')}>+{evs.length - 3}</span>}
              </div>
            )
          })}
          {view === 'week' && weekDays.map((d, i) => {
            const dISO = iso(d)
            const evs = byDate.get(dISO) ?? []
            return (
              <div key={i} className={`cal-cell week${dISO === todayIso ? ' today' : ''}`}>
                <div className="daynum">{d.getDate()} <span className="muted small">{MONTHS[d.getMonth()].slice(0, 3)}</span></div>
                {evs.map((e, j) => <EventChip key={j} e={e} />)}
                {evs.length === 0 && <span className="muted" style={{ fontSize: '.68rem' }}>—</span>}
              </div>
            )
          })}
        </div>
      </div>

      <h2>Tarefas em aberto</h2>
      <div className="card">
        {tasks.length === 0 && <p className="muted">Nenhuma tarefa em aberto. Crie tarefas pelo painel dos textos.</p>}
        {tasks.map(t => (
          <div className="list-item" key={t.id}>
            <div style={{ minWidth: 0 }}>
              <Link to={t.document_id ? `/documentos/${t.document_id}` : `/projetos/${t.project_id}`} style={{ fontWeight: 600 }}>
                {t.title || t.description.slice(0, 60)}
              </Link>
              <div className="muted small">
                {t.project?.name}{t.doc?.title ? ` · ${t.doc.title}` : ''}
              </div>
            </div>
            <div className="row" style={{ flexShrink: 0 }}>
              {t.assignee && <span className="row" style={{ gap: 4 }} title={`Responsável: ${t.assignee.display_name}`}><Avatar profile={t.assignee as any} /></span>}
              {t.due_date
                ? <span className={`badge ${overdue(t) ? 'danger' : 'warn'}`} title={overdue(t) ? 'Prazo vencido' : 'Prazo'}>{fmtDate(t.due_date)}</span>
                : <span className="badge" title="Sem prazo definido">sem prazo</span>}
              {(t.created_by === uid || t.assignee_user_id === uid) ? (
                <select value={t.status} onChange={e => setTaskStatus(t, e.target.value)} style={{ width: 130, fontSize: '.78rem', padding: '2px 5px' }} title="Situação da tarefa">
                  {Object.entries(taskStatusLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              ) : <span className="badge">{taskStatusLabels[t.status]}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
