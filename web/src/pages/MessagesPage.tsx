import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { rpc, ilikePattern, myBlockedIds } from '../lib/api'
import { fmtSmart } from '../lib/labels'
import { useAuth } from '../auth/AuthContext'
import Avatar from '../components/Avatar'
import UserActions from '../components/UserActions'
import { IconSend } from '../components/icons'

interface Conversation { peer_id: string; peer_name: string; peer_photo: string | null; last_content: string; last_at: string; unread: number }
interface DM { id: string; sender_id: string; recipient_id: string; content: string; created_at: string; read_at: string | null }

export default function MessagesPage() {
  const { session } = useAuth()
  const uid = session!.user.id
  const [convos, setConvos] = useState<Conversation[]>([])
  const [peer, setPeer] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<DM[]>([])
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<{ id: string; display_name: string; mb_number: string | null; photo_url: string | null }[]>([])
  const bottomRef = useRef<HTMLDivElement | null>(null)

  async function loadConvos() {
    const data = await rpc<Conversation[]>('dm_conversations', {})
    setConvos(data ?? [])
  }
  useEffect(() => { loadConvos() }, [])

  // chegada via menu "⋯ → Mensagem privada" (?para=<userId>)
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const target = params.get('para')
    if (!target || target === uid) return
    supabase.from('profiles').select('id, display_name, photo_url').eq('id', target).maybeSingle()
      .then(({ data }) => {
        if (data) openConvo({ peer_id: data.id, peer_name: data.display_name, peer_photo: data.photo_url, last_content: '', last_at: '', unread: 0 })
        setParams({}, { replace: true })
      })
  }, [params])

  async function openConvo(c: Conversation) {
    setPeer(c)
    const { data } = await supabase.from('direct_messages').select('*')
      .or(`and(sender_id.eq.${uid},recipient_id.eq.${c.peer_id}),and(sender_id.eq.${c.peer_id},recipient_id.eq.${uid})`)
      .order('created_at').limit(300)
    setMessages((data as any) ?? [])
    // marca como lidas as recebidas
    await supabase.from('direct_messages').update({ read_at: new Date().toISOString() })
      .eq('recipient_id', uid).eq('sender_id', c.peer_id).is('read_at', null)
    loadConvos()
    setTimeout(() => bottomRef.current?.scrollIntoView({ block: 'end' }), 80)
  }

  // tempo real: mensagens novas chegam sozinhas (recebidas e as suas, de outra aba)
  useEffect(() => {
    const append = (m: DM) => setMessages(list => list.some(x => x.id === m.id) ? list : [...list, m])
    const ch = supabase.channel('dms')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `recipient_id=eq.${uid}` },
        payload => {
          const m = payload.new as DM
          if (peer && m.sender_id === peer.peer_id) {
            append(m)
            supabase.from('direct_messages').update({ read_at: new Date().toISOString() }).eq('id', m.id).then(() => {})
            setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60)
          }
          loadConvos()
        })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `sender_id=eq.${uid}` },
        payload => {
          const m = payload.new as DM
          if (peer && m.recipient_id === peer.peer_id) append(m)
          loadConvos()
        })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [peer?.peer_id])

  async function send() {
    const body = text.trim()
    if (!body || !peer) return
    const { data, error } = await supabase.from('direct_messages').insert({
      sender_id: uid, recipient_id: peer.peer_id, content: body,
    }).select('*').single()
    if (error) {
      alert(error.message.includes('row-level security')
        ? 'Não é possível enviar mensagem para esta pessoa (há um bloqueio entre vocês).'
        : error.message)
      return
    }
    setMessages(list => [...list, data as any])
    setText('')
    loadConvos()
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60)
  }

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); return }
    const t = setTimeout(async () => {
      const pat = ilikePattern(query.trim())
      const [{ data }, blockedSet] = await Promise.all([
        supabase.from('profiles').select('id, display_name, mb_number, photo_url')
          .or(`display_name.ilike.${pat},mb_number.ilike.${pat}`).neq('id', uid).limit(6),
        myBlockedIds(),
      ])
      const visible = await Promise.all((data ?? []).filter(p => !blockedSet.has(p.id)).map(async p => {
        const { data: pair } = await supabase.rpc('is_blocked_pair', { other: p.id })
        return pair ? null : p
      }))
      setMatches(visible.filter((p): p is NonNullable<typeof p> => p !== null))
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  function startWith(p: { id: string; display_name: string; photo_url: string | null }) {
    const existing = convos.find(c => c.peer_id === p.id)
    setQuery(''); setMatches([])
    openConvo(existing ?? { peer_id: p.id, peer_name: p.display_name, peer_photo: p.photo_url, last_content: '', last_at: '', unread: 0 })
  }

  return (
    <div className="dm-page">
      <div className="dm-list">
        <h1 style={{ fontSize: '1.2rem' }}>Mensagens</h1>
        <input placeholder="Conversar com… (nome ou MB)" value={query} onChange={e => setQuery(e.target.value)}
          title="Buscar uma pessoa para iniciar conversa" />
        {matches.map(p => (
          <div className="dm-item" key={p.id} onClick={() => startWith(p)} title="Iniciar conversa">
            <Avatar profile={p as any} />
            <div className="dm-item-main"><span className="who">{p.display_name}</span>
              <span className="muted small">{p.mb_number ? `MB ${p.mb_number}` : 'iniciar conversa'}</span></div>
          </div>
        ))}
        <div style={{ marginTop: 8 }}>
          {convos.length === 0 && matches.length === 0 && <p className="muted small">Nenhuma conversa ainda. Busque alguém acima para começar.</p>}
          {convos.map(c => (
            <div className={`dm-item${peer?.peer_id === c.peer_id ? ' active' : ''}`} key={c.peer_id} onClick={() => openConvo(c)}>
              <Avatar profile={{ display_name: c.peer_name, photo_url: c.peer_photo } as any} />
              <div className="dm-item-main">
                <span className="who">{c.peer_name}{c.unread > 0 && <span className="badge count" style={{ marginLeft: 6 }}>{c.unread}</span>}</span>
                <span className="muted small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.last_content}</span>
              </div>
              <span className="muted small" style={{ flexShrink: 0 }}>{fmtSmart(c.last_at)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="dm-thread">
        {!peer ? (
          <div className="muted" style={{ margin: 'auto', textAlign: 'center' }}>
            <p>Selecione uma conversa ou busque alguém para começar.</p>
            <p className="small">Mensagens privadas entre você e outra pessoa — fora dos projetos.</p>
          </div>
        ) : (
          <>
            <div className="dm-head row" style={{ gap: 8 }}>
              <Avatar profile={{ display_name: peer.peer_name, photo_url: peer.peer_photo } as any} />
              <strong>{peer.peer_name}</strong>
              <UserActions userId={peer.peer_id} name={peer.peer_name} />
            </div>
            <div className="dm-messages">
              {messages.map(m => (
                <div key={m.id} className={`dm-bubble${m.sender_id === uid ? ' mine' : ''}`}>
                  <div className="txt">{m.content}</div>
                  <div className="when">{fmtSmart(m.created_at)}{m.sender_id === uid && m.read_at ? ' · lida' : ''}</div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            <div className="chat-input" style={{ padding: '8px 2px 0' }}>
              <input placeholder={`Mensagem para ${peer.peer_name.split(' ')[0]}…`} value={text}
                onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} autoFocus />
              <button className="send-btn" title="Enviar mensagem" onClick={send}><IconSend /></button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
