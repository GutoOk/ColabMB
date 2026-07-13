export type ProjectVisibility = 'private' | 'shared' | 'internal_public'
export type ProjectStatus = 'draft' | 'open' | 'in_review' | 'frozen' | 'published' | 'archived'
export type ProjectRole = 'owner' | 'steward' | 'editor' | 'reviewer' | 'collaborator' | 'reader'
export type DocumentStatus = 'drafting' | 'open_suggestions' | 'in_review' | 'awaiting_approval' | 'published' | 'superseded' | 'archived'
export type EditMode = 'direct' | 'suggestions_only' | 'frozen'
export type ChangeSetStatus = 'draft' | 'open' | 'in_review' | 'changes_requested' | 'approved' | 'integrated' | 'partially_integrated' | 'rejected' | 'withdrawn' | 'superseded' | 'in_conflict' | 'obsolete'
export type ReactionType = 'apoio' | 'boa_redacao' | 'util' | 'tenho_ressalvas' | 'precisa_revisao' | 'quero_discutir' | 'discordo' | 'concordo_justificativa'

export interface Profile {
  id: string
  display_name: string
  mb_number: string | null
  photo_url: string | null
}

export interface Project {
  id: string
  name: string
  description: string
  objective: string
  owner_id: string | null
  orphaned_at?: string | null
  visibility: ProjectVisibility
  status: ProjectStatus
  status_labels: Record<string, string>
  tags: string[]
  deadline: string | null
  created_at: string
}

export interface ProjectSettings {
  project_id: string
  capability_matrix: Record<string, string>
  allow_direct_edit: boolean
  suggestions_only: boolean
  allow_workspaces: boolean
  min_discussion_days: number | null
  suggestions_deadline: string | null
  comments_deadline: string | null
  comments_closable: boolean
  approval_required: boolean
  approvals_needed: number
}

export interface ProjectMember {
  id: string
  project_id: string
  user_id: string | null
  group_id: string | null
  role: ProjectRole
  status: string
  profile?: Profile
}

export interface Doc {
  id: string
  project_id: string
  title: string
  status: DocumentStatus
  status_labels: Record<string, string>
  edit_mode: EditMode
  is_guide: boolean
  created_at: string
  updated_at: string
}

export interface DocNode {
  id: string
  document_id: string
  node_type: string
  content: any
  text_plain: string
  position: number
  protection: 'free' | 'guided' | 'protected'
  status: 'active' | 'deleted' | 'merged'
}

export interface Revision {
  id: string
  document_id: string
  seq: number
  author_id: string
  origin: string
  summary: { modified?: number; inserted?: number; removed?: number }
  started_at: string
  last_activity: string
  closed: boolean
  author?: Profile
}

export interface Snapshot {
  id: string
  document_id: string
  kind: string
  label: string | null
  content: any[]
  created_at: string
}

export interface PublishedVersion {
  id: string
  document_id: string
  version_label: string
  snapshot_id: string
  summary: string
  changelog: any[]
  published_by: string
  published_at: string
  external: boolean
  publisher?: Profile
}

export interface ChangeSet {
  id: string
  document_id: string
  project_id: string
  author_id: string
  title: string
  justification: string
  base_revision_seq: number
  status: ChangeSetStatus
  created_at: string
  updated_at: string
  author?: Profile
}

export interface ChangeSetItem {
  id: string
  change_set_id: string
  item_type: 'replace' | 'insert' | 'remove' | 'move' | 'split' | 'merge' | 'new_section'
  target_node_id: string | null
  selection: any
  original_content: any
  proposed_content: any
  status: 'proposed' | 'accepted' | 'accepted_edited' | 'rejected' | 'conflicted' | 'withdrawn'
  integrated_revision_seq: number | null
  order_index: number
}

export interface Review {
  id: string
  change_set_id: string
  reviewer_id: string
  verdict: 'approve' | 'request_changes' | 'recommend_reject'
  comment: string
  invalidated: boolean
  created_at: string
  reviewer?: Profile
}

export interface Conflict {
  id: string
  change_set_id: string
  item_id: string
  node_id: string
  current_content: any
  proposed_content: any
  status: 'open' | 'resolved' | 'returned' | 'obsolete'
}

export interface Thread {
  id: string
  project_id: string
  document_id: string | null
  change_set_id: string | null
  kind: 'comment' | 'question'
  scope: string
  status: 'open' | 'resolved' | 'reopened' | 'obsolete'
  highlighted?: boolean
  created_by: string
  created_at: string
  comments?: Comment[]
  anchor?: Anchor
  creator?: Profile
}

export interface Comment {
  id: string
  thread_id: string
  author_id: string
  content: string
  reply_to: string | null
  created_at: string
  author?: Profile
}

export interface Anchor {
  thread_id: string
  node_id: string
  quoted_text: string
  anchor_status: 'attached' | 'needs_repositioning' | 'converted_to_section' | 'obsolete'
}

export interface Task {
  id: string
  project_id: string
  document_id: string | null
  node_id: string | null
  title: string
  description: string
  assignee_user_id: string | null
  due_date: string | null
  status: 'open' | 'in_progress' | 'done' | 'cancelled'
  public: boolean
  created_by: string
  created_at: string
  assignee?: Profile
  creator?: Profile
}

export interface Decision {
  id: string
  project_id: string
  document_id: string | null
  subject: any
  decision_text: string
  reason: string
  responsible: string
  recorded_by: string
  created_at: string
  recorder?: Profile
}

export interface Notification {
  id: string
  event_type: string
  subject: any
  payload: { title?: string; body?: string }
  status: 'unread' | 'read'
  created_at: string
}

export interface Activity {
  id: number
  project_id: string
  document_id: string | null
  actor_id: string | null
  event_type: string
  payload: any
  created_at: string
  actor?: Profile
}

export interface Workspace {
  id: string
  document_id: string
  name: string
  base_revision_seq: number
  content: any[]
  status: 'active' | 'integration_requested' | 'integrated' | 'closed'
  change_set_id: string | null
  created_by: string
  created_at: string
  creator?: Profile
}

// ===== Anexos do projeto (links em pastas) =====
export interface LinkFolder {
  id: string
  project_id: string
  parent_id: string | null
  name: string
  position: number
  created_at: string
  deleted_at: string | null
}

export interface ProjectLink {
  id: string
  project_id: string
  folder_id: string | null
  url: string
  kind: string
  title: string
  description: string
  preview: { title?: string; description?: string; image?: string }
  thumbnail_url: string | null
  position: number
  created_by: string
  created_at: string
  deleted_at: string | null
  creator?: Profile
}

// ===== Administração geral =====
export interface AdminUser {
  id: string
  email: string
  display_name: string
  mb_number: string | null
  photo_url: string | null
  created_at: string
  last_sign_in_at: string | null
  banned_flag: boolean
  banned_effective: boolean
  is_gmail: boolean
  projects_owned: number
  memberships: number
  comments_count: number
  suggestions_count: number
}

export interface AdminActivityRow {
  kind: string
  project_id: string | null
  project_name: string | null
  title: string
  detail: string
  actor_id: string | null
  created_at: string
}

export interface AdminPrivateData {
  account: Record<string, any>
  terms_acceptances: Record<string, any>[]
  direct_messages: Record<string, any>[]
  blocks: Record<string, any>[]
  notifications: Record<string, any>[]
  subscriptions: Record<string, any>[]
}

export interface SearchResult {
  kind: string
  id: string
  title: string
  snippet: string
  project_id: string
  document_id: string | null
  created_at: string
  project_name?: string
  rank?: number
}
