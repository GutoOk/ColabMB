import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Thread, ChangeSet, ChangeSetItem, Conflict, Task, Profile } from '../lib/types'
import { fmtSmart, fmtDate, changeSetStatusLabels, taskStatusLabels } from '../lib/labels'
import { pmText, textToPmNode, pmSplice, pmNodeSize, pmTextRange } from '../editor/blocks'
import { integrateChangeSet, resolveConflict, changeSetAction, setReaction, nodeContentRevs } from '../lib/api'
import { useAuth } from '../auth/AuthContext'
import { CommentThread } from './chat'
import Avatar from './Avatar'
import UserActions from './UserActions'
import { IconSend, IconThumbUp, IconThumbDown, IconAlert, IconMore } from './icons'

type Feed =
  | { kind: 'comment'; ts: string; thread: Thread; outdated: boolean }
  | { kind: 'suggestion'; ts: string; cs: ChangeSet; item?: ChangeSetItem; discussion: Thread[] }
  | { kind: 'task'; ts: string; task: Task; discussion: Thread[] }

type FilterKind = 'all' | 'task' | 'comment' | 'suggestion'

export default function UnifiedPanel({ projectId, documentId, selBlockId, selContent, selText, selRange, onClearSelection, currentRev, canComment, canSuggest, canMerge, suggestSignal, onChanged, onMainTextChanged }: {
  projectId: string
  documentId: string
  selBlockId: string | null
  selContent: any | null
  selText: string
  selRange: { start: number; end: number } | null
  onClearSelection: () => void
  currentRev: number
  canComment: boolean
  canSuggest: boolean
  canMerge: boolean
  suggestSignal?: number
  onChanged: () => void
  onMainTextChanged?: () => void
}) {
  const { session } = useAuth()
  const [mode, setMode] = useState<'comment' | 'suggest' | 'task'>('comment')
  const [filter, setFilter] = useState<FilterKind>('all')
  const [text, setText] = useState('')
  const [substitute, setSubstitute] = useState(true)
  const [proposed, setProposed] = useState('')
  const [assignee, setAssignee] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [taskPublic, setTaskPublic] = useState(false)
  const [members, setMembers] = useState<Profile[]>([])
  const [feed, setFeed] = useState<Feed[]>([])
  const [reactions, setReactions] = useState<Map<string, Record<string, number>>>(new Map())
  const [myReactions, setMyReactions] = useState<Map<string, string>>(new Map())
  const [busy, setBusy] = useState(false)

  async function load() {
    const [{ data: threads }, { data: css }, { data: tasks }, revs] = await Promise.all([
      supabase.from('comment_threads')
        .select('*, comments(*, author:profiles!comments_author_id_fkey(*)), anchor:comment_anchors(*)')
        .eq('document_id', documentId).order('created_at', { ascending: false }),
      supabase.from('change_sets')
        .select('*, author:profiles!change_sets_author_id_fkey(*), items:change_set_items(*)')
        .eq('document_id', documentId).not('status', 'in', '(draft,withdrawn)')
        .order('updated_at', { ascending: false }),
      supabase.from('tasks')
        .select('*, assignee:profiles!tasks_assignee_user_id_fkey(*), creator:profiles!tasks_created_by_fkey(*)')
        .eq('document_id', documentId).order('created_at', { ascending: false }),
      nodeContentRevs(documentId),
    ])
    const tlist = ((threads as any[]) ?? []).map(t => ({
      ...t, anchor: Array.isArray(t.anchor) ? t.anchor[0] : t.anchor,
      comments: (t.comments ?? []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)),
    }))
    const lastTs = (t: any) => t.comments?.length ? t.comments[t.comments.length - 1].created_at : t.created_at

    const items: Feed[] = []
    for (const t of tlist.filter(t => !t.change_set_id && !t.task_id)) {
      const rev = (t.anchor as any)?.anchored_rev
      const nodeRev = t.anchor ? revs.get(t.anchor.node_id) : undefined
      items.push({ kind: 'comment', ts: lastTs(t), thread: t, outdated: rev != null && nodeRev != null && rev < nodeRev })
    }
    for (const cs of ((css as any[]) ?? [])) {
      const discussion = tlist.filter(t => t.change_set_id === cs.id)
      const ts = [cs.updated_at, ...discussion.map(lastTs)].sort().reverse()[0]
      items.push({ kind: 'suggestion', ts, cs, item: (cs.items ?? [])[0], discussion })
    }
    for (const tk of ((tasks as any[]) ?? [])) {
      const discussion = tlist.filter(t => t.task_id === tk.id)
      const ts = [tk.updated_at ?? tk.created_at, ...discussion.map(lastTs)].sort().reverse()[0]
      items.push({ kind: 'task', ts, task: tk, discussion })
    }
    items.sort((a, b) => (b.ts ?? '').localeCompare(a.ts ?? ''))
    setFeed(items)

    const csIds = ((css as any[]) ?? []).map(c => c.id)
    if (csIds.length) {
      const { data: rx } = await supabase.from('reactions').select('subject_id, reaction, user_id')
        .eq('subject_type', 'change_set').in('subject_id', csIds)
      const m = new Map<string, Record<string, number>>(), mine = new Map<string, string>()
      for (const r of (rx as any[]) ?? []) {
        const rec = m.get(r.subject_id) ?? {}; rec[r.reaction] = (rec[r.reaction] ?? 0) + 1; m.set(r.subject_id, rec)
        if (r.user_id === session?.user.id) mine.set(r.subject_id, r.reaction)
      }
      setReactions(m); setMyReactions(mine)
    } else { setReactions(new Map()); setMyReactions(new Map()) }
  }
  useEffect(() => { load() }, [documentId])

  // membros do projeto para atribuir tarefas
  useEffect(() => {
    supabase.from('project_members').select('profile:profiles!project_members_user_id_fkey(id,display_name,mb_number,photo_url)')
      .eq('project_id', projectId).eq('status', 'active')
      .then(({ data }) => {
        const list = ((data as any[]) ?? []).map(m => m.profile).filter(Boolean)
        supabase.from('projects').select('owner:profiles!projects_owner_id_fkey(id,display_name,mb_number,photo_url)').eq('id', projectId).maybeSingle()
          .then(({ data: p }) => {
            const owner = (p as any)?.owner
            const all = owner && !list.some((x: any) => x.id === owner.id) ? [owner, ...list] : list
            setMembers(all)
          })
      })
  }, [projectId])

  function refresh() { load(); onChanged() }

  async function submit() {
    if (!text.trim() && mode !== 'suggest') return
    setBusy(true)
    try {
      if (mode === 'task') {
        const { error } = await supabase.from('tasks').insert({
          project_id: projectId, document_id: documentId, node_id: selBlockId,
          title: text.trim().slice(0, 80), description: text.trim(),
          assignee_user_id: assignee || null, due_date: dueDate || null,
          public: taskPublic, created_by: session!.user.id,
        })
        if (error) throw new Error(error.message)
      } else if (mode === 'comment') {
        const { data: t, error } = await supabase.from('comment_threads').insert({
          project_id: projectId, document_id: documentId, kind: 'comment',
          scope: selBlockId ? 'anchored' : 'document', created_by: session!.user.id,
        }).select('id').single()
        if (error) throw new Error(error.message)
        if (selBlockId) {
          const { error: ea } = await supabase.from('comment_anchors').insert({
            thread_id: t!.id, node_id: selBlockId, quoted_text: selText || pmText(selContent).slice(0, 160), anchored_rev: currentRev,
          })
          if (ea) throw new Error(ea.message)
        }
        const { error: ec } = await supabase.from('comments').insert({ thread_id: t!.id, author_id: session!.user.id, content: text.trim() })
        if (ec) throw new Error(ec.message)
      } else {
        if (!selBlockId) throw new Error('Selecione um trecho para sugerir.')
        if (substitute && !proposed.trim()) throw new Error('Escreva o texto proposto (ou desmarque "Substituição").')
        if (!substitute && !text.trim()) throw new Error('Escreva a justificativa da sugestão.')
        const { data: cs, error } = await supabase.from('change_sets').insert({
          document_id: documentId, project_id: projectId, author_id: session!.user.id,
          title: 'Sugestão', justification: text.trim(), base_revision_seq: currentRev, status: 'open',
        }).select('id').single()
        if (error) throw new Error(error.message)
        if (substitute && proposed.trim()) {
          const size = pmNodeSize(selContent)
          const hasSub = !!selRange && selRange.end > selRange.start && selRange.end <= size
          // trecho exato: preserva o resto do parágrafo (inclusive a formatação);
          // sem sub-seleção, substitui o bloco inteiro
          const proposedContent = hasSub
            ? pmSplice(selContent, selRange!.start, selRange!.end, proposed)
            : textToPmNode(proposed, selContent)
          const { error: ei } = await supabase.from('change_set_items').insert({
            change_set_id: cs!.id, item_type: 'replace', target_node_id: selBlockId,
            original_content: selContent, proposed_content: proposedContent,
            selection: hasSub ? { start: selRange!.start, end: selRange!.end, quoted: pmTextRange(selContent, selRange!.start, selRange!.end), replacement: proposed } : null,
            order_index: 1,
          })
          if (ei) throw new Error(ei.message)
        }
      }
      setText(''); setProposed(''); setAssignee(''); setDueDate(''); setTaskPublic(false); refresh()
    } catch (e: any) {
      alert(String(e.message).includes('row-level security')
        ? 'Você não tem permissão para isso neste texto, ou o prazo terminou.' : e.message)
    } finally { setBusy(false) }
  }

  // pré-preenche a proposta: só o trecho selecionado (se houver), senão o parágrafo todo
  useEffect(() => {
    if (mode === 'suggest' && selContent) {
      setProposed(selRange && selRange.end > selRange.start
        ? pmTextRange(selContent, selRange.start, selRange.end) : pmText(selContent))
    }
  }, [mode, selBlockId, selRange?.start, selRange?.end])
  // acionado pelo botão "Sugerir" do texto: entra em modo sugestão
  useEffect(() => { if (suggestSignal) setMode('suggest') }, [suggestSignal])

  const quoted = selBlockId ? (selText || (selContent ? pmText(selContent).slice(0, 160) : '')) : ''

  return (
    <div>
      {(canComment || canSuggest) && (
        <div className="composer">
          {selBlockId && (
            <div className="sel-chip">
              <span className="q">“{quoted}”</span>
              <button className="x" title="Comentar no documento em geral (limpar seleção)" onClick={onClearSelection}>✕</button>
            </div>
          )}
          <div className="seg">
            <button className={mode === 'comment' ? 'on' : ''} onClick={() => setMode('comment')}>Comentário</button>
            <button className={mode === 'suggest' ? 'on' : ''} onClick={() => setMode('suggest')}
              title={selBlockId ? 'Propor uma mudança neste trecho' : 'Selecione um trecho para sugerir'}>Sugestão</button>
            <button className={mode === 'task' ? 'on' : ''} onClick={() => setMode('task')}
              title="Delegar uma tarefa com responsável e prazo">Tarefa</button>
          </div>
          {mode === 'suggest' && !selBlockId && (
            <p className="muted small">Selecione um trecho no texto para sugerir uma alteração.</p>
          )}
          <textarea rows={mode === 'comment' ? 2 : 3} value={text} onChange={e => setText(e.target.value)}
            placeholder={mode === 'comment' ? (selBlockId ? 'Comentar o trecho…' : 'Comentário geral…')
              : mode === 'suggest' ? 'Por que mudar? (justificativa)' : 'Descreva a tarefa…'} />
          {mode === 'suggest' && selBlockId && (
            <>
              <label className="check-line">
                <input type="checkbox" checked={substitute} onChange={e => setSubstitute(e.target.checked)} />
                Substituição — {selRange && selRange.end > selRange.start ? 'trocar apenas o trecho selecionado' : 'propor novo texto para o parágrafo'}
              </label>
              {substitute && (
                <textarea rows={3} value={proposed} onChange={e => setProposed(e.target.value)}
                  placeholder="Texto proposto" style={{ fontFamily: 'var(--doc-serif)' }} />
              )}
            </>
          )}
          {mode === 'task' && (
            <>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <select value={assignee} onChange={e => setAssignee(e.target.value)} style={{ flex: 1 }} title="Responsável pela tarefa">
                  <option value="">Sem responsável</option>
                  {members.map(m => <option key={m.id} value={m.id}>{m.display_name}</option>)}
                </select>
                <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={{ width: 150 }} title="Prazo (entra no calendário)" />
              </div>
              <label className="check-line">
                <input type="checkbox" checked={taskPublic} onChange={e => setTaskPublic(e.target.checked)} />
                Visível para qualquer associado (senão, só participantes do projeto)
              </label>
            </>
          )}
          <div className="row between" style={{ marginTop: 7 }}>
            <span className="muted small">{currentRev ? `rev. ${currentRev}` : ''}</span>
            <button className="primary small icon-btn" disabled={busy || (mode === 'suggest' && !selBlockId)}
              title={mode === 'comment' ? 'Publicar comentário' : mode === 'suggest' ? 'Enviar sugestão' : 'Criar tarefa'} onClick={submit}>
              <IconSend /> {mode === 'comment' ? 'Comentar' : mode === 'suggest' ? 'Sugerir' : 'Delegar'}
            </button>
          </div>
        </div>
      )}

      <div className="feed-filter no-print">
        <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')} title="Exibir tudo">Tudo</button>
        <button className={filter === 'task' ? 'on' : ''} onClick={() => setFilter('task')} title="Exibir só tarefas">Tarefas</button>
        <button className={filter === 'comment' ? 'on' : ''} onClick={() => setFilter('comment')} title="Exibir só comentários">Comentários</button>
        <button className={filter === 'suggestion' ? 'on' : ''} onClick={() => setFilter('suggestion')} title="Exibir só sugestões">Sugestões</button>
      </div>

      {feed.filter(f => filter === 'all' || f.kind === filter).length === 0 &&
        <p className="muted small">Nada aqui ainda.</p>}

      {feed.filter(f => filter === 'all' || f.kind === filter).map(f => f.kind === 'comment' ? (
        <div className={`feed-card comment${f.outdated ? ' outdated' : ''}${f.thread.highlighted ? ' highlighted' : ''}`} key={f.thread.id}>
          {f.thread.highlighted && <div className="badge warn" style={{ marginBottom: 6 }}>motivo da recusa</div>}
          {f.thread.anchor?.quoted_text && (
            <div className="orig-quote">“{f.thread.anchor.quoted_text.slice(0, 160)}”{f.outdated && <span className="muted"> · trecho alterado depois</span>}</div>
          )}
          <ThreadHeader thread={f.thread} canModerate={canMerge} onChanged={refresh} />
          <CommentThread thread={f.thread} canComment={canComment} canModerate={canMerge} outdated={f.outdated} onChanged={refresh} />
        </div>
      ) : f.kind === 'suggestion' ? (
        <SuggestionCard key={f.cs.id} cs={f.cs} item={f.item} discussion={f.discussion}
          counts={reactions.get(f.cs.id) ?? {}} mine={myReactions.get(f.cs.id) ?? null}
          canComment={canComment} canMerge={canMerge} projectId={projectId} onChanged={refresh} onMainTextChanged={onMainTextChanged} />
      ) : (
        <TaskCard key={f.task.id} task={f.task} discussion={f.discussion}
          canComment={canComment} canManage={canMerge} onChanged={refresh} />
      ))}
    </div>
  )
}

