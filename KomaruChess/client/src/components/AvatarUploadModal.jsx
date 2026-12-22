import { useState, useCallback, useEffect, useRef } from 'react'
import { X, Upload, ClipboardPaste, Image as ImageIcon, Loader2 } from 'lucide-react'
import { t } from '../locales/translations'

const MAX_SIZE = 10 * 1024 * 1024 // 10 MB

// Compress any image File/Blob to a 256x256 JPEG data URL via <canvas>.
export function compressImageToAvatar(source) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(source)
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      canvas.width = 256
      canvas.height = 256
      const scale = Math.max(256 / img.width, 256 / img.height)
      const x = (256 - img.width * scale) / 2
      const y = (256 - img.height * scale) / 2
      ctx.drawImage(img, x, y, img.width * scale, img.height * scale)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

export function validateImageFile(file, lang) {
  if (!file) return t('selectImageError', lang)
  if (!file.type || !file.type.startsWith('image/')) return t('invalidImageType', lang)
  if (file.size > MAX_SIZE) return t('imageTooLarge', lang)
  return null
}

/**
 * Two-pane avatar upload modal:
 *  - left: Drag & Drop zone («Перетащите изображение сюда»)
 *  - right: «Выбрать файлы» (file explorer) + «Вставить из буфера обмена»
 *           (navigator.clipboard.read(), plus Ctrl+V paste while open)
 * On success calls onAvatar(dataUrl) with the 256x256 compressed image.
 */
export default function AvatarUploadModal({ open, onClose, onAvatar, lang = 'ru' }) {
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  const handleSource = useCallback(async (source) => {
    if (!source) return
    setError('')
    setBusy(t('compressingImage', lang))
    try {
      const dataUrl = await compressImageToAvatar(source)
      setBusy('')
      onAvatar?.(dataUrl)
      onClose?.()
    } catch (err) {
      console.error('Avatar compression failed:', err)
      setBusy('')
      setError(t('imageProcessingError', lang))
    }
  }, [lang, onAvatar, onClose])

  const pickFile = useCallback((file) => {
    const problem = validateImageFile(file, lang)
    if (problem) {
      setError(problem)
      return
    }
    handleSource(file)
  }, [handleSource, lang])

  const handleFileInputChange = useCallback((e) => {
    const file = e.target.files?.[0]
    if (file) pickFile(file)
    e.target.value = ''
  }, [pickFile])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) {
      pickFile(file)
    } else {
      setError(t('selectImageError', lang))
    }
  }, [pickFile, lang])

  const handlePasteFromClipboard = useCallback(async () => {
    setError('')
    try {
      if (!navigator.clipboard?.read) throw new Error('clipboard.read unavailable')
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find(x => x.startsWith('image/'))
        if (type) {
          const blob = await item.getType(type)
          await handleSource(blob)
          return
        }
      }
      setError(t('noImageInClipboard', lang))
    } catch (err) {
      setError(t('clipboardReadFailed', lang))
    }
  }, [handleSource, lang])

  // Ctrl+V while the modal is open pastes an image from the clipboard.
  useEffect(() => {
    if (!open) return undefined
    const onPaste = (e) => {
      const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'))
      if (item) {
        e.preventDefault()
        handleSource(item.getAsFile())
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('paste', onPaste)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('paste', onPaste)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, handleSource, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('uploadPhoto', lang)}
    >
      <div
        className="modal-overlay w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--komaru-border)]">
          <h3 className="text-lg font-semibold text-[var(--komaru-text)]">{t('uploadPhoto', lang)}</h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--komaru-text-muted)] hover:bg-[var(--komaru-hover-bg)] hover:text-[var(--komaru-text)] transition-all duration-200 ease-in-out"
            aria-label={t('cancel', lang)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2">
          {/* Left: Drag & Drop */}
          <div
            className={`m-5 mb-5 md:mb-5 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-3 text-center p-8 min-h-[220px] transition-all duration-200 ease-in-out ${dragOver ? 'border-[var(--komaru-accent)] bg-[var(--komaru-accent)]/10' : 'border-[var(--komaru-border)] hover:border-[var(--komaru-accent)]/60'}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <ImageIcon className={`w-12 h-12 transition-all duration-200 ${dragOver ? 'text-[var(--komaru-accent)] scale-110' : 'text-[var(--komaru-text-dim)]'}`} />
            <p className="font-medium text-[var(--komaru-text)]">{t('dragImageHere', lang)}</p>
            <p className="text-sm text-[var(--komaru-text-muted)]">{t('clickToChoose', lang)}</p>
            <p className="text-xs text-[var(--komaru-text-dim)]">{t('supportedFormats', lang)}</p>
          </div>

          {/* Right: buttons */}
          <div className="px-5 pb-5 md:pl-0 flex flex-col justify-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!!busy}
              className="btn-primary w-full flex items-center justify-center gap-2 transition-all duration-200 ease-in-out"
            >
              <Upload className="w-5 h-5" />
              {t('chooseFiles', lang)}
            </button>
            <button
              onClick={handlePasteFromClipboard}
              disabled={!!busy}
              className="btn-outline w-full flex items-center justify-center gap-2 transition-all duration-200 ease-in-out"
            >
              <ClipboardPaste className="w-5 h-5" />
              {t('pasteFromClipboard', lang)}
            </button>
            <p className="text-xs text-[var(--komaru-text-dim)] text-center">{t('pasteHint', lang)}</p>

            {busy && (
              <div className="flex items-center justify-center gap-2 text-sm text-[var(--komaru-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                {busy}
              </div>
            )}
            {error && (
              <p className="text-sm text-red-400 text-center" role="alert">{error}</p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileInputChange}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
