// Camada de acesso: queries e RPCs (contratos lógicos de docs/api-contracts.md via D-108)
import { supabase } from './supabase'
import type { SearchResult } from './types'

export async function rpc<T = any>(fn: string, args: Record<string, any>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

// ===== Projetos =====
export async function createProject(payload: any): Promise<string> {
  return rpc<string>('create_project', { p: payload })
}

// Padrão seguro para filtros .or(...ilike...) do PostgREST: remove caracteres que
// quebram a sintaxe do filtro (vírgula, parênteses, aspas) e curingas do usuário.
export function ilikePattern(q: string): string {
  return '%' + q.replace(/[%_\\,()."']/g, '') + '%'
}

// ===== Documentos =====
export async function saveDocument(documentId: string, blocks: { id: string; type: string; content: any }[], baseSeq?: number) {
  return rpc('save_document', { p_document_id: documentId, p_blocks: blocks, p_base_seq: baseSeq ?? null })
}

export async function publishDocument(documentId: string, label: string, summary: string, pending?: any) {
  return rpc<string>('publish_document', {
    p_document_id: documentId, p_label: label, p_summary: summary, p_pending: pending ?? null,
  })
}

export async function createMilestone(documentId: string, label: string) {
  return rpc<string>('create_milestone', { p_document_id: documentId, p_label: label })
}

export async function restoreSnapshot(documentId: string, snapshotId: string) {
  return rpc('restore_snapshot', { p_document_id: documentId, p_snapshot_id: snapshotId })
}

export async function takeSnapshot(documentId: string, kind: string, label?: string) {
  return rpc<string>('take_snapshot', { p_document_id: documentId, p_kind: kind, p_label: label ?? null })
}

// ===== Sugestões =====
export async function changeSetAction(csId: string, action: string, reason?: string) {
  return rpc('change_set_action', { p_cs_id: csId, p_action: action, p_reason: reason ?? null })
}

export async function integrateChangeSet(csId: string, decisions: { item_id: string; action: 'accept' | 'reject'; edited_content?: any; force?: string }[]) {
  return rpc<{ accepted: number; rejected: number; conflicts: number }>('integrate_change_set', {
    p_cs_id: csId, p_decisions: decisions,
  })
}

export async function resolveConflict(conflictId: string, strategy: string, finalContent: any) {
  return rpc('resolve_conflict', { p_conflict_id: conflictId, p_strategy: strategy, p_final: finalContent })
}

export async function rebaseChangeSet(csId: string, items: any[]) {
  return rpc('rebase_change_set', { p_cs_id: csId, p_items: items })
}

// ===== Versões de trabalho =====
export async function createWorkspace(documentId: string, name: string) {
  return rpc<string>('create_workspace', { p_document_id: documentId, p_name: name })
}

export async function saveWorkspace(workspaceId: string, blocks: any[]) {
  return rpc('save_workspace', { p_workspace_id: workspaceId, p_blocks: blocks })
}

export async function requestWorkspaceIntegration(workspaceId: string) {
  return rpc<string>('request_workspace_integration', { p_workspace_id: workspaceId })
}

export async function setBlockProtection(nodeId: string, level: string, rules?: any) {
  return rpc('set_block_protection', { p_node_id: nodeId, p_level: level, p_rules: rules ?? null })
}

export async function setExternalPublication(versionId: string, external: boolean): Promise<string | null> {
  return rpc<string | null>('set_external_publication', { p_version_id: versionId, p_external: external })
}

export async function getPublicVersion(slug: string) {
  return rpc<any>('get_public_version', { p_slug: slug })
}

export async function nodeContentRevs(documentId: string): Promise<Map<string, number>> {
  const data = await rpc<{ node_id: string; last_rev: number }[]>('node_content_revs', { p_document_id: documentId })
  return new Map((data ?? []).map(r => [r.node_id, r.last_rev]))
}

// ===== Busca =====
export async function searchAll(q: string): Promise<SearchResult[]> {
  try {
    return await rpc<SearchResult[]>('search_all_v2', {
      q, p_kind: null, p_project: null, p_from: null, p_to: null,
      p_before: null, p_limit: 100,
    })
  } catch (error: any) {
    // Compatibilidade durante a janela entre deploy do frontend e aplicação da migration.
    if (!String(error?.message).includes('search_all_v2')) throw error
    return rpc<SearchResult[]>('search_all', { q })
  }
}

// ===== Reações =====
export async function setReaction(subjectType: string, subjectId: string, projectId: string, reaction: string | null) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  if (reaction === null) {
    const { error } = await supabase.from('reactions').delete()
      .eq('subject_type', subjectType).eq('subject_id', subjectId).eq('user_id', user.id)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase.from('reactions').upsert(
      { subject_type: subjectType, subject_id: subjectId, project_id: projectId, user_id: user.id, reaction, updated_at: new Date().toISOString() },
      { onConflict: 'subject_type,subject_id,user_id' },
    )
    if (error) throw new Error(error.message)
  }
}

// ===== Assinaturas =====
export async function toggleFollow(subjectType: string, subjectId: string, projectId: string, follow: boolean) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  if (follow) {
    const { error } = await supabase.from('subscriptions').upsert(
      { user_id: user.id, subject_type: subjectType, subject_id: subjectId, project_id: projectId, mode: 'follow' },
      { onConflict: 'user_id,subject_type,subject_id,mode' },
    )
    if (error) throw new Error(error.message)
  } else {
    const { error } = await supabase.from('subscriptions').delete()
      .eq('user_id', user.id).eq('subject_type', subjectType).eq('subject_id', subjectId).eq('mode', 'follow')
    if (error) throw new Error(error.message)
  }
}

export async function isFollowing(subjectType: string, subjectId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const { data } = await supabase.from('subscriptions').select('id')
    .eq('user_id', user.id).eq('subject_type', subjectType).eq('subject_id', subjectId).eq('mode', 'follow').maybeSingle()
  return !!data
}

// ===== Administração geral (todas as RPCs validam is_admin() no servidor) =====
export async function amIAdmin(): Promise<boolean> {
  try { return await rpc<boolean>('am_i_admin', {}) } catch { return false }
}

export async function adminListUsers(query?: string) {
  return rpc<import('./types').AdminUser[]>('admin_list_users', { p_query: query ?? null })
}

export async function adminSetUserBanned(userId: string, banned: boolean, note?: string) {
  return rpc('admin_set_user_banned', { p_user: userId, p_banned: banned, p_note: note ?? null })
}

export async function adminSetGmailAccess(enabled: boolean) {
  return rpc('admin_set_gmail_access', { p_enabled: enabled })
}

export async function adminSetSetting(key: string, value: any) {
  return rpc('admin_set_setting', { p_key: key, p_value: value })
}

export async function adminUserActivity(userId: string | null, limit = 200) {
  return rpc<import('./types').AdminActivityRow[]>('admin_user_activity', { p_user: userId, p_limit: limit })
}

export async function adminUserPrivateData(userId: string) {
  return rpc<import('./types').AdminPrivateData>('admin_user_private_data', { p_user: userId })
}

export async function adminStats(): Promise<Record<string, any>> {
  return rpc('admin_stats', {})
}

// ===== Bloqueio entre usuários =====
export async function blockUser(blockedId: string) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const { error } = await supabase.from('user_blocks').insert({ blocker_id: user.id, blocked_id: blockedId })
  if (error && !error.message.includes('duplicate')) throw new Error(error.message)
}

export async function unblockUser(blockedId: string) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const { error } = await supabase.from('user_blocks').delete()
    .eq('blocker_id', user.id).eq('blocked_id', blockedId)
  if (error) throw new Error(error.message)
}

export async function myBlockedIds(): Promise<Set<string>> {
  const { data } = await supabase.from('user_blocks').select('blocked_id')
  return new Set((data ?? []).map(r => r.blocked_id))
}

// ===== Anexos do projeto =====
export async function deleteLinkFolder(folderId: string) {
  return rpc('delete_link_folder', { p_folder: folderId })
}

export async function deleteProjectLink(linkId: string) {
  return rpc('delete_project_link', { p_link: linkId })
}

export async function restoreProjectLink(linkId: string) {
  return rpc('restore_project_link', { p_link: linkId })
}

// ===== Exportação (registro obrigatório) =====
export async function registerExport(documentId: string, format: string, publishedVersionId?: string) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('exports').insert({
    user_id: user.id, document_id: documentId, format,
    published_version_id: publishedVersionId ?? null,
  })
}