function TaskCard({ task, discussion, canComment, canManage, onChanged }: {
  task: Task; discussion: Thread[]; canComment: boolean; canManage: boolean; onChanged: () => void
}) {
  const { session } = useAuth()
  const mine = task.created_by === session?.user.id || task.assignee_user_id === session?.user.id
  const overdue = task.due_date && task.status !== 'done' && new Date(task.due_date) < new Date()
  async function setStatus(status: string) {
    const { error } = await supabase.from('tasks').update({ status, updated_at: new Date().toISOString() }).eq('id', task.id)
    if (error) alert(error.message); else onChanged()
  }
  return (
    <div className={`feed-card task${task.status === 'done' ? ' done' : ''}`}>
      <div className="feed-head">
        <span className="row" style={{ gap: 6 }}>
          <Avatar profile={(task as any).creator} />
          <span className="who">Tarefa<span className="when">{fmtSmart(task.created_at)}</span></span>
        </span>
        <span className="badge primary" style={{ fontSize: '.66rem' }}>{task.public ? 'pública' : 'participantes'}</span>
      </div>
      <div className="task-desc">{task.description}</div>
      <div className="task-meta">
        {(task as any).assignee && <span className="badge" title="Responsável">→ {(task as any).assignee.display_name}</span>}
        {task.due_date && <span className={`badge ${overdue ? 'danger' : 'warn'}`} title="Prazo (entra no calendário)">prazo {fmtDate(task.due_date)}</span>}
        {(mine || canManage) ? (
          <select value={task.status} onChange={e => setStatus(e.target.value)} style={{ width: 130, fontSize: '.76rem', padding: '1px 5px' }} title="Situação da tarefa">
            {Object.entries(taskStatusLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        ) : <span className="badge">{taskStatusLabels[task.status]}</span>}
      </div>
      {discussion.map(t => (
        <div key={t.id} style={{ marginTop: 6, borderTop: '1px solid var(--hairline)', paddingTop: 6 }}>
          <CommentThread thread={t} canComment={canComment} canModerate={canManage} onChanged={onChanged} />
        </div>
      ))}
      {canComment && discussion.length === 0 && <NewDiscussion taskId={task.id} projectId={task.project_id} documentId={task.document_id!} onChanged={onChanged} />}
    </div>
  )
}

function ThreadHeader({ thread, canModerate, onChanged }: { thread: Thread; canModerate: boolean; onChanged: () => void }) {
  async function setStatus(status: string) {
    const { error } = await supabase.from('comment_threads').update({ status }).eq('id', thread.id)
    if (error) alert(error.message); else onChanged()
  }
  return (
    <div className="feed-head">
      <span className="muted small">{thread.anchor ? 'no trecho' : 'geral'}{thread.status === 'resolved' ? ' · resolvido' : ''}</span>
      {(canModerate || true) && (
        thread.status === 'resolved'
          ? <button className="quiet small" title="Reabrir conversa" onClick={() => setStatus('reopened')}>reabrir</button>
          : <button className="quiet small" title="Marcar como resolvida" onClick={() => setStatus('resolved')}>resolver</button>
      )}
    </div>
  )
}

function ReactIcons({ csId, projectId, counts, mine, onChanged }: {
  csId: string; projectId: string; counts: Record<string, number>; mine: string | null; onChanged: () => void
}) {
  async function toggle(r: string) {
    try { await setReaction('change_set', csId, projectId, mine === r ? null : r); onChanged() } catch (e: any) { alert(e.message) }
  }
  return (
    <span className="react-icons">
      <button className={`up${mine === 'apoio' ? ' mine' : ''}`} title="Concordo" onClick={() => toggle('apoio')}><IconThumbUp /> {counts['apoio'] || ''}</button>
      <button className={`down${mine === 'discordo' ? ' mine' : ''}`} title="Discordo" onClick={() => toggle('discordo')}><IconThumbDown /> {counts['discordo'] || ''}</button>
      <button className={`warn${mine === 'tenho_ressalvas' ? ' mine' : ''}`} title="Tenho ressalvas" onClick={() => toggle('tenho_ressalvas')}><IconAlert /> {counts['tenho_ressalvas'] || ''}</button>
    </span>
  )
}

function SuggestionCard({ cs, item, discussion, counts, mine, canComment, canMerge, projectId, onChanged, onMainTextChanged }: {
  cs: ChangeSet; item?: ChangeSetItem; discussion: Thread[]
  counts: Record<string, number>; mine: string | null
  canComment: boolean; canMerge: boolean; projectId: string; onChanged: () => void; onMainTextChanged?: () => void
}) {
  const { session } = useAuth()
  const [expanded, setExpanded] = useState(false)
  const [showProp, setShowProp] = useState(false)
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState('')
  const [editProp, setEditProp] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [finalText, setFinalText] = useState('')
  const [msg, setMsg] = useState('')

  const isAuthor = cs.author_id === session?.user.id
  const isOpen = ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict'].includes(cs.status)
  const cls = ['approved', 'integrated', 'partially_integrated'].includes(cs.status) ? 'ok'
    : cs.status === 'in_conflict' ? 'danger' : ['changes_requested', 'in_review'].includes(cs.status) ? 'warn' : ''
  const justif = (cs as any).justification ?? ''
  const long = justif.length > 180

  async function integrate(edited?: string) {
    if (!item) { setMsg('Esta sugestão não tem texto proposto para integrar.'); return }
    try {
      const dec: any = { item_id: item.id, action: 'accept' }
      if (edited !== undefined) dec.edited_content = textToPmNode(edited, item.proposed_content ?? item.original_content)
      const res = await integrateChangeSet(cs.id, [dec])
      if (res.conflicts > 0) {
        const { data } = await supabase.from('merge_conflicts').select('*').eq('change_set_id', cs.id).eq('status', 'open').limit(1).maybeSingle()
        if (data) { setConflict(data as any); setFinalText(pmText((data as any).proposed_content)) }
        setMsg('O trecho mudou — resolva o conflito abaixo.')
      } else { setMsg(''); onChanged(); onMainTextChanged?.() }
      setEditing(false)
    } catch (e: any) { setMsg(e.message) }
  }
  async function doReject() {
    try { await changeSetAction(cs.id, 'reject', rejectReason.trim() || undefined); setRejecting(false); setRejectReason(''); onChanged() }
    catch (e: any) { alert(e.message) }
  }
  async function saveJustif() {
    const { error } = await supabase.from('change_sets').update({ justification: editText.trim(), edited_at: new Date().toISOString() }).eq('id', cs.id)
    if (error) alert(error.message); else { setEditing(false); onChanged() }
  }
  async function resolve(strategy: string) {
    if (!conflict) return
    try {
      const fc = strategy === 'keep_current' || strategy === 'return_to_author' ? null : textToPmNode(finalText, conflict.current_content ?? conflict.proposed_content)
      await resolveConflict(conflict.id, strategy, fc); setConflict(null); setMsg(''); onChanged()
      if (strategy !== 'return_to_author') onMainTextChanged?.()
    } catch (e: any) { alert(e.message) }
  }

  return (
    <div className={`feed-card sug ${cls}`}>
      <div className="feed-head">
        <span className="row" style={{ gap: 6 }}>
          <Avatar profile={(cs as any).author} />
          <span className="who">{(cs as any).author?.display_name}
            <UserActions userId={cs.author_id} name={(cs as any).author?.display_name} />
            <span className="when">{fmtSmart(cs.created_at)}{(cs as any).edited_at && ` · editado em ${fmtSmart((cs as any).edited_at)}`}</span>
          </span>
        </span>
        <span className="badge primary" style={{ fontSize: '.66rem' }}>{changeSetStatusLabels[cs.status] ?? cs.status}</span>
      </div>

      {editing ? (
        <div>
          <textarea rows={3} value={editText} onChange={e => setEditText(e.target.value)} />
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            <button className="primary small" onClick={saveJustif}>Salvar</button>
            <button className="quiet small" onClick={() => setEditing(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <>
          <div className="justif">{expanded || !long ? justif : justif.slice(0, 180) + '…'}</div>
          {long && <button className="ver-mais" onClick={() => setExpanded(!expanded)}>{expanded ? 'ver menos' : 'ver mais'}</button>}
        </>
      )}

      {item && (
        <>
          <button className="ver-mais" onClick={() => setShowProp(!showProp)} style={{ display: 'block' }}>
            {showProp ? 'ocultar proposta' : 'ver proposta de substituição'}
          </button>
          {showProp && ((item as any).selection?.quoted ? (
            <>
              <div className="orig-quote">trocar “{(item as any).selection.quoted}”</div>
              <div className="proposta-box">por “{(item as any).selection.replacement}”</div>
            </>
          ) : (
            <>
              {item.original_content && <div className="orig-quote">atual: {pmText(item.original_content).slice(0, 200)}</div>}
              <div className="proposta-box">{pmText(item.proposed_content)}</div>
            </>
          ))}
        </>
      )}

      {msg && <div className={msg.includes('conflito') || msg.includes('mudou') ? 'error-box' : 'success-box'} style={{ fontSize: '.82rem' }}>{msg}</div>}

      {conflict && (
        <div className="conflict-card diff-stack" style={{ marginTop: 8 }}>
          <div className="lane"><div className="label">Texto atual</div><div className="before">{pmText(conflict.current_content) || '(vazio)'}</div></div>
          <div className="lane"><div className="label">Texto sugerido</div><div className="after">{pmText(conflict.proposed_content) || '(remover)'}</div></div>
          <label>Texto final para integrar</label>
          <textarea rows={6} value={finalText} onChange={e => setFinalText(e.target.value)} style={{ fontFamily: 'var(--doc-serif)' }} />
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="quiet small" title="Manter o texto atual (recusar a mudança)" onClick={() => resolve('keep_current')}>manter atual</button>
            <button className="primary small" title="Integrar o texto final acima" onClick={() => resolve('combine')}>integrar final</button>
            <button className="quiet small" title="Devolver ao autor para atualizar" onClick={() => resolve('return_to_author')}>devolver</button>
          </div>
        </div>
      )}

      <div className="sug-actions">
        <ReactIcons csId={cs.id} projectId={projectId} counts={counts} mine={mine} onChanged={onChanged} />
        <span style={{ flex: 1 }} />
        {canMerge && isOpen && item && !conflict && (
          <>
            <button className="primary small" title="Aprovar e integrar ao texto principal" onClick={() => integrate()}>Aceitar</button>
            <div className="menu-wrap">
              <button className="quiet small icon-btn" title="Mais ações" onClick={() => setMenu(!menu)}><IconMore /></button>
              {menu && (
                <div className="menu-pop" onMouseLeave={() => setMenu(false)}>
                  <button onClick={() => { setMenu(false); setShowProp(true); setEditing(false); setEditProp(pmText(item.proposed_content)) }}>Editar antes de integrar</button>
                  <button onClick={() => { setMenu(false); setRejecting(true) }}>Recusar…</button>
                </div>
              )}
            </div>
          </>
        )}
        {canMerge && isOpen && !item && !conflict && (
          <button className="quiet small" title="Recusar a sugestão" onClick={() => setRejecting(true)}>Recusar</button>
        )}
        {isAuthor && isOpen && !editing && <button className="quiet small" title="Editar a justificativa" onClick={() => { setEditText(justif); setEditing(true) }}>editar</button>}
        {isAuthor && isOpen && <button className="quiet small" title="Retirar a sugestão" onClick={async () => { if (confirm('Retirar a sugestão?')) { await changeSetAction(cs.id, 'withdraw'); onChanged() } }}>retirar</button>}
        {(canMerge || isAuthor) && ['rejected', 'obsolete'].includes(cs.status) && <button className="quiet small" title="Reabrir a sugestão" onClick={async () => { await changeSetAction(cs.id, 'reopen'); onChanged() }}>reabrir</button>}
      </div>

      {editProp !== null && (
        <div style={{ marginTop: 8 }}>
          <label className="small" style={{ fontWeight: 600 }}>Editar o texto proposto antes de integrar</label>
          <textarea rows={4} value={editProp} onChange={e => setEditProp(e.target.value)} style={{ fontFamily: 'var(--doc-serif)' }} />
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            <button className="primary small" onClick={() => { const t = editProp; setEditProp(null); integrate(t) }}>Integrar texto editado</button>
            <button className="quiet small" onClick={() => setEditProp(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {rejecting && (
        <div style={{ marginTop: 8 }}>
          <textarea rows={2} value={rejectReason} onChange={e => setRejectReason(e.target.value)}
            placeholder="Motivo da recusa (opcional — vira um comentário destacado)" />
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            <button className="danger small" onClick={doReject}>Confirmar recusa</button>
            <button className="quiet small" onClick={() => setRejecting(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {discussion.map(t => (
        <div key={t.id} style={{ marginTop: 8, borderTop: '1px solid var(--hairline)', paddingTop: 6 }}>
          <CommentThread thread={t} canComment={canComment} canModerate={canMerge} onChanged={onChanged} />
        </div>
      ))}
      {canComment && discussion.length === 0 && <NewDiscussion csId={cs.id} projectId={projectId} documentId={(cs as any).document_id} onChanged={onChanged} />}
    </div>
  )
}

function NewDiscussion({ csId, taskId, projectId, documentId, onChanged }: { csId?: string; taskId?: string; projectId: string; documentId: string; onChanged: () => void }) {
  const { session } = useAuth()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  async function send() {
    if (!text.trim()) return
    const { data: t, error } = await supabase.from('comment_threads').insert({
      project_id: projectId, document_id: documentId,
      change_set_id: csId ?? null, task_id: taskId ?? null,
      kind: 'comment', scope: csId ? 'change_set' : 'block', created_by: session!.user.id,
    }).select('id').single()
    if (error) { alert(error.message); return }
    await supabase.from('comments').insert({ thread_id: t!.id, author_id: session!.user.id, content: text.trim() })
    setText(''); setOpen(false); onChanged()
  }
  if (!open) return <button className="ver-mais" style={{ marginTop: 6 }} onClick={() => setOpen(true)}>{taskId ? 'comentar nesta tarefa' : 'comentar nesta sugestão'}</button>
  return (
    <div className="chat-input" style={{ marginTop: 6 }}>
      <input placeholder="Comentar a sugestão…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} autoFocus />
      <button className="send-btn" title="Enviar" onClick={send}><IconSend /></button>
    </div>
  )
}
