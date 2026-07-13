import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {
  adminListUsers, adminSetUserBanned, adminSetGmailAccess, adminSetSetting,
  adminStats, adminUserActivity, adminUserPrivateData,
} from '../lib/api'
import type { AdminUser, AdminActivityRow, AdminPrivateData } from '../lib/types'
import { fmtDateTime, fmtSmart } from '../lib/labels'
import Avatar from '../components/Avatar'

// Preferência local do admin: exibir material apagado (soft delete) na aba Anexos.
export const SHOW_DELETED_KEY = 'colabmb_admin_show_deleted'
export function adminShowDeleted(): boolean {
  return localStorage.getItem(SHOW_DELETED_KEY) === '1'
}

export default function AdminPage() {
  const { isAdmin, loading } = useAuth()
  const [stats, setStats] = useState<Record<string, any> | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [activityOf, setActivityOf] = useState<AdminUser | null>(null)
  const [activity, setActivity] = useState<AdminActivityRow[]>([])
  const [privateOf, setPrivateOf] = useState<AdminUser | null>(null)
  const [privateData, setPrivateData] = useState<AdminPrivateData | null>(null)
  const [showDeleted, setShowDeleted] = useState(adminShowDeleted())

  async function loadAll() {
    setErr('')
    try {
      const [s, u] = await Promise.all([adminStats(), adminListUsers(query.trim() || undefined)])
      setStats(s); setUsers(u ?? [])
    } catch (e: any) {
      setErr(e.message?.includes('admin') ? 'Acesso restrito ao administrador geral.' : e.message)
    }
  }
  useEffect(() => { if (isAdmin) loadAll() }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return
    const t = setTimeout(() => { adminListUsers(query.trim() || undefined).then(u => setUsers(u ?? []), () => {}) }, 300)
    return () => clearTimeout(t)
  }, [query])

  if (loading) return <p className="muted">Carregando…</p>
  if (!isAdmin) return <div className="card"><p>Página restrita ao administrador geral do sistema.</p></div>

  async function toggleGmail(enabled: boolean) {
    if (!confirm(enabled
      ? 'Reativar o acesso das contas @gmail.com? Elas voltarão a conseguir entrar.'
      : 'Desativar o acesso das contas @gmail.com?\n\nEssas pessoas não conseguirão mais entrar no sistema, mas NADA do que inseriram é alterado ou apagado. Você pode reativar quando quiser.')) return
    setBusy(true)
    try { await adminSetGmailAccess(enabled); await loadAll() } catch (e: any) { alert(e.message) }
    setBusy(false)
  }

  async function toggleGmailSignup(enabled: boolean) {
    setBusy(true)
    try { await adminSetSetting('gmail_signup_enabled', enabled); await loadAll() } catch (e: any) { alert(e.message) }
    setBusy(false)
  }

  async function setBan(u: AdminUser, banned: boolean) {
    if (banned && !confirm(`Bloquear o login de ${u.display_name} (${u.email})?\n\nA pessoa não conseguirá mais entrar, mas nenhum dado dela é alterado ou apagado.`)) return
    setBusy(true)
    try { await adminSetUserBanned(u.id, banned); await loadAll() } catch (e: any) { alert(e.message) }
    setBusy(false)
  }

  async function openActivity(u: AdminUser) {
    setActivityOf(u); setActivity([])
    try { setActivity(await adminUserActivity(u.id, 200) ?? []) } catch (e: any) { alert(e.message) }
  }

  async function openPrivateData(u: AdminUser) {
    if (!confirm(`Consultar dados privados de ${u.display_name}?\n\nA consulta inclui mensagens privadas, bloqueios, notificações e aceites e ficará registrada na auditoria.`)) return
    setPrivateOf(u); setPrivateData(null)
    try { setPrivateData(await adminUserPrivateData(u.id)) } catch (e: any) { setPrivateOf(null); alert(e.message) }
  }

  function toggleShowDeleted(v: boolean) {
    localStorage.setItem(SHOW_DELETED_KEY, v ? '1' : '0')
    setShowDeleted(v)
  }

  const gmailAccess = stats?.gmail_access_enabled !== false
  const gmailSignup = stats?.gmail_signup_enabled !== false

  return (
    <div style={{ maxWidth: 980 }}>
      <h1>Ferramentas administrativas</h1>
      <p className="muted">Administração geral do sistema. Ações aqui valem para todos os projetos e usuários — use com cuidado; tudo fica registrado na auditoria.</p>
      {err && <div className="error-box">{err}</div>}

      {stats && (
        <div className="admin-stats">
          {[
            ['Usuários', stats.users_total], ['Contas @gmail', stats.users_gmail],
            ['Logins bloqueados', stats.users_banned], ['Projetos', stats.projects],
            ['Documentos', stats.documents], ['Sugestões abertas', stats.suggestions_open],
            ['Comentários', stats.comments], ['Mensagens privadas', stats.direct_messages],
            ['Versões publicadas', stats.published_versions],
          ].map(([label, v]) => (
            <div className="admin-stat" key={label as string}><strong>{v ?? 0}</strong><span>{label}</span></div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>Acesso @gmail.com (temporário para testes)</h3>
        <p className="muted small">
          O acesso @gmail.com é uma permissão temporária. Desativar impede o login dessas contas
          <strong> sem alterar nem apagar nada</strong> do que elas inseriram. Como remover o recurso
          em definitivo: ver <code>PLANO-IMPLANTACAO.md</code> na raiz do repositório.
        </p>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <label className="check-row" title="Contas @gmail.com já cadastradas podem entrar no sistema">
            <input type="checkbox" checked={gmailAccess} disabled={busy} onChange={e => toggleGmail(e.target.checked)} />
            Contas @gmail podem entrar
          </label>
          <label className="check-row" title="Permitir que novas contas @gmail.com se cadastrem">
            <input type="checkbox" checked={gmailSignup} disabled={busy} onChange={e => toggleGmailSignup(e.target.checked)} />
            Novos cadastros @gmail permitidos
          </label>
        </div>
      </div>

      <div className="card">
        <h3>Material apagado (Anexos)</h3>
        <label className="check-row" title="Itens apagados aparecem para você, marcados, na aba Anexos dos projetos — com opção de restaurar">
          <input type="checkbox" checked={showDeleted} onChange={e => toggleShowDeleted(e.target.checked)} />
          Exibir material apagado nas abas de Anexos (com marca "apagado" e opção de restaurar)
        </label>
      </div>

      <div className="card">
        <h3>Usuários cadastrados ({users.length})</h3>
        <input placeholder="Filtrar por nome, e-mail ou MB…" value={query} onChange={e => setQuery(e.target.value)} style={{ maxWidth: 340 }} />
        <div className="admin-users">
          {users.map(u => (
            <div className="admin-user-row" key={u.id}>
              <span className="row" style={{ gap: 8, minWidth: 0, flex: 1 }}>
                <Avatar profile={u as any} />
                <span style={{ minWidth: 0 }}>
                  <span className="who">{u.display_name}
                    {u.mb_number && <span className="muted small"> · MB {u.mb_number}</span>}
                    {u.is_gmail && <span className="badge warn" style={{ marginLeft: 6 }}>gmail</span>}
                    {u.banned_effective && <span className="badge danger" style={{ marginLeft: 6 }}>login bloqueado</span>}
                  </span>
                  <span className="muted small" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {u.email} · desde {fmtSmart(u.created_at)} · último acesso {u.last_sign_in_at ? fmtSmart(u.last_sign_in_at) : 'nunca'}
                  </span>
                </span>
              </span>
              <span className="muted small admin-user-counts" title="Projetos como dono · participações · comentários · sugestões">
                {u.projects_owned}P · {u.memberships}M · {u.comments_count}C · {u.suggestions_count}S
              </span>
              <span className="row" style={{ gap: 4, flexShrink: 0 }}>
                <button className="small" onClick={() => openActivity(u)} title="Ver tudo que esta pessoa fez no sistema">Atividades</button>
                <button className="small" onClick={() => openPrivateData(u)} title="Consulta sensível e auditada: conta, mensagens, bloqueios, notificações e aceites">Dados privados</button>
                {u.banned_flag || u.banned_effective
                  ? <button className="small" disabled={busy || (!u.banned_flag && u.is_gmail && !gmailAccess)}
                      title={!u.banned_flag && u.is_gmail && !gmailAccess ? 'Bloqueada pelo desligamento geral do @gmail acima' : 'Permitir que volte a entrar'}
                      onClick={() => setBan(u, false)}>Desbloquear</button>
                  : <button className="small danger" disabled={busy} title="Impedir o login (não altera nem apaga dados)"
                      onClick={() => setBan(u, true)}>Bloquear login</button>}
              </span>
            </div>
          ))}
          {users.length === 0 && <p className="muted small">Nenhum usuário encontrado.</p>}
        </div>
      </div>

      {activityOf && (
        <div className="modal-scrim" onClick={() => setActivityOf(null)}>
          <div className="modal card" onClick={e => e.stopPropagation()} style={{ maxWidth: 720, maxHeight: '80vh', overflow: 'auto' }}>
            <div className="row between">
              <h3>Atividades de {activityOf.display_name}</h3>
              <button className="quiet" onClick={() => setActivityOf(null)}>Fechar</button>
            </div>
            <p className="muted small">{activityOf.email} — {activity.length} registros mais recentes (atividade, comentários, sugestões, documentos e auditoria).</p>
            {activity.length === 0 && <p className="muted">Nada registrado (ou carregando…).</p>}
            {activity.map((a, i) => (
              <div className="list-item" key={i}>
                <span style={{ minWidth: 0 }}>
                  <span className="badge" style={{ marginRight: 6 }}>{a.kind}</span>
                  {a.title}{a.detail && <span className="muted small"> — {a.detail}</span>}
                  {a.project_name && (
                    a.project_id
                      ? <span className="muted small"> · em <Link to={`/projetos/${a.project_id}`}>{a.project_name}</Link></span>
                      : <span className="muted small"> · em {a.project_name}</span>
                  )}
                </span>
                <span className="muted small" style={{ flexShrink: 0 }}>{fmtDateTime(a.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {privateOf && (
        <div className="modal-scrim" onClick={() => setPrivateOf(null)}>
          <div className="modal card" onClick={e => e.stopPropagation()} style={{ maxWidth: 820, maxHeight: '84vh', overflow: 'auto' }}>
            <div className="row between">
              <h3>Dados privados de {privateOf.display_name}</h3>
              <button className="quiet" onClick={() => setPrivateOf(null)}>Fechar</button>
            </div>
            <div className="warning-box">Consulta restrita ao administrador geral e registrada na auditoria. Use somente para administração, segurança, suporte, apuração ou obrigação legal.</div>
            {!privateData && <p className="muted">Carregando…</p>}
            {privateData && (
              <div className="admin-private-data">
                <PrivateSection title="Conta e perfil" value={privateData.account} />
                <PrivateSection title="Aceites dos Termos" value={privateData.terms_acceptances} />
                <PrivateSection title="Mensagens privadas (até 200)" value={privateData.direct_messages} />
                <PrivateSection title="Bloqueios" value={privateData.blocks} />
                <PrivateSection title="Notificações (até 200)" value={privateData.notifications} />
                <PrivateSection title="Assinaturas" value={privateData.subscriptions} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function PrivateSection({ title, value }: { title: string; value: unknown }) {
  const count = Array.isArray(value) ? value.length : undefined
  return (
    <details className="card" style={{ margin: '10px 0', padding: 12 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{title}{count !== undefined ? ` (${count})` : ''}</summary>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '.78rem' }}>{JSON.stringify(value, null, 2)}</pre>
    </details>
  )
}
