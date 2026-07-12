import { useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Thread, Comment } from '../lib/types'
import { fmtSmart } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from './Avatar'
import UserActions from './UserActions'
import { IconSend } from './icons'

export function RichText({ text }: { text: string }) {
  // menção alinhada ao servidor (notify_mentions): letras/números/_ — sem ponto
  const parts = text.split(/(https?:\/\/[^\s]+|@[\wÀ-ÿ]+)/g)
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

export function ChatInput({ value, placeholder, title, onChange, onSend }: {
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

function Bubble({ c, canModerate, onChanged }: { c: Comment; canModerate: boolean; onChanged: () => void }) {
  const { session } = useAuth()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.content)
  const mine = c.author_id === session?.user.id
  const removed = (c as any).status === 'removed'

  async function save() {
    const { error } = await supabase.from('comments')
      .update({ content: draft.trim(), edited_at: new Date().toISOString() }).eq('id', c.id)
    if (error) { alert(error.message); return }
    setEditing(false); onChanged()
  }
  async function remove() {
    if (!confirm('Apagar este comentário?')) return
    const { error } = await supabase.from('comments').update({ status: 'removed' }).eq('id', c.id)
    if (error) alert(error.message); else onChanged()
  }

  if (removed) return (
    <div className="chat-msg"><Avatar profile={undefined} />
      <div className="bubble"><div className="text muted" style={{ fontStyle: 'italic' }}>comentário removido</div></div>
    </div>
  )

  return (
    <div className="chat-msg">
      <Avatar profile={c.author} />
      <div className="bubble">
        <span className="who">
          {c.author?.display_name}
          {!mine && <UserActions userId={c.author_id} name={c.author?.display_name} />}
          <span className="when">{fmtSmart(c.created_at)}{(c as any).edited_at && ` · editado em ${fmtSmart((c as any).edited_at)}`}</span>
        </span>
        {editing ? (
          <div>
            <textarea rows={2} value={draft} onChange={e => setDraft(e.target.value)} style={{ fontSize: '.87rem' }} />
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              <button className="primary small" onClick={save}>Salvar</button>
              <button className="quiet small" onClick={() => { setDraft(c.content); setEditing(false) }}>Cancelar</button>
            </div>
          </div>
        ) : (
          <>
            <div className="text"><RichText text={c.content} /></div>
            {(mine || canModerate) && (
              <span className="bubble-tools">
                {mine && <button title="Editar seu comentário" onClick={() => setEditing(true)}>editar</button>}
                {(mine || canModerate) && <button title={canModerate && !mine ? 'Moderar: apagar comentário' : 'Apagar seu comentário'} onClick={remove}>apagar</button>}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// Conversa em até 3 níveis: raiz → respostas → subnível (com @menção, sem aninhar mais).
export function CommentThread({ thread, canComment, canModerate, outdated, onChanged }: {
  thread: Thread; canComment: boolean; canModerate: boolean; outdated?: boolean; onChanged: () => void
}) {
  const { session } = useAuth()
  const [bottom, setBottom] = useState('')
  const [subText, setSubText] = useState<Record<string, string>>({})
  const [subInput, setSubInput] = useState<{ parentId: string; mention?: string } | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const all = thread.comments ?? []
  const root = all.find(c => !c.reply_to) ?? all[0]
  const byId = new Map(all.map(c => [c.id, c]))
  const firstLevel: Comment[] = []
  const subs = new Map<string, Comment[]>()
  for (const c of all) {
    if (!root || c.id === root.id) continue
    if (!c.reply_to || c.reply_to === root.id) { firstLevel.push(c); continue }
    const parent = byId.get(c.reply_to)
    const key = parent && parent.reply_to && parent.reply_to !== root.id ? parent.reply_to : c.reply_to
    ;(subs.get(key) ?? subs.set(key, []).get(key)!).push(c)
  }

  async function send(content: string, replyTo: string | null, mention?: string) {
    const body = content.trim()
    if (!body) return
    const { error } = await supabase.from('comments').insert({
      thread_id: thread.id, author_id: session!.user.id,
      content: mention ? `@${mention} ${body}` : body, reply_to: replyTo,
    })
    if (error) { alert(error.message); return }
    onChanged()
  }
  const canWrite = canComment && thread.status !== 'resolved' && !outdated

  return (
    <div>
      {root && <Bubble c={root} canModerate={canModerate} onChanged={onChanged} />}
      {firstLevel.map(m => {
        const mySubs = subs.get(m.id) ?? []
        const open = expanded.has(m.id)
        return (
          <div className="chat-replies" key={m.id}>
            <Bubble c={m} canModerate={canModerate} onChanged={onChanged} />
            <div className="msg-actions">
              {canWrite && <button onClick={() => { setSubInput({ parentId: m.id }); setExpanded(e => new Set(e).add(m.id)) }}>responder</button>}
              {mySubs.length > 0 && (
                <button onClick={() => setExpanded(e => { const n = new Set(e); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n })}>
                  {open ? 'ocultar respostas' : `ver respostas (${mySubs.length})`}
                </button>
              )}
            </div>
            {open && (
              <div className="chat-sub">
                {mySubs.map(sm => (
                  <div key={sm.id}>
                    <Bubble c={sm} canModerate={canModerate} onChanged={onChanged} />
                    <div className="msg-actions" style={{ marginLeft: 34 }}>
                      {canWrite && <button onClick={() => setSubInput({ parentId: m.id, mention: sm.author?.display_name?.split(' ')[0] })}>responder</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {subInput?.parentId === m.id && canWrite && (
              <div className="chat-sub">
                <ChatInput value={subText[m.id] ?? ''}
                  placeholder={subInput.mention ? `Responder com @${subInput.mention}…` : 'Responder…'}
                  title="Enviar resposta"
                  onChange={v => setSubText(s => ({ ...s, [m.id]: v }))}
                  onSend={async () => { await send(subText[m.id] ?? '', m.id, subInput.mention); setSubText(s => ({ ...s, [m.id]: '' })); setSubInput(null) }} />
              </div>
            )}
          </div>
        )
      })}
      {canWrite && root && (
        <ChatInput value={bottom} placeholder="Responder comentário…" title="Enviar resposta"
          onChange={setBottom} onSend={async () => { await send(bottom, root.id); setBottom('') }} />
      )}
    </div>
  )
}
