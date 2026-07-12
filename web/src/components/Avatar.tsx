import type { Profile } from '../lib/types'

export default function Avatar({ profile }: { profile: Profile | null | undefined }) {
  if (!profile) return <span className="avatar">?</span>
  if (profile.photo_url) return <span className="avatar"><img src={profile.photo_url} alt={profile.display_name} /></span>
  const initials = profile.display_name.split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase() ?? '').join('')
  return <span className="avatar" title={profile.display_name}>{initials || '?'}</span>
}
