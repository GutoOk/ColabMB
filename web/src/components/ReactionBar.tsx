import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { setReaction } from '../lib/api'
import { useAuth } from '../auth/AuthContext'
import { IconThumbUp, IconThumbDown, IconAlert } from './icons'

// Reações substantivas simplificadas: Concordo · Discordo · Tenho ressalvas.
// Uma por pessoa por item, identificadas, sem efeito deliberativo.
export const REACTION_OPTIONS = [
  { key: 'apoio', label: 'Concordo', Icon: IconThumbUp },
  { key: 'discordo', label: 'Discordo', Icon: IconThumbDown },
  { key: 'tenho_ressalvas', label: 'Tenho ressalvas', Icon: IconAlert },
] as const

export default function ReactionBar({ subjectType, subjectId, projectId }: {
  subjectType: 'document' | 'change_set' | 'comment' | 'decision'
  subjectId: string
  projectId: string
}) {
  const { session } = useAuth()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [mine, setMine] = useState<string | null>(null)
  const [who, setWho] = useState<Record<string, string[]>>({})

  async function load() {
    const { data } = await supabase.from('reactions')
      .select('reaction, user_id, profile:profiles(display_name)')
      .eq('subject_type', subjectType).eq('subject_id', subjectId)
    const c: Record<string, number> = {}
    const w: Record<string, string[]> = {}
    let my: string | null = null
    for (const r of (data ?? []) as any[]) {
      c[r.reaction] = (c[r.reaction] ?? 0) + 1
      ;(w[r.reaction] ??= []).push(r.profile?.display_name ?? '')
      if (r.user_id === session?.user.id) my = r.reaction
    }
    setCounts(c); setMine(my); setWho(w)
  }

  useEffect(() => { load() }, [subjectId])

  async function toggle(r: string) {
    try {
      await setReaction(subjectType, subjectId, projectId, mine === r ? null : r)
      await load()
    } catch (e: any) {
      alert(e.message)
    }
  }

  return (
    <div className="reaction-bar">
      {REACTION_OPTIONS.map(({ key, label, Icon }) => (
        <button key={key}
          className={`icon-btn${mine === key ? ' mine' : ''}`}
          title={who[key]?.length ? who[key].join(', ') : 'Reações são identificadas e visíveis para quem tem acesso'}
          onClick={() => toggle(key)}>
          <Icon /> {label}{counts[key] ? ` · ${counts[key]}` : ''}
        </button>
      ))}
    </div>
  )
}
