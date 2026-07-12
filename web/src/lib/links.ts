// Identificação de links para a aba Anexos: tipo, rótulo, ícone e miniatura.
// A Edge Function `link-preview` (se publicada) complementa com título/descrição/
// imagem Open Graph; sem ela, estas heurísticas locais garantem o básico.
import { supabase } from './supabase'

export interface LinkInfo {
  kind: string
  label: string
  icon: string
  thumb: string | null
}

export const KIND_LABELS: Record<string, { label: string; icon: string }> = {
  youtube: { label: 'Vídeo (YouTube)', icon: '▶️' },
  drive: { label: 'Google Drive', icon: '🟩' },
  gdoc: { label: 'Google Docs', icon: '📄' },
  gsheet: { label: 'Google Planilhas', icon: '📊' },
  gslides: { label: 'Google Apresentações', icon: '📽️' },
  gform: { label: 'Google Formulários', icon: '📋' },
  image: { label: 'Imagem', icon: '🖼️' },
  video: { label: 'Vídeo', icon: '🎬' },
  audio: { label: 'Áudio', icon: '🎧' },
  pdf: { label: 'PDF', icon: '📕' },
  document: { label: 'Documento', icon: '📄' },
  spreadsheet: { label: 'Planilha', icon: '📊' },
  presentation: { label: 'Apresentação', icon: '📽️' },
  website: { label: 'Página da web', icon: '🔗' },
}

export function detectLink(rawUrl: string): LinkInfo {
  let u: URL
  try { u = new URL(rawUrl) } catch { return { kind: 'website', ...KIND_LABELS.website, thumb: null } }
  const host = u.hostname.toLowerCase()
  const path = u.pathname.toLowerCase()

  // YouTube: miniatura direta do próprio YouTube
  const yt = rawUrl.match(/(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i)
  if (yt) return { kind: 'youtube', ...KIND_LABELS.youtube, thumb: `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg` }

  if (host === 'docs.google.com') {
    if (path.startsWith('/document')) return { kind: 'gdoc', ...KIND_LABELS.gdoc, thumb: null }
    if (path.startsWith('/spreadsheets')) return { kind: 'gsheet', ...KIND_LABELS.gsheet, thumb: null }
    if (path.startsWith('/presentation')) return { kind: 'gslides', ...KIND_LABELS.gslides, thumb: null }
    if (path.startsWith('/forms')) return { kind: 'gform', ...KIND_LABELS.gform, thumb: null }
    return { kind: 'drive', ...KIND_LABELS.drive, thumb: null }
  }
  if (host === 'drive.google.com') {
    // arquivos do Drive têm miniatura pública quando o link é compartilhado
    const id = rawUrl.match(/\/d\/([\w-]+)|[?&]id=([\w-]+)/)
    const fileId = id?.[1] ?? id?.[2]
    return {
      kind: 'drive', ...KIND_LABELS.drive,
      thumb: fileId ? `https://drive.google.com/thumbnail?id=${fileId}&sz=w400` : null,
    }
  }

  if (/\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(rawUrl)) return { kind: 'image', ...KIND_LABELS.image, thumb: rawUrl }
  if (/\.(mp4|webm|mov|mkv)(\?.*)?$/i.test(rawUrl)) return { kind: 'video', ...KIND_LABELS.video, thumb: null }
  if (/\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(rawUrl)) return { kind: 'audio', ...KIND_LABELS.audio, thumb: null }
  if (/\.pdf(\?.*)?$/i.test(rawUrl)) return { kind: 'pdf', ...KIND_LABELS.pdf, thumb: null }
  if (/\.(docx?|odt|rtf)(\?.*)?$/i.test(rawUrl)) return { kind: 'document', ...KIND_LABELS.document, thumb: null }
  if (/\.(xlsx?|ods|csv)(\?.*)?$/i.test(rawUrl)) return { kind: 'spreadsheet', ...KIND_LABELS.spreadsheet, thumb: null }
  if (/\.(pptx?|odp)(\?.*)?$/i.test(rawUrl)) return { kind: 'presentation', ...KIND_LABELS.presentation, thumb: null }

  // site genérico: favicon como miniatura mínima
  return { kind: 'website', ...KIND_LABELS.website, thumb: `https://www.google.com/s2/favicons?domain=${host}&sz=64` }
}

// Metadados da fonte (og:title/description/image) via Edge Function; falha vira {}.
export async function fetchPreview(url: string): Promise<{ title?: string; description?: string; image?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('link-preview', { body: { url } })
    if (error || !data || (data as any).error) return {}
    const d = data as any
    return { title: d.title ?? undefined, description: d.description ?? undefined, image: d.image ?? undefined }
  } catch {
    return {}
  }
}

export function linkDomain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}
