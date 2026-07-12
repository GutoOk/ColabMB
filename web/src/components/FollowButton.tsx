import { useEffect, useState } from 'react'
import { isFollowing, toggleFollow } from '../lib/api'

export default function FollowButton({ subjectType, subjectId, projectId }: {
  subjectType: string
  subjectId: string
  projectId: string
}) {
  const [following, setFollowing] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { isFollowing(subjectType, subjectId).then(setFollowing) }, [subjectId])

  return (
    <button className="small" disabled={busy}
      title={following ? 'Deixar de seguir e parar de receber atualizações' : 'Seguir para receber atualizações'}
      onClick={async () => {
      setBusy(true)
      try {
        await toggleFollow(subjectType, subjectId, projectId, !following)
        setFollowing(!following)
      } catch (e: any) { alert(e.message) } finally { setBusy(false) }
    }}>
      {following ? '✓ Seguindo' : 'Seguir'}
    </button>
  )
}
