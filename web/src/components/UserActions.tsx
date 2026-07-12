import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { blockUser, unblockUser } from '../lib/api'
import { useAuth } from '../auth/AuthContext'

// Menu "⋯" ao lado do nome de uma pessoa: mensagem privada e bloquear/desbloquear.
// Renderiza nada quando o alvo é o próprio usuário.
export default function UserActions({ userId, name }: { userId?: string | null; name?: string | null }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [blocked, setBlocked] = useState<boolean | null>(null)
  const [blockedPair, setBlockedPair] = useState(false)
  const ref = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const me = session?.user.id
  if (!userId || !me || userId === me) return null

  async function toggle(e: React.MouseEvent) {
    e.stopPropagation(); e.preventDefault()
    if (!open) {
      const [{ data }, { data: pair }] = await Promise.all([
        supabase.from('user_blocks').select('blocked_id')
          .eq('blocker_id', me!).eq('blocked_id', userId!).maybeSingle(),
        supabase.rpc('is_blocked_pair', { other: userId! }),
      ])
      setBlocked(!!data)
      setBlockedPair(pair === true)
    }
    setOpen(o => !o)
  }

  async function doBlock() {
    setOpen(false)
    const who = name || 'esta pessoa'
    if (!confirm(
      `Bloquear ${who}?\n\n` +
      `Vocês deixarão de ver o chat, os comentários e as sugestões um do outro, ` +
      `e não poderão trocar mensagens privadas nem se mencionar com @.\n` +
      `Projetos continuam visíveis para ambos e a colaboração em textos não muda.\n\n` +
      `Você pode desbloquear a qualquer momento na sua página de perfil.`)) return
    try {
      await blockUser(userId!)
      window.location.reload() // o conteúdo da pessoa some das listas já carregadas
    } catch (e: any) { alert(e.message) }
  }

  async function doUnblock() {
    setOpen(false)
    try {
      await unblockUser(userId!)
      window.location.reload()
    } catch (e: any) { alert(e.message) }
  }

  return (
    <span className="user-actions" ref={ref}>
      <button className="dots" title="Opções desta pessoa" onClick={toggle}>⋯</button>
      {open && (
        <div className="user-menu">
          <button disabled={blockedPair} title={blockedPair ? 'Há um bloqueio entre vocês' : undefined}
            onClick={() => { setOpen(false); navigate(`/mensagens?para=${userId}`) }}>
            ✉ Mensagem privada
          </button>
          {blocked === false && <button className="danger-item" onClick={doBlock}>🚫 Bloquear usuário</button>}
          {blocked === true && <button onClick={doUnblock}>Desbloquear usuário</button>}
        </div>
      )}
    </span>
  )
}
