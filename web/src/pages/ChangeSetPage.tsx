import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { ChangeSet, ChangeSetItem, Review, Conflict, Project, ProjectSettings, ProjectRole } from '../lib/types'
import { fmtDateTime } from '../lib/labels'
import { clientCan } from '../lib/permissions'
import { changeSetAction, integrateChangeSet, resolveConflict, rebaseChangeSet } from '../lib/api'
import { pmText, textToPmNode } from '../editor/blocks'
import { useAuth } from '../auth/AuthContext'
import ThreadPanel from '../components/ThreadPanel'
import ReactionBar from '../components/ReactionBar'
import FollowButton from '../components/FollowButton'
import { CsBadge } from './ProjectPage'

const itemTypeLabels: Record<string, string> = {
  replace: 'Substituição', insert: 'Inclusão', remove: 'Remoção',
  move: 'Movimentação', split: 'Divisão', merge: 'União', new_section: 'Nova seção',
}
const itemStatusLabels: Record<string, string> = {
  proposed: 'Proposta', accepted: 'Aceita', accepted_edited: 'Aceita com edição',
  rejected: 'Recusada', conflicted: 'Em conflito', withdrawn: 'Retirada',
}

export default function ChangeSetPage() {
  const { changeSetId } = useParams()
  const { session } = useAuth()
  const [cs, setCs] = useState<(ChangeSet & { author?: any; doc?: any }) | null>(null)
  const [items, setItems] = useState<ChangeSetItem[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [project, setProject] = useState<Project | null>(null)
  const [settings, setSettings] = useState<ProjectSettings | null>(null)
  const [myRole, setMyRole] = useState<ProjectRole | null>(null)
  const [currentNodes, setCurrentNodes] = useState<Map<string, any>>(new Map())
  const [decisions, setDecisions] = useState<Record<string, { action: 'accept' | 'reject'; edited?: string }>>({})
  const [reviewComment, setReviewComment] = useState('')
  const [msg, setMsg] = useState('')

  async function load() {
    const { data: c } = await supabase.from('change_sets')
      .select('*, author:profiles!change_sets_author_id_fkey(*), doc:documents!change_sets_document_id_fkey(id,title)')
      .eq('id', changeSetId!).maybeSingle()
    if (!c) { setCs(null); return }
    setCs(c as any)
    const [{ data: it }, { data: rv }, { data: cf }, { data: p }, { data: s }] = await Promise.all([
      supabase.from('change_set_items').select('*').eq('change_set_id', changeSetId!).order('order_index'),
      supabase.from('change_set_reviews').select('*, reviewer:profiles!change_set_reviews_reviewer_id_fkey(*)')
        .eq('change_set_id', changeSetId!).order('created_at', { ascending: false }),
      supabase.from('merge_conflicts').select('*').eq('change_set_id', changeSetId!).eq('status', 'open'),
      supabase.from('projects').select('*').eq('id', c.project_id).maybeSingle(),
      supabase.from('project_settings').select('*').eq('project_id', c.project_id).maybeSingle(),
    ])
    setItems(it ?? []); setReviews((rv as any) ?? []); setConflicts(cf ?? [])
    setProject(p); setSettings(s)
    if (p) {
      if (p.owner_id === session?.user.id) setMyRole('owner')
      else {
        const { data: m } = await supabase.from('project_members').select('role')
          .eq('project_id', p.id).eq('user_id', session!.user.id).eq('status', 'active').maybeSingle()
        setMyRole((m?.role as ProjectRole) ?? null)
      }
    }
    const targetIds = (it ?? []).map(i => i.target_node_id).filter(Boolean) as string[]
    if (targetIds.length) {
      const { data: ns } = await supabase.from('document_nodes').select('id, content, status').in('id', targetIds)
      setCurrentNodes(new Map((ns ?? []).map(n => [n.id, n])))
    }
  }
  useEffect(() => { load() }, [changeSetId])

  if (!cs) return <div className="card"><p>Sugestão não encontrada ou sem acesso.</p></div>
  if (!project) return <p className="muted">Carregando…</p>

  const isAuthor = cs.author_id === session?.user.id
  const canReview = clientCan(myRole, settings, 'review') && !isAuthor
  const canMerge = clientCan(myRole, settings, 'merge')
  const isOpen = ['open', 'in_review', 'changes_requested', 'approved', 'in_conflict'].includes(cs.status)
  const pendingItems = items.filter(i => i.status === 'proposed')

  async function act(action: string, askReason = false) {
    let reason: string | undefined
    if (askReason) {
      const r = prompt('Motivo da recusa (opcional — vira um comentário destacado):')
      if (r === null) return // cancelou
      reason = r.trim() || undefined
    }
    try { await changeSetAction(cs!.id, action, reason); setMsg(''); load() } catch (e: any) { setMsg(e.message) }
  }

  async function sendReview(verdict: string) {
    const { error } = await supabase.from('change_set_reviews').insert({
      change_set_id: cs!.id, reviewer_id: session!.user.id, verdict, comment: reviewComment,
    })
    if (error) setMsg(error.message)
    else { setReviewComment(''); load() }
  }

  async function doIntegrate() {
    const decided = pendingItems.map(i => {
      const d = decisions[i.id] ?? { action: 'accept' as const }
      const out: any = { item_id: i.id, action: d.action }
      if (d.action === 'accept' && d.edited !== undefined && d.edited !== pmText(i.proposed_content)) {
        out.edited_content = textToPmNode(d.edited, i.proposed_content ?? i.original_content)
        out.action = 'accept'
      }
      return out
    })
    if (decided.length === 0) { setMsg('Nada a integrar.'); return }
    try {
      const res = await integrateChangeSet(cs!.id, decided)
      setMsg(res.conflicts > 0
        ? `${res.accepted} integrada(s), ${res.rejected} recusada(s) — ${res.conflicts} conflito(s) exigem decisão humana abaixo.`
        : `Integração concluída: ${res.accepted} aceita(s), ${res.rejected} recusada(s).`)
      load()
    } catch (e: any) { setMsg(e.message) }
  }

  async function doRebase() {
    const updated = items.filter(i => i.target_node_id).map(i => ({
      id: i.id,
      original_content: currentNodes.get(i.target_node_id!)?.content ?? i.original_content,
      proposed_content: i.proposed_content,
    }))
    try { await rebaseChangeSet(cs!.id, updated); setMsg('Sugestão atualizada para o texto atual. A discussão anterior foi preservada; aprovações precisam ser refeitas.'); load() }
    catch (e: any) { setMsg(e.message) }
  }

  return (
    <div className="editor-layout no-panel" style={{ gridTemplateColumns: '1fr 340px' }}>
      <div>
        <div className="muted small">
          <Link to={`/projetos/${project.id}`}>{project.name}</Link> · <Link to={`/documentos/${cs.document_id}`}>{cs.doc?.title}</Link>
        </div>
        <div className="row between">
          <h1>{cs.title}</h1>
          <FollowButton subjectType="change_set" subjectId={cs.id} projectId={project.id} />
        </div>
        <div className="row">
          <CsBadge status={cs.status} />
          <span className="muted small">por {cs.author?.display_name} · {fmtDateTime(cs.created_at)} · base: revisão {cs.base_revision_seq}</span>
        </div>
        {(cs as any).summary && <p style={{ marginTop: 6, fontSize: '.95rem' }}>{(cs as any).summary}</p>}
        {cs.justification && (
          <div className="card" style={{ marginTop: 10 }}>
            <strong className="small">Justificativa</strong>
            <p style={{ margin: '4px 0 0' }}>{cs.justification}</p>
          </div>
        )}

        {cs.status === 'in_conflict' && conflicts.length === 0 && (
          <div className="error-box">
            Esta sugestão foi criada sobre uma versão anterior e o trecho relacionado mudou.
            {isAuthor && <> Você pode <button className="ghost small" onClick={doRebase}>atualizar a sugestão</button> para o texto atual (a discussão é preservada) ou <button className="ghost small" onClick={() => act('mark_obsolete')}>encerrá-la como obsoleta</button>.</>}
          </div>
        )}

        <h2>Mudanças propostas</h2>
        {items.map(i => {
          const cur = i.target_node_id ? currentNodes.get(i.target_node_id) : null
          const baseChanged = cur && i.original_content && JSON.stringify(cur.content) !== JSON.stringify(i.original_content)
          const d = decisions[i.id]
          return (
            <div className="card" key={i.id}>
              <div className="row between">
                <span className="row">
                  <span className="badge primary">{itemTypeLabels[i.item_type]}</span>
                  <span className={`badge ${['accepted', 'accepted_edited'].includes(i.status) ? 'ok' : i.status === 'rejected' ? 'danger' : i.status === 'conflicted' ? 'warn' : ''}`}>
                    {itemStatusLabels[i.status]}
                  </span>
                  {i.integrated_revision_seq && <span className="badge ok">entrou na revisão {i.integrated_revision_seq}</span>}
                </span>
                {baseChanged && i.status === 'proposed' && <span className="badge warn" title="O trecho foi alterado no texto principal desde que a sugestão foi criada">Trecho mudou no texto principal</span>}
              </div>
              <div className="block-diff">
                <div>
                  <div className="label">{i.item_type === 'insert' ? 'Posição' : 'Trecho original'}</div>
                  <div className="before">{i.original_content ? pmText(i.original_content) : i.item_type === 'insert' ? '(inserir após o trecho de referência)' : '(vazio)'}</div>
                </div>
                <div>
                  <div className="label">{i.item_type === 'remove' ? 'Proposta' : 'Trecho proposto'}</div>
                  <div className="after">{i.item_type === 'remove' ? '(remover o trecho)' : pmText(i.proposed_content)}</div>
                </div>
              </div>
              {canMerge && isOpen && i.status === 'proposed' && (
                <div style={{ marginTop: 8 }}>
                  <div className="row">
                    <label className="row" style={{ margin: 0, fontWeight: 400 }}>
                      <input type="radio" style={{ width: 'auto' }} checked={(d?.action ?? 'accept') === 'accept'}
                        onChange={() => setDecisions({ ...decisions, [i.id]: { ...d, action: 'accept' } })} /> Aceitar
                    </label>
                    <label className="row" style={{ margin: 0, fontWeight: 400 }}>
                      <input type="radio" style={{ width: 'auto' }} checked={d?.action === 'reject'}
                        onChange={() => setDecisions({ ...decisions, [i.id]: { ...d, action: 'reject' } })} /> Recusar esta parte
                    </label>
                  </div>
                  {(d?.action ?? 'accept') === 'accept' && i.item_type !== 'remove' && (
                    <>
                      <label>Editar antes de integrar <span className="hint">(opcional)</span></label>
                      <textarea rows={3} value={d?.edited ?? pmText(i.proposed_content)}
                        onChange={e => setDecisions({ ...decisions, [i.id]: { action: 'accept', edited: e.target.value } })} />
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {conflicts.length > 0 && (
          <>
            <h2>Conflitos — decisão humana obrigatória</h2>
            {conflicts.map(c => <ConflictCard key={c.id} conflict={c} onResolved={load} />)}
          </>
        )}

        {msg && <div className={msg.includes('concluída') || msg.includes('atualizada') ? 'success-box' : 'error-box'}>{msg}</div>}

        <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
          {canMerge && isOpen && pendingItems.length > 0 && (
            <button className="primary" title="Aplicar ao texto principal as mudanças marcadas como aceitas" onClick={doIntegrate}>Integrar mudanças aceitas</button>
          )}
          {canMerge && isOpen && <button className="danger" title="Recusar a sugestão — a proposta e o motivo ficam no histórico" onClick={() => act('reject', true)}>Recusar…</button>}
          {isAuthor && isOpen && <button title="Retirar sua sugestão (ela permanece no histórico)" onClick={() => act('withdraw')}>Retirar sugestão</button>}
          {isAuthor && cs.status === 'in_conflict' && conflicts.length === 0 && <button title="Reaplicar a sugestão sobre o texto atual, preservando a discussão" onClick={doRebase}>Atualizar para o texto atual</button>}
          {(canMerge || isAuthor) && ['rejected', 'obsolete', 'withdrawn'].includes(cs.status) && (
            <button title="Reabrir esta sugestão para discussão" onClick={() => act('reopen')}>Reabrir</button>
          )}
        </div>

        <h2>Pareceres de revisão</h2>
        {reviews.length === 0 && <p className="muted">Nenhum parecer ainda.</p>}
        {reviews.map(r => (
          <div className="thread" key={r.id} style={{ opacity: r.invalidated ? .55 : 1 }}>
            <strong>{r.reviewer?.display_name}</strong>{' '}
            <span className={`badge ${r.verdict === 'approve' ? 'ok' : r.verdict === 'request_changes' ? 'warn' : 'danger'}`}>
              {r.verdict === 'approve' ? 'Aprovou' : r.verdict === 'request_changes' ? 'Pediu ajustes' : 'Recomendou rejeição'}
            </span>
            {r.invalidated && <span className="badge">invalidado por atualização</span>}
            <span className="muted small"> · {fmtDateTime(r.created_at)}</span>
            {r.comment && <div>{r.comment}</div>}
          </div>
        ))}
        {canReview && isOpen && (
          <div className="card">
            <strong className="small">Seu parecer</strong>
            <textarea rows={2} value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Comentário do parecer (opcional)" />
            <div className="row" style={{ marginTop: 8 }}>
              <button className="primary small" title="Aprovar esta sugestão como revisor" onClick={() => sendReview('approve')}>Aprovar</button>
              <button className="small" title="Devolver ao autor pedindo ajustes" onClick={() => sendReview('request_changes')}>Pedir ajustes</button>
              <button className="danger small" title="Recomendar a rejeição (quem decide é o responsável)" onClick={() => sendReview('recommend_reject')}>Recomendar rejeição</button>
            </div>
            {settings?.approval_required && <p className="muted small" style={{ marginTop: 6 }}>
              Este projeto exige {settings.approvals_needed} aprovação(ões) para integrar. Autoaprovação não é permitida.
            </p>}
          </div>
        )}
      </div>

      <div className="side-panel">
        <strong className="small">Reações da comunidade</strong>
        <p className="muted small" style={{ margin: '2px 0 6px' }}>Termômetro identificado — não substitui revisão nem decisão formal.</p>
        <ReactionBar subjectType="change_set" subjectId={cs.id} projectId={project.id} />
        <div style={{ marginTop: 14 }}>
          <strong className="small">Discussão</strong>
          <ThreadPanel projectId={project.id} changeSetId={cs.id} canComment={clientCan(myRole, settings, 'comment', true)} />
        </div>
      </div>
    </div>
  )
}

// Tela de resolução (docs/merge-conflicts.md §3): texto atual, sugerido e final editável
function ConflictCard({ conflict, onResolved }: { conflict: Conflict; onResolved: () => void }) {
  const [finalText, setFinalText] = useState(pmText(conflict.proposed_content))
  const [busy, setBusy] = useState(false)

  // textOverride evita usar estado defasado (ex.: "Aceitar o sugerido" integra o texto
  // proposto, e não o que estiver no campo editável)
  async function resolve(strategy: string, textOverride?: string) {
    setBusy(true)
    try {
      const finalContent = strategy === 'keep_current' || strategy === 'return_to_author'
        ? null
        : textToPmNode(textOverride ?? finalText, conflict.current_content ?? conflict.proposed_content)
      await resolveConflict(conflict.id, strategy, finalContent)
      onResolved()
    } catch (e: any) { alert(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="conflict-card diff-stack">
      <div className="lane">
        <div className="label">Texto atual</div>
        <div className="before">{pmText(conflict.current_content) || '(vazio)'}</div>
      </div>
      <div className="lane">
        <div className="label">Texto sugerido</div>
        <div className="after">{pmText(conflict.proposed_content) || '(remover)'}</div>
      </div>
      <label>Texto final para integrar</label>
      <textarea rows={6} value={finalText} onChange={e => setFinalText(e.target.value)} style={{ fontFamily: 'var(--doc-serif)' }} />
      <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <button disabled={busy} title="Recusar esta parte e manter o texto como está" onClick={() => resolve('keep_current')}>Manter o texto atual</button>
        <button disabled={busy} title="Substituir pelo texto sugerido" onClick={() => { const t = pmText(conflict.proposed_content); setFinalText(t); resolve('accept_proposed', t) }}>Aceitar o sugerido</button>
        <button className="primary" disabled={busy} title="Integrar o texto do campo acima (sua redação final)" onClick={() => resolve('combine')}>Integrar o texto final</button>
        <button disabled={busy} title="Devolver ao autor para atualizar a proposta" onClick={() => resolve('return_to_author')}>Devolver ao autor</button>
      </div>
    </div>
  )
}
