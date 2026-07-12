import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Thread, Comment } from '../lib/types'
import { fmtDateTime } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from './Avatar'
import { IconSend } from './icons'

// G6: links clicáveis; referências internas a trechos viram chips legíveis
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+|@[\wÀ-ú.]+)/g)
  return (
    <>
      {parts.map((p, i) => {
        if (/^@/.test(p)) return <span key={i} className="mention">{p}</span>
        if (!/^https?:\/\//.test(p)) return <span key={i}>{p}</span>
        const isInternal = p.startsWith(window.location.origin) && p.includes('/documentos/')
        if (isInternal) {
          const path = p.slice(window.location.origin.length)
          return <a key={i} className="ref-link" href={path}>→ trecho do documento</a>
        }
        return <a key={i} href={p} target="_blank" rel="noreferrer">{p}</a>
      })}
    </>
  )
}

function Bubble({ c }: { c: Comment }) {
  return (
    <div className="chat-msg">
      <Avatar profile={c.author} />
      <div className="bubble">
        <span className="who">{c.author?.display_name}<span className="when">{fmtDateTime(c.created_at)}</span></span>
        <div className="text"><RichText text={c.content} /></div>
      </div>
    </div>
  )
}

function ChatInput({ value, placeholder, title, onChange, onSend }: {
  value: string; placeholder: string; title: string
  onChange: (v: string) => void; onSend: () => void
}) {
  return (
    <div className="chat-input">
      <input placeholder={placeholder} value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && onSend()} />
      <button className="send-btn" title={title} onClick={onSend}><IconSend /></button>
    </div>
  )
}

