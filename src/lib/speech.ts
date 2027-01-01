import type { ErrorCode, Lang, SpeakingSpeed } from '../types'

type SpeechResult = {
  results: ArrayLike<
    ArrayLike<{ transcript: string; confidence?: number }> & { isFinal?: boolean }
  >
}

export interface SpeechRecognizerOptions {
  interimResults?: boolean
}

export interface SpeechRecognizer {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: SpeechResult) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

export function speakText(
  text: string,
  lang: Lang,
  speed: SpeakingSpeed = 'normal',
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false
  }
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    utterance.rate = speed === 'slow' ? 0.8 : 1.0
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore synthesis cancel errors in unsupported browsers
    }
  }
}

export function createSpeechRecognizer(
  lang: Lang,
  onTranscript: (text: string) => void,
  onError: (code: ErrorCode) => void,
  onEnd: () => void,
  options?: SpeechRecognizerOptions,
): SpeechRecognizer | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognizer
    webkitSpeechRecognition?: new () => SpeechRecognizer
  }
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition
  if (!Ctor) {
    onError('mic_denied')
    return null
  }
  try {
    const rawRec = new Ctor()
    const useInterim = options?.interimResults ?? true
    rawRec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    rawRec.interimResults = useInterim
    rawRec.continuous = useInterim
    let cancelled = false
    let ended = false

    const rec: SpeechRecognizer = {
      get lang() {
        return rawRec.lang
      },
      set lang(v: string) {
        rawRec.lang = v
      },
      get interimResults() {
        return rawRec.interimResults
      },
      set interimResults(v: boolean) {
        rawRec.interimResults = v
      },
      get continuous() {
        return rawRec.continuous
      },
      set continuous(v: boolean) {
        rawRec.continuous = v
      },
      onresult: null,
      onerror: null,
      onend: null,
      start() {
        cancelled = false
        ended = false
        rawRec.start()
      },
      abort() {
        cancelled = true
        try {
          rawRec.abort()
        } catch {
          // Ignore if already stopped
        }
      },
    }

    rawRec.onresult = (event) => {
      if (cancelled) return
      const chunks: string[] = []
      for (let i = 0; i < event.results.length; i++) {
        const resultItem = event.results[i]
        if (!useInterim && resultItem?.isFinal === false) {
          continue
        }
        const piece = resultItem?.[0]?.transcript?.trim()
        if (piece) chunks.push(piece)
      }
      const text = chunks.join(' ').trim()
      if (text) {
        onTranscript(text)
      }
    }
    rawRec.onerror = (event) => {
      if (cancelled) return
      const err = event?.error ?? ''
      if (err === 'aborted') {
        return
      }
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
        onError('mic_denied')
      } else {
        onError('speech_not_understood')
      }
    }
    rawRec.onend = () => {
      if (cancelled || ended) return
      ended = true
      onEnd()
    }
    return rec
  } catch {
    onError('mic_denied')
    return null
  }
}

export interface ProcessedFileResult {
  ok: true
  previewUrl: string
  fileName: string
  fileType: string
  fileSize: number
  isPdf: boolean
  pageCount: number
  issueHint?: 'blurry' | 'glare' | null
}

export interface ProcessedFileError {
  ok: false
  errorCode: ErrorCode
}

const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB

export async function processDocumentFile(
  file: File,
): Promise<ProcessedFileResult | ProcessedFileError> {
  const nameLower = file.name.toLowerCase()
  const isPdf = file.type === 'application/pdf' || nameLower.endsWith('.pdf')
  const isJpg = file.type === 'image/jpeg' || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg')
  const isPng = file.type === 'image/png' || nameLower.endsWith('.png')

  if (!isPdf && !isJpg && !isPng) {
    return { ok: false, errorCode: 'unsupported_format' }
  }

  if (file.size === 0) {
    return { ok: false, errorCode: 'processing_failed' }
  }

  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, errorCode: 'file_too_large' }
  }

  if (isPdf) {
    const previewUrl = URL.createObjectURL(file)
    return {
      ok: true,
      previewUrl,
      fileName: file.name,
      fileType: file.type || 'application/pdf',
      fileSize: file.size,
      isPdf: true,
      pageCount: 0,
      issueHint: null,
    }
  }

  try {
    const bitmap = await createImageBitmap(file)
    const sampleCanvas = document.createElement('canvas')
    sampleCanvas.width = 100
    sampleCanvas.height = 100
    const sCtx = sampleCanvas.getContext('2d')
    if (!sCtx) {
      bitmap.close()
      return { ok: false, errorCode: 'processing_failed' }
    }
    sCtx.drawImage(bitmap, 0, 0, 100, 100)
    const { data } = sCtx.getImageData(0, 0, 100, 100)
    const gray = Array.from(
      { length: 10000 },
      (_, i) => 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2],
    )
    const bright = gray.filter((v) => v > 250).length
    const contrast =
      gray.reduce((sum, v, i) => sum + (i % 100 ? Math.abs(v - gray[i - 1]) : 0), 0) /
      gray.length

    let issueHint: 'blurry' | 'glare' | null = null
    if (bright > 9100) {
      issueHint = 'glare'
    } else if (Math.min(bitmap.width, bitmap.height) < 350 || contrast < 2.3) {
      issueHint = 'blurry'
    }

    // Compress large photos while keeping text readable (max width 1400px)
    const maxDim = 1400
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const targetW = Math.max(1, Math.round(bitmap.width * scale))
    const targetH = Math.max(1, Math.round(bitmap.height * scale))
    const outCanvas = document.createElement('canvas')
    outCanvas.width = targetW
    outCanvas.height = targetH
    const outCtx = outCanvas.getContext('2d')
    let previewUrl = ''
    let finalSize = file.size

    if (outCtx) {
      outCtx.drawImage(bitmap, 0, 0, targetW, targetH)
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82),
      )
      if (blob) {
        previewUrl = URL.createObjectURL(blob)
        finalSize = blob.size
      }
    }
    bitmap.close()
    sampleCanvas.width = 0
    sampleCanvas.height = 0
    outCanvas.width = 0
    outCanvas.height = 0

    if (!previewUrl) {
      previewUrl = URL.createObjectURL(file)
    }

    return {
      ok: true,
      previewUrl,
      fileName: file.name,
      fileType: 'image/jpeg',
      fileSize: finalSize,
      isPdf: false,
      pageCount: 1,
      issueHint,
    }
  } catch {
    return { ok: false, errorCode: 'processing_failed' }
  }
}
