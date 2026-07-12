import type { ProjectRole, ProjectSettings } from './types'

// Espelho CLIENTE das regras do servidor (public.has_capability) — apenas para UI.
// A decisão real é sempre do servidor (RLS + RPCs). docs/permissions.md.

const DEFAULTS: Record<string, string> = {
  comment: 'collaborators',
  react: 'collaborators',
  suggest: 'collaborators',
  workspace: 'editors',
  edit: 'editors',
  review: 'reviewers',
  merge: 'stewards',
  publish: 'owner',
  manage_rules: 'owner',
  invite: 'stewards',
}

export function clientCan(
  role: ProjectRole | null,
  settings: ProjectSettings | null | undefined,
  cap: string,
  canView: boolean = true,
): boolean {
  const lvl = settings?.capability_matrix?.[cap] ?? DEFAULTS[cap] ?? 'nobody'
  if (lvl === 'nobody') return false
  if (lvl === 'all_associates') return canView
  if (!role) return false
  switch (lvl) {
    case 'all_participants': return true
    case 'collaborators': return ['owner', 'steward', 'editor', 'reviewer', 'collaborator'].includes(role)
    case 'reviewers': return ['owner', 'steward', 'reviewer'].includes(role)
    case 'editors': return ['owner', 'steward', 'editor'].includes(role)
    case 'stewards': return ['owner', 'steward'].includes(role)
    case 'owner': return role === 'owner'
    default: return false
  }
}
