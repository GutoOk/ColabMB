import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import LoginPage from './auth/LoginPage'
import Layout from './components/Layout'
import HomePage from './pages/HomePage'
import ProjectsPage from './pages/ProjectsPage'
import NewProjectPage from './pages/NewProjectPage'
import ProjectPage from './pages/ProjectPage'
import DocumentPage from './pages/DocumentPage'
import ChangeSetPage from './pages/ChangeSetPage'
import WorkspacePage from './pages/WorkspacePage'
import SearchPage from './pages/SearchPage'
import NotificationsPage from './pages/NotificationsPage'
import CalendarPage from './pages/CalendarPage'
import MessagesPage from './pages/MessagesPage'
import ProfilePage from './pages/ProfilePage'
import AdminPage from './pages/AdminPage'
import PublicVersionPage from './pages/PublicVersionPage'
import TermsPage from './pages/TermsPage'
import TermsGate from './components/TermsGate'
import { useLocation } from 'react-router-dom'

export default function App() {
  const { session, loading } = useAuth()
  const location = useLocation()

  // Páginas públicas: acessíveis sem login, isoladas do restante
  if (location.pathname.startsWith('/publicado/')) {
    return (
      <Routes>
        <Route path="/publicado/:slug" element={<PublicVersionPage />} />
      </Routes>
    )
  }
  if (location.pathname === '/termos') {
    return (
      <Routes>
        <Route path="/termos" element={<TermsPage />} />
      </Routes>
    )
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }} className="muted">Carregando…</div>
  if (!session) return <LoginPage />

  return (
    <TermsGate>
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/projetos" element={<ProjectsPage filter="mine" />} />
        <Route path="/publicos" element={<ProjectsPage filter="public" />} />
        <Route path="/projetos/novo" element={<NewProjectPage />} />
        <Route path="/projetos/:projectId" element={<ProjectPage />} />
        <Route path="/documentos/:documentId" element={<DocumentPage />} />
        <Route path="/sugestoes/:changeSetId" element={<ChangeSetPage />} />
        <Route path="/versoes-de-trabalho/:workspaceId" element={<WorkspacePage />} />
        <Route path="/busca" element={<SearchPage />} />
        <Route path="/notificacoes" element={<NotificationsPage />} />
        <Route path="/calendario" element={<CalendarPage />} />
        <Route path="/mensagens" element={<MessagesPage />} />
        <Route path="/pendencias" element={<Navigate to="/notificacoes" replace />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
    </TermsGate>
  )
}
