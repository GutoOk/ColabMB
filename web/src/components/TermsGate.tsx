import { ReactNode, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import TermsBody, { TermsSummary, TERMS_VERSION } from '../content/TermsContent'

// Trava de aceite dos Termos: bloqueia o uso até o usuário logado aceitar a versão
// vigente. Cobre todos os caminhos de entrada (senha, link por e-mail, Google) e
// futuras atualizações dos termos (nova versão => novo aceite). O aceite é gravado
// no servidor (RPC accept_terms) como prova: usuário + versão + data/hora + navegador.
export default function TermsGate({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  // null = verificando; true = ok; false = precisa aceitar
  const [accepted, setAccepted] = useState<boolean | null>(null)
  const [version, setVersion] = useState(TERMS_VERSION)
  const [checked, setChecked] = useState(false)
  const [showFull, setShowFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')

  async function checkAcceptance() {
    if (!session) { setAccepted(null); return }
    setAccepted(null); setLoadError('')
    try {
      const { data: v } = await supabase.rpc('current_terms_version')
      const ver = typeof v === 'string' && v ? v : TERMS_VERSION
      const { data, error } = await supabase.rpc('has_accepted_terms')
      if (error) throw error
      setVersion(ver)
      setAccepted(data === true)
    } catch (error: any) {
      setLoadError(error?.message || 'Não foi possível verificar o aceite dos Termos.')
    }
  }

  useEffect(() => {
    checkAcceptance()
  }, [session?.user.id])

  if (!session || accepted === true) return <>{children}</>
  if (accepted === null) return <div style={{ padding: 40, textAlign: 'center' }}>
    {loadError ? <div className="card" style={{ maxWidth: 560, margin: '0 auto' }}>
      <h2>Não foi possível verificar os Termos</h2>
      <p className="error-box">{loadError}</p>
      <div className="row"><button onClick={checkAcceptance}>Tentar novamente</button><button className="quiet" onClick={() => supabase.auth.signOut()}>Sair</button></div>
    </div> : <span className="muted">Carregando…</span>}
  </div>

  async function accept() {
    setBusy(true)
    const { error } = await supabase.rpc('accept_terms', {
      p_version: version, p_user_agent: navigator.userAgent,
    })
    setBusy(false)
    if (error) { alert(error.message); return }
    setAccepted(true)
  }

  async function decline() {
    if (!confirm('Sem aceitar os Termos de Uso não é possível usar o ColabMB. Deseja sair da sua conta?')) return
    await supabase.auth.signOut()
  }

  return (
    <div className="terms-gate">
      <div className="card terms-gate-card">
        <h1 style={{ color: 'var(--primary)' }}>Termos de Uso e Privacidade</h1>
        <p className="muted">
          Para usar o ColabMB você precisa ler e aceitar os Termos de Uso e a Política de
          Privacidade (versão {version}). Em resumo:
        </p>
        <TermsSummary />
        <button className="ghost small" onClick={() => setShowFull(!showFull)}>
          {showFull ? 'Ocultar o texto completo' : 'Ler o texto completo'}
        </button>
        {showFull && <div className="terms-scroll"><TermsBody /></div>}
        <label className="check-row" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
          Li e concordo com os Termos de Uso e a Política de Privacidade.
        </label>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" disabled={!checked || busy} onClick={accept}
            title="Registrar o aceite e entrar">Aceitar e continuar</button>
          <button className="quiet" disabled={busy} onClick={decline}>Não aceito (sair)</button>
        </div>
        <p className="muted small" style={{ marginTop: 10 }}>
          O aceite fica registrado (data, hora e versão) como comprovação. O texto completo
          está sempre disponível em <a href="/termos" target="_blank" rel="noreferrer">/termos</a>.
        </p>
      </div>
    </div>
  )
}