// Estrutura: Comentário ao texto → respostas (1º nível) → respostas das respostas
// (subnível, com @menção; sem aninhamento além disso). Conversas ordenadas pela
// movimentação mais recente. Conversas sobre texto desatualizado ganham fundo distinto.
export default function ThreadPanel({ projectId, documentId, changeSetId, nodeId, quotedText, canComment, currentRev, nodeLastRev, onChange }: {
  projectId: string
  documentId?: string
  changeSetId?: string
  nodeId?: string | null
  quotedText?: string
  canComment: boolean
  currentRev?: number
  nodeLastRev?: number
  onChange?: () => void
}) {
  const { session } = useAuth()
  const [threads, setThreads] = useState<Thread[]>([])
  const [text, setText] = useState('')
  const [bottomText, setBottomText] = useState<Record<string, string>>({})
  const [subText, setSubText] = useState<Record<string, string>>({})
  const [subInput, setSubInput] = useState<Record<string, { parentId: string; mention?: string } | null>>({})
  const [expandedSubs, setExpandedSubs] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState<'atual' | 'todos'>('atual')

  async function load() {
    let q = supabase.from('comment_threads')
      .select('*, creator:profiles!comment_threads_created_by_fkey(*), comments(*, author:profiles!comments_author_id_fkey(*)), anchor:comment_anchors(*)')
    if (changeSetId) q = q.eq('change_set_id', changeSetId)
    else if (documentId) q = q.eq('document_id', documentId).is('change_set_id', null)
    const { data } = await q
    let list = ((data as any[]) ?? []).map(t => ({
      ...t,
      anchor: Array.isArray(t.anchor) ? t.anchor[0] : t.anchor,
      comments: (t.comments ?? []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)),
    }))
    if (nodeId) list = list.filter(t => t.anchor?.node_id === nodeId)
    // movimentação mais recente primeiro
    const lastActivity = (t: any) => t.comments?.length ? t.comments[t.comments.length - 1].created_at : t.created_at
    list.sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)))
    setThreads(list)
  }
  useEffect(() => { load() }, [documentId, changeSetId, nodeId])

  const hasRevContext = !!documentId && nodeLastRev !== undefined
  function isOutdated(t: Thread): boolean {
    const rev = (t.anchor as any)?.anchored_rev
    return hasRevContext && rev != null && nodeLastRev != null && rev < nodeLastRev
  }

  const visible = (filter === 'atual' && hasRevContext)
    ? threads.filter(t => !isOutdated(t))
    : threads
  const outdatedCount = threads.filter(isOutdated).length

  async function createThread() {
    if (!text.trim()) return
    const { data: t, error } = await supabase.from('comment_threads').insert({
      project_id: projectId,
      document_id: documentId ?? null,
      change_set_id: changeSetId ?? null,
      kind: 'comment',
      scope: nodeId ? (quotedText ? 'anchored' : 'block') : (changeSetId ? 'change_set' : 'document'),
      created_by: session!.user.id,
    }).select('id').single()
    if (error) { alert(error.message); return }
    if (nodeId) {
      await supabase.from('comment_anchors').insert({
        thread_id: t!.id, node_id: nodeId, quoted_text: quotedText ?? '',
        anchored_rev: currentRev ?? null,
      })
    }
    await supabase.from('comments').insert({ thread_id: t!.id, author_id: session!.user.id, content: text.trim() })
    setText(''); load(); onChange?.()
  }

  async function send(threadId: string, content: string, replyTo: string | null, mention?: string) {
    const body = content.trim()
    if (!body) return
    const { error } = await supabase.from('comments').insert({
      thread_id: threadId, author_id: session!.user.id,
      content: mention ? `@${mention} ${body}` : body,
      reply_to: replyTo,
    })
    if (error) { alert(error.message); return }
    load(); onChange?.()
  }

  async function setStatus(t: Thread, status: string) {
    const { error } = await supabase.from('comment_threads').update({ status }).eq('id', t.id)
    if (error) alert(error.message); else { load(); onChange?.() }
  }

  async function repositionHere(t: Thread) {
    if (!nodeId) return
    const { error } = await supabase.from('comment_anchors')
      .update({ node_id: nodeId, anchor_status: 'attached', anchored_rev: currentRev ?? null, updated_at: new Date().toISOString() })
      .eq('thread_id', t.id)
    if (error) alert(error.message); else load()
  }

  function openSubInput(threadId: string, parentId: string, mention?: string) {
    setSubInput(s => ({ ...s, [threadId]: { parentId, mention } }))
    setExpandedSubs(e => new Set(e).add(parentId))
  }

  return (
    <div>
      {hasRevContext && threads.length > 0 && (
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="rev-filter">
            <button className={filter === 'atual' ? 'on' : ''} title="Mostrar apenas conversas sobre o texto atual"
              onClick={() => setFilter('atual')}>Texto atual</button>
            <button className={filter === 'todos' ? 'on' : ''} title="Mostrar também conversas sobre versões anteriores do trecho"
              onClick={() => setFilter('todos')}>Todos{outdatedCount ? ` (+${outdatedCount})` : ''}</button>
          </span>
        </div>
      )}

      {canComment && (
        <div className="card" style={{ padding: 10 }}>
          {nodeId && quotedText && <div className="thread quoted" style={{ margin: 0, marginBottom: 6 }}>“{quotedText.slice(0, 140)}”</div>}
          <textarea rows={2} value={text} onChange={e => setText(e.target.value)}
            placeholder={nodeId ? 'Comentar o trecho selecionado…' : 'Comentário geral…'} />
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="muted small">{hasRevContext ? `no texto atual (rev. ${currentRev})` : ''}</span>
            <button className="primary small icon-btn" title="Publicar comentário" onClick={createThread}><IconSend /> Comentar</button>
          </div>
        </div>
      )}

      {visible.length === 0 && <p className="muted small">{nodeId ? 'Sem comentários neste trecho.' : 'Sem comentários.'}</p>}

      {visible.map(t => {
        const outdated = isOutdated(t)
        const rev = (t.anchor as any)?.anchored_rev
        const cs = t.comments ?? []
        const root = cs.find(c => !c.reply_to) ?? cs[0]
        const byId = new Map(cs.map(c => [c.id, c]))
        const firstLevel: Comment[] = []
        const subs = new Map<string, Comment[]>()
        for (const c of cs) {
          if (!root || c.id === root.id) continue
          if (!c.reply_to || c.reply_to === root.id) { firstLevel.push(c); continue }
          const parent = byId.get(c.reply_to)
          const key = parent && parent.reply_to && parent.reply_to !== root.id ? parent.reply_to : c.reply_to
          const arr = subs.get(key) ?? []
          arr.push(c); subs.set(key, arr)
        }
        const active = subInput[t.id]
        const canWrite = canComment && t.status !== 'resolved' && !outdated

        return (
          <div className={`thread${t.status === 'resolved' ? ' resolved' : ''}${outdated ? ' outdated' : ''}`} key={t.id}>
            <div className="row between">
              <span className="row" style={{ gap: 4 }}>
                {outdated && <span className="badge rev-old" title="O trecho mudou desde esta conversa — ela permanece ligada à revisão original">rev. {rev} · texto anterior</span>}
                {t.anchor?.anchor_status === 'needs_repositioning' && <span className="badge warn" title="O texto original foi alterado ou removido">reposicionar</span>}
              </span>
              <span className="row" style={{ gap: 2 }}>
                {t.status === 'resolved'
                  ? <button className="quiet small" title="Reabrir esta conversa" onClick={() => setStatus(t, 'reopened')}>Reabrir</button>
                  : <button className="quiet small" title="Marcar conversa como resolvida" onClick={() => setStatus(t, 'resolved')}>Resolver</button>}
              </span>
            </div>
            {t.anchor?.quoted_text && <div className="quoted">“{t.anchor.quoted_text.slice(0, 180)}”</div>}
            {t.anchor?.anchor_status === 'needs_repositioning' && nodeId && !outdated && (
              <div className="row" style={{ marginBottom: 4 }}>
                <button className="small" title="Vincular esta conversa ao trecho selecionado agora" onClick={() => repositionHere(t)}>Reposicionar aqui</button>
                <button className="quiet small" title="Encerrar como obsoleta (o trecho original não existe mais)" onClick={() => setStatus(t, 'obsolete')}>Marcar obsoleto</button>
              </div>
            )}

            {root && <Bubble c={root} />}

            {firstLevel.map(m => {
              const mySubs = subs.get(m.id) ?? []
              const open = expandedSubs.has(m.id)
              return (
                <div className="chat-replies" key={m.id}>
                  <Bubble c={m} />
                  <div className="msg-actions">
                    {canWrite && <button title="Responder a esta mensagem" onClick={() => openSubInput(t.id, m.id)}>responder</button>}
                    {mySubs.length > 0 && (
                      <button title={open ? 'Ocultar as respostas desta mensagem' : 'Exibir as respostas desta mensagem'}
                        onClick={() => setExpandedSubs(e => { const n = new Set(e); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n })}>
                        {open ? 'ocultar respostas' : `ver respostas (${mySubs.length})`}
                      </button>
                    )}
                  </div>
                  {open && (
                    <div className="chat-sub">
                      {mySubs.map(sm => (
                        <div key={sm.id}>
                          <Bubble c={sm} />
                          <div className="msg-actions" style={{ marginLeft: 34 }}>
                            {canWrite && <button title={`Responder mencionando ${sm.author?.display_name?.split(' ')[0]}`}
                              onClick={() => openSubInput(t.id, m.id, sm.author?.display_name?.split(' ')[0])}>responder</button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {active?.parentId === m.id && canWrite && (
                    <div className="chat-sub">
                      <ChatInput value={subText[m.id] ?? ''}
                        placeholder={active.mention ? `Responder com @${active.mention}…` : 'Responder…'}
                        title="Enviar resposta"
                        onChange={v => setSubText(s => ({ ...s, [m.id]: v }))}
                        onSend={async () => {
                          await send(t.id, subText[m.id] ?? '', m.id, active.mention)
                          setSubText(s => ({ ...s, [m.id]: '' }))
                          setSubInput(s => ({ ...s, [t.id]: null }))
                          setExpandedSubs(e => new Set(e).add(m.id))
                        }} />
                    </div>
                  )}
                </div>
              )
            })}

            {canWrite && root && (
              <ChatInput value={bottomText[t.id] ?? ''}
                placeholder="Responder comentário…"
                title="Enviar resposta ao comentário"
                onChange={v => setBottomText(s => ({ ...s, [t.id]: v }))}
                onSend={async () => {
                  await send(t.id, bottomText[t.id] ?? '', root.id)
                  setBottomText(s => ({ ...s, [t.id]: '' }))
                }} />
            )}
            {outdated && canComment && (
              <p className="muted small" style={{ margin: '6px 0 0' }}>
                O trecho mudou desde esta conversa. Para falar do texto atual, use a caixa acima.
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
