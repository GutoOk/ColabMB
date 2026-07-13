import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { unblockUser } from '../lib/api'
import type { Profile } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import Avatar from '../components/Avatar'
import PhotoEditor, { fileToImageSrc } from '../components/PhotoEditor'

export default function ProfilePage() {
  const { session, profile, isAdmin, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [blocked, setBlocked] = useState<Profile[]>([])

  async function loadBlocked() {
    const { data } = await supabase.from('user_blocks')
      .select('blocked:profiles!user_blocks_blocked_id_fkey(*)')
      .eq('blocker_id', session!.user.id)
    setBlocked(((data ?? []) as any[]).map(r => r.blocked).filter(Boolean))
  }
  useEffect(() => { loadBlocked() }, [])

  async function unblock(p: Profile) {
    if (!confirm(`Desbloquear ${p.display_name}? Vocês voltarão a ver o conteúdo um do outro e a poder trocar mensagens.`)) return
    try { await unblockUser(p.id); loadBlocked() } catch (e: any) { alert(e.message) }
  }
  const [name, setName] = useState('')
  const [mb, setMb] = useState('')
  const [msg, setMsg] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [editSrc, setEditSrc] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (profile) {
      setName(profile.display_name)
      setMb(profile.mb_number ?? '')
    }
  }, [profile])

  async function save() {
    const { error } = await supabase.from('profiles').update({
      display_name: name.trim(), mb_number: mb.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', session!.user.id)
    if (error) setMsg(error.message)
    else { setMsg('Perfil atualizado.'); refreshProfile() }
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!file) return
    setMsg(''); setPhotoBusy(true)
    try {
      setEditSrc(await fileToImageSrc(file)) // .heic é convertido aqui
    } catch (err: any) {
      setMsg(err.message ?? 'Não foi possível abrir a imagem.')
    } finally { setPhotoBusy(false) }
  }

  async function savePhoto(jpeg: Blob) {
    const uid = session!.user.id
    const path = `${uid}.jpg`
    const { error } = await supabase.storage.from('avatars')
      .upload(path, jpeg, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' })
    if (error) throw new Error(error.message)
    const base = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    const url = `${base}?v=${Date.now()}` // cache-busting: a URL muda a cada troca de foto
    const { error: ep } = await supabase.from('profiles')
      .update({ photo_url: url, updated_at: new Date().toISOString() }).eq('id', uid)
    if (ep) throw new Error(ep.message)
    if (editSrc) URL.revokeObjectURL(editSrc)
    setEditSrc(null)
    setMsg('Foto atualizada.')
    refreshProfile()
  }

  async function removePhoto() {
    if (!confirm('Remover sua foto de perfil?')) return
    const uid = session!.user.id
    await supabase.storage.from('avatars').remove([`${uid}.jpg`])
    const { error } = await supabase.from('profiles')
      .update({ photo_url: null, updated_at: new Date().toISOString() }).eq('id', uid)
    if (error) setMsg(error.message)
    else { setMsg('Foto removida.'); refreshProfile() }
  }

  return (
    <div style={{ maxWidth: 520 }}>
      <div className="row between">
        <h1>Meu perfil</h1>
        {isAdmin && (
          <button className="primary small" onClick={() => navigate('/admin')}
            title="Administração geral do sistema (usuários, acesso @gmail, material apagado)">
            🛠 Ferramentas administrativas
          </button>
        )}
      </div>
      <div className="card">
        <p className="muted small">Seu e-mail ({session?.user.email}) não fica visível para outros usuários. A identidade exibida é o nome, o MB (opcional) e a foto.</p>

        <label>Foto de perfil</label>
        <div className="row" style={{ gap: 12, alignItems: 'center' }}>
          <span className="avatar-lg"><Avatar profile={profile} /></span>
          <div className="row" style={{ gap: 6 }}>
            <button className="small" disabled={photoBusy} onClick={() => fileRef.current?.click()}
              title="Enviar uma imagem (JPG, PNG, WebP ou HEIC) e recortar">
              {photoBusy ? 'Abrindo…' : profile?.photo_url ? 'Trocar foto' : 'Enviar foto'}
            </button>
            {profile?.photo_url && <button className="quiet small" onClick={removePhoto} title="Voltar a exibir as iniciais">Remover</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" style={{ display: 'none' }} onChange={onPickFile} />
        </div>
        <p className="muted small" style={{ marginTop: 4 }}>Aceita JPG, PNG, WebP e HEIC (fotos de iPhone). A imagem é recortada e compactada automaticamente.</p>

        <label>Nome de exibição</label>
        <input value={name} onChange={e => setName(e.target.value)} />
        <label>Número MB <span className="hint">(opcional, autodeclarado)</span></label>
        <input value={mb} onChange={e => setMb(e.target.value)} placeholder="Ex.: 12345" />
        {msg && <div className={msg.includes('atualizad') || msg.includes('removida') ? 'success-box' : 'error-box'}>{msg}</div>}
        <div style={{ marginTop: 12 }}><button className="primary" onClick={save}>Salvar</button></div>
      </div>

      <div className="card">
        <h3>Pessoas bloqueadas</h3>
        <p className="muted small">
          Você e uma pessoa bloqueada não veem chat, comentários nem sugestões um do outro,
          e não trocam mensagens privadas. Projetos e participação continuam visíveis para ambos.
        </p>
        {blocked.length === 0 && <p className="muted small">Você não bloqueou ninguém.</p>}
        {blocked.map(p => (
          <div className="list-item" key={p.id}>
            <span className="row" style={{ gap: 8 }}><Avatar profile={p} /> {p.display_name}
              {p.mb_number && <span className="muted small">MB {p.mb_number}</span>}</span>
            <button className="small" onClick={() => unblock(p)}>Desbloquear</button>
          </div>
        ))}
      </div>

      <p className="muted small" style={{ marginTop: 12 }}>
        <a href="/termos" target="_blank" rel="noreferrer">Termos de Uso e Política de Privacidade</a>
      </p>

      {editSrc && (
        <PhotoEditor src={editSrc} onSave={savePhoto}
          onCancel={() => { URL.revokeObjectURL(editSrc); setEditSrc(null) }} />
      )}
    </div>
  )
}
