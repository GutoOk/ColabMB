// Vocabulário da interface — sem jargão Git (docs/ux-flows.md §16)

export const projectStatusLabels: Record<string, string> = {
  draft: 'Rascunho',
  open: 'Aberto à colaboração',
  in_review: 'Em revisão',
  frozen: 'Congelado',
  published: 'Publicado',
  archived: 'Arquivado',
}

export const documentStatusLabels: Record<string, string> = {
  drafting: 'Em elaboração',
  open_suggestions: 'Aberto para sugestões',
  in_review: 'Em revisão',
  awaiting_approval: 'Aguardando aprovação',
  published: 'Publicado',
  superseded: 'Substituído',
  archived: 'Arquivado',
}

export const visibilityLabels: Record<string, string> = {
  private: 'Privado',
  shared: 'Compartilhado',
  internal_public: 'Público interno',
}

export const roleLabels: Record<string, string> = {
  owner: 'Dono',
  steward: 'Responsável',
  editor: 'Editor',
  reviewer: 'Revisor',
  collaborator: 'Colaborador',
  reader: 'Leitor',
}

export const roleDescriptions: Record<string, string> = {
  owner: 'Dono — controla tudo: visibilidade, regras, transferência de propriedade e publicação.',
  steward: 'Responsável — cuida do dia a dia: revisa e integra sugestões, resolve conflitos, distribui tarefas e publica (se autorizado).',
  editor: 'Editor — edita o texto diretamente e cria versões de trabalho.',
  reviewer: 'Revisor — aprova, pede ajustes ou recomenda rejeição de sugestões.',
  collaborator: 'Colaborador — comenta, reage, sugere alterações e acompanha o projeto.',
  reader: 'Leitor — apenas visualiza e acompanha, sem editar ou sugerir.',
}

export const changeSetStatusLabels: Record<string, string> = {
  draft: 'Rascunho',
  open: 'Aberta para comentários',
  in_review: 'Em revisão',
  changes_requested: 'Ajustes solicitados',
  approved: 'Aprovada',
  integrated: 'Integrada',
  partially_integrated: 'Parcialmente integrada',
  rejected: 'Recusada',
  withdrawn: 'Retirada pelo autor',
  superseded: 'Substituída por outra sugestão',
  in_conflict: 'Em conflito',
  obsolete: 'Obsoleta',
}

export const reactionLabels: Record<string, string> = {
  apoio: 'Apoio',
  boa_redacao: 'Boa redação',
  util: 'Útil',
  tenho_ressalvas: 'Tenho ressalvas',
  precisa_revisao: 'Precisa de revisão',
  quero_discutir: 'Quero discutir',
  discordo: 'Discordo',
  concordo_justificativa: 'Concordo com a justificativa',
}

export const editModeLabels: Record<string, string> = {
  direct: 'Edição direta',
  suggestions_only: 'Somente sugestões',
  frozen: 'Congelado',
}

export const taskStatusLabels: Record<string, string> = {
  open: 'Aberta',
  in_progress: 'Em andamento',
  done: 'Concluída',
  cancelled: 'Cancelada',
}

export const capabilityLevelLabels: Record<string, string> = {
  nobody: 'Ninguém',
  owner: 'Apenas o dono',
  stewards: 'Dono e responsáveis',
  editors: 'Editores (e acima)',
  reviewers: 'Revisores (e responsáveis)',
  collaborators: 'Colaboradores (e acima)',
  all_participants: 'Todos os participantes',
  all_associates: 'Todos os associados',
}

export function docStatusLabel(status: string, custom?: Record<string, string>): string {
  return custom?.[status] || documentStatusLabels[status] || status
}

export function projStatusLabel(status: string, custom?: Record<string, string>): string {
  return custom?.[status] || projectStatusLabels[status] || status
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return ''
  // datas puras (YYYY-MM-DD) são tratadas como locais, sem deslocamento de fuso
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('pt-BR')
  return new Date(d).toLocaleDateString('pt-BR')
}

export function fmtDateTime(d: string | null | undefined): string {
  if (!d) return ''
  return new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

// Marca de tempo inteligente: hora se for hoje, data (sem hora) em dias anteriores.
export function fmtSmart(d: string | null | undefined): string {
  if (!d) return ''
  const date = new Date(d)
  const now = new Date()
  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
  return sameDay
    ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('pt-BR')
}
