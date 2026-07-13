import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const DOMAIN = '@mensa.org.br'
// TEMPORÁRIO (gmail): acesso de teste para contas @gmail.com. Para remover,
// troque para `false` (ou apague o que estiver marcado com "TEMPORÁRIO (gmail)")
// e aplique a migration que fecha o cadastro no servidor (ver PLANO-IMPLANTACAO.md).
const ALLOW_GMAIL_TEMP = true
const GMAIL = '@gmail.com'

export default function LoginPage() {
  const [mode, setMode] = useState<'password' | 'magic' | 'signup'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [termsOk, setTermsOk] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(`${window.location.search}&${window.location.hash.slice(1)}`)
    const oauthError = params.get('error_description')
    if (oauthError) setErr(oauthError)
  }, [])

  function validDomain(): boolean {
    const e = email.toLowerCase()
    if (e.endsWith(DOMAIN)) return true
    // TEMPORÁRIO (gmail): remover este bloco após os testes
    if (ALLOW_GMAIL_TEMP && e.endsWith(GMAIL)) return true
    setErr(ALLOW_GMAIL_TEMP
      ? `O acesso é para contas ${DOMAIN} (ou ${GMAIL}, temporariamente, para testes).`
      : `O acesso é exclusivo para contas institucionais ${DOMAIN}.`)
    return false
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr(''); setMsg('')
    if (!validDomain()) return
    setBusy(true)
    try {
      if (mode === 'password') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        if (!termsOk) throw new Error('Para criar a conta é preciso ler e aceitar os Termos de Uso e a Política de Privacidade.')
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { data: { display_name: name || email.split('@')[0] } },
        })
        if (error) throw error
        // registra no servidor o aceite dado no cadastro (se a sessão já nasceu ativa);
        // sem sessão (confirmação por e-mail), o TermsGate cobre no primeiro login
        if (data.session) {
          const { data: v } = await supabase.rpc('current_terms_version')
          if (typeof v === 'string' && v) {
            await supabase.rpc('accept_terms', { p_version: v, p_user_agent: navigator.userAgent })
          }
        }
        setMsg('Conta criada. Se a confirmação por e-mail estiver ativa, verifique sua caixa de entrada.')
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email, options: { emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        setMsg('Link de acesso enviado. Verifique seu e-mail.')
      }
    } catch (e: any) {
      setErr(e.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : e.message)
    } finally {
      setBusy(false)
    }
  }

  async function signInWithGoogle() {
    setErr(''); setMsg(''); setBusy(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        // TEMPORÁRIO (gmail): sem `hd` o Google também oferece contas pessoais.
        // Ao remover o acesso gmail, restaurar: queryParams: { hd: DOMAIN.slice(1) }
        ...(ALLOW_GMAIL_TEMP ? {} : { queryParams: { hd: DOMAIN.slice(1) } }),
      },
    })
    if (error) {
      setErr(error.message)
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="card login-card">
        <h1 style={{ color: 'var(--primary)' }}>ColabMB</h1>
        <p className="muted">
          Construção coletiva de documentos da Mensa Brasil. Acesso com conta {DOMAIN}
          {/* TEMPORÁRIO (gmail) */}
          {ALLOW_GMAIL_TEMP && <> — ou, temporariamente para testes, {GMAIL}</>}.
        </p>
        <button type="button" className="google-login" onClick={signInWithGoogle} disabled={busy}>
          <span className="google-mark" aria-hidden="true">G</span>
          Continuar com Google
        </button>
        <div className="login-divider"><span>ou use sua conta do ColabMB</span></div>
        <form onSubmit={submit}>
          {mode === 'signup' && (
            <>
              <label>Nome de exibição</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Como você quer aparecer" />
            </>
          )}
          <label>E-mail institucional</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={`voce${DOMAIN}`} required />
          {mode !== 'magic' && (
            <>
              <label>Senha do ColabMB</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
              <p className="password-hint">
                Esta é a senha criada para o ColabMB. Não digite aqui a senha da sua conta Google.
              </p>
            </>
          )}
          {mode === 'signup' && (
            <label className="check-row" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={termsOk} onChange={e => setTermsOk(e.target.checked)} />
              <span>
                Li e concordo com os{' '}
                <a href="/termos" target="_blank" rel="noreferrer">Termos de Uso e a Política de Privacidade</a>.
              </span>
            </label>
          )}
          {err && <div className="error-box">{err}</div>}
          {msg && <div className="success-box">{msg}</div>}
          <div style={{ marginTop: 14 }}>
            <button className="primary" disabled={busy} style={{ width: '100%' }}>
              {mode === 'password' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link de acesso'}
            </button>
          </div>
        </form>
        <div className="row between" style={{ marginTop: 12 }}>
          {mode !== 'password' && <button className="ghost small" onClick={() => setMode('password')}>Entrar com senha</button>}
          {mode !== 'magic' && <button className="ghost small" onClick={() => setMode('magic')}>Entrar por link no e-mail</button>}
          {mode !== 'signup' && <button className="ghost small" onClick={() => setMode('signup')}>Criar conta</button>}
        </div>
        <p className="muted small" style={{ marginTop: 14, textAlign: 'center' }}>
          Ao entrar ou criar conta, você concorda com os{' '}
          <a href="/termos" target="_blank" rel="noreferrer">Termos de Uso e a Política de Privacidade</a>.
        </p>
      </div>
    </div>
  )
}
