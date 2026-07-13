import TermsBody, { TERMS_VERSION } from '../content/TermsContent'

// Página pública dos Termos de Uso e Política de Privacidade (rota /termos).
// Acessível com ou sem login — inclusive a partir da tela de cadastro.
export default function TermsPage() {
  return (
    <div className="terms-page">
      <div className="card" style={{ maxWidth: 760, margin: '24px auto' }}>
        <h1 style={{ color: 'var(--primary)' }}>ColabMB — Termos de Uso e Política de Privacidade</h1>
        <TermsBody />
        <p className="muted small" style={{ marginTop: 16 }}>
          Versão {TERMS_VERSION}. Dúvidas? Fale com a administração pelo e-mail indicado acima.
        </p>
      </div>
    </div>
  )
}
