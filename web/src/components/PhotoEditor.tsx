import { useCallback, useState } from 'react'
import Cropper from 'react-easy-crop'

// Editor de foto de perfil: recorte quadrado com zoom, saída padronizada
// (256×256 JPEG comprimido, ~10–20 KB) para não pesar no armazenamento.

export const AVATAR_SIZE = 256
export const AVATAR_JPEG_QUALITY = 0.82

interface Area { x: number; y: number; width: number; height: number }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    img.src = src
  })
}

async function cropToJpeg(src: string, area: Area): Promise<Blob> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem final.'))),
      'image/jpeg', AVATAR_JPEG_QUALITY))
}

// Converte o arquivo escolhido em uma URL exibível; .heic/.heif (fotos de iPhone)
// passam pelo conversor antes (carregado sob demanda — não pesa no bundle).
export async function fileToImageSrc(file: File): Promise<string> {
  const isHeic = /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type)
  if (isHeic) {
    const heic2any = (await import('heic2any')).default
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
    const blob = Array.isArray(out) ? out[0] : out
    return URL.createObjectURL(blob as Blob)
  }
  return URL.createObjectURL(file)
}

export default function PhotoEditor({ src, onCancel, onSave }: {
  src: string
  onCancel: () => void
  onSave: (jpeg: Blob) => Promise<void>
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [areaPx, setAreaPx] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const onCropComplete = useCallback((_: unknown, croppedAreaPixels: Area) => {
    setAreaPx(croppedAreaPixels)
  }, [])

  async function save() {
    if (!areaPx) return
    setBusy(true); setErr('')
    try {
      const blob = await cropToJpeg(src, areaPx)
      await onSave(blob)
    } catch (e: any) {
      setErr(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="modal-scrim" onClick={onCancel}>
      <div className="modal" style={{ width: 420 }} onClick={e => e.stopPropagation()}>
        <h3>Ajustar foto</h3>
        <p className="muted small">Arraste para posicionar e use o controle para aproximar. A foto é salva quadrada e compactada.</p>
        <div className="crop-area">
          <Cropper image={src} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false}
            onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onCropComplete} />
        </div>
        <div className="row" style={{ marginTop: 10, gap: 10 }}>
          <span className="muted small">Zoom</span>
          <input type="range" min={1} max={4} step={0.05} value={zoom}
            onChange={e => setZoom(Number(e.target.value))} style={{ flex: 1 }} title="Aproximar / afastar" />
        </div>
        {err && <div className="error-box">{err}</div>}
        <div className="row between" style={{ marginTop: 12 }}>
          <button onClick={onCancel} disabled={busy}>Cancelar</button>
          <button className="primary" onClick={save} disabled={busy || !areaPx}>{busy ? 'Salvando…' : 'Usar esta foto'}</button>
        </div>
      </div>
    </div>
  )
}
