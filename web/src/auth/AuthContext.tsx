import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  isAdmin: boolean
  loading: boolean
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState>({ session: null, profile: null, isAdmin: false, loading: true, refreshProfile: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  async function loadProfile(userId: string) {
    const { data: blocked } = await supabase.rpc('am_i_access_blocked')
    if (blocked === true) {
      await supabase.auth.signOut()
      setSession(null); setProfile(null); setIsAdmin(false)
      return
    }
    let { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (!data) {
      // autocorreção: contas criadas antes das migrations não têm perfil
      await supabase.rpc('ensure_profile').then(() => {})
      const retry = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
      data = retry.data
    }
    setProfile(data)
    // administrador geral do sistema (decidido no servidor; falha = não é admin)
    supabase.rpc('am_i_admin').then(({ data: adm }) => setIsAdmin(adm === true), () => setIsAdmin(false))
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (data.session) loadProfile(data.session.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (s) loadProfile(s.user.id)
      else { setProfile(null); setIsAdmin(false) }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{
      session, profile, isAdmin, loading,
      refreshProfile: async () => { if (session) await loadProfile(session.user.id) },
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
