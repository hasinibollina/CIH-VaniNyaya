import { useEffect, useRef, useState } from 'react'
import { SAMPLE_OCR_EXTRACTION } from '../data/mockData'
import { createSpeechRecognizer, processDocumentFile } from '../lib/speech'
import type { SpeechRecognizer } from '../lib/speech'
import {
  listenForStructuredAnswer,
  speakEnginePrompt,
  stopEngineSpeech,
} from '../lib/voiceAdapter'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ErrorNotice,
  FixedBottomAction,
  Icon,
  INPUT_CLASS,
  LoadingCard,
  VoiceFieldButton,
} from '../components/Layout'
import type {
  ApiConflictItem,
  ApiFollowUpQuestion,
  ApiLowConfidenceField,
  DocKey,
  ErrorCode,
  ExtractionResponsePayload,
  FarmerProfile,
  Lang,
  OcrLandRecordPayload,
  SpeakingSpeed,
  UploadedDocMeta,
} from '../types'

function SampleDocGraphic({ docKey, lang }: { docKey: DocKey; lang: Lang }) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  return (
    <div className="relative rounded-[12px] border-2 border-dashed border-vn-border bg-vn-bg p-4">
      <span className="inline-block rounded-[8px] bg-vn-amber px-3 py-1 text-[16px] font-bold text-vn-text">
        {t('नमूना (असली कागज़ नहीं)', 'SAMPLE (Not real data)')}
      </span>
      <div className="mt-3 space-y-1.5 text-[16px] text-vn-muted">
        <p className="font-bold text-vn-text">
          {docKey === 'khasra'
            ? t('खसरा (P-II) — मध्य प्रदेश', 'Khasra (P-II) — Sample')
            : t('B-1 (खतौनी) — मध्य प्रदेश', 'B-1 (Khatauni) — Sample')}
        </p>
        <p>{t('गाँव: नमूना ग्राम · तहसील: नमूना', 'Village: Sample · Tehsil: Sample')}</p>
        <p>{t('खसरा क्र.: 000/0 · रकबा: 0.00 हे.', 'Khasra No.: 000/0 · Area: 0.00 ha')}</p>
      </div>
    </div>
  )
}

export function ChooseDocumentScreen({
  lang,
  uploadedDocs,
  onSelectDoc,
  onContinue,
}: {
  lang: Lang
  uploadedDocs: Record<DocKey, boolean>
  onSelectDoc: (doc: DocKey) => void
  onContinue: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const docs: Array<{ key: DocKey; titleHi: string; titleEn: string; needed: boolean }> = [
    { key: 'khasra', titleHi: 'खसरा', titleEn: 'Khasra', needed: true },
    { key: 'b1', titleHi: 'B-1 (खतौनी)', titleEn: 'B-1 (Khatauni)', needed: false },
  ]
  const anyDone = uploadedDocs.khasra || uploadedDocs.b1

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('कागज़ चुनें', 'Choose document')}
      </h2>

      {docs.map((d) => {
        const done = uploadedDocs[d.key]
        return (
          <div key={d.key} className={`${CARD_CLASS} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[24px] font-bold text-vn-text">
                {t(d.titleHi, d.titleEn)}
              </h3>
              <span
                className={`rounded-[8px] px-3 py-1 text-[16px] font-bold ${
                  done
                    ? 'bg-vn-green-soft text-vn-green border border-vn-green'
                    : d.needed
                      ? 'bg-vn-amber text-vn-text border border-vn-amber-border'
                      : 'bg-vn-bg text-vn-muted border border-vn-border'
                }`}
              >
                {done
                  ? t('हो गया ✓', 'Done ✓')
                  : d.needed
                    ? t('ज़रूरी', 'Needed')
                    : t('वैकल्पिक', 'Optional')}
              </span>
            </div>

            <SampleDocGraphic docKey={d.key} lang={lang} />

            <button
              type="button"
              onClick={() => onSelectDoc(d.key)}
              className={done ? BTN_SECONDARY : BTN_PRIMARY}
            >
              {done
                ? t(`${t(d.titleHi, d.titleEn)} बदलें`, `Replace ${t(d.titleHi, d.titleEn)}`)
                : t(`${t(d.titleHi, d.titleEn)} डालें`, `Add ${t(d.titleHi, d.titleEn)}`)}
            </button>
          </div>
        )
      })}

      <details className={CARD_CLASS}>
        <summary className="min-h-[48px] cursor-pointer py-2 text-[20px] font-bold text-vn-green">
          {t('कहाँ से मिलेगा?', 'Where to get it?')}
        </summary>
        <div className="mt-2 space-y-2 text-[16px] text-vn-text">
          <p>
            <strong>{t('मध्य प्रदेश:', 'Madhya Pradesh:')}</strong>{' '}
            {t(
              'MP Bhulekh (mpbhulekh.gov.in), लोक सेवा केंद्र, MP ऑनलाइन कियोस्क या CSC से।',
              'MP Bhulekh (mpbhulekh.gov.in), Lok Seva Kendra, MP Online kiosk, or CSC.',
            )}
          </p>
        </div>
      </details>

      {anyDone && (
        <FixedBottomAction>
          <button type="button" onClick={onContinue} className={BTN_PRIMARY}>
            {t('आगे जाँच करें', 'Continue to review')}
          </button>
        </FixedBottomAction>
      )}
    </div>
  )
}

export function AddDocumentScreen({
  lang,
  docKey,
  onFileReady,
  onOcrJsonLoaded,
  onUseSample,
}: {
  lang: Lang
  docKey: DocKey
  onFileReady: (
    meta: UploadedDocMeta,
    previewUrl: string,
    issueHint?: 'blurry' | 'glare' | null,
    file?: File,
  ) => void
  onOcrJsonLoaded: (extraction: ExtractionResponsePayload) => void
  onUseSample: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null)
  const [jsonError, setJsonError] = useState('')
  const [rawJson, setRawJson] = useState('')
  const [showJsonBox, setShowJsonBox] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleFile(file?: File) {
    if (!file) return
    setErrorCode(null)
    setBusy(true)
    const result = await processDocumentFile(file)
    setBusy(false)
    if (!result.ok) {
      setErrorCode(result.errorCode)
      return
    }
    onFileReady(
      {
        docKey,
        fileName: result.fileName,
        fileType: result.fileType,
        fileSize: result.fileSize,
        isPdf: result.isPdf,
        pageCount: result.pageCount,
        clarityFailures: result.issueHint ? 1 : 0,
      },
      result.previewUrl,
      result.issueHint,
      file,
    )
  }

  function handleLoadRawOcrJson() {
    setJsonError('')
    if (!rawJson.trim()) {
      setJsonError(t('OCR JSON खाली है।', 'OCR JSON is empty.'))
      return
    }
    try {
      const parsed = JSON.parse(rawJson) as ExtractionResponsePayload
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.records)) {
        setJsonError(
          t(
            'अमान्य OCR JSON: इसमें records सूची होनी चाहिए।',
            'Invalid OCR JSON: expected ExtractionResponse with records array.',
          ),
        )
        return
      }
      if (!parsed.success || parsed.records.length === 0) {
        setJsonError(
          parsed.message ||
            t('OCR निष्कर्षण असफल रहा या कोई रिकॉर्ड नहीं मिला।', 'OCR extraction failed or returned no records.'),
        )
        return
      }
      onOcrJsonLoaded(parsed)
    } catch {
      setJsonError(t('JSON प्रारूप सही नहीं है।', 'Malformed JSON syntax.'))
    }
  }

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[28px] font-bold text-vn-text">
          {docKey === 'khasra'
            ? t('खसरा की फ़ोटो डालें', 'Add Khasra photo')
            : t('B-1 (खतौनी) डालें', 'Add B-1 (Khatauni)')}
        </h2>

        <ul className="list-disc space-y-1.5 pl-6 text-[18px] text-vn-text">
          <li>{t('पूरा कागज़ दिखे', 'Keep the whole paper inside')}</li>
          <li>{t('रोशनी अच्छी हो', 'Use good light')}</li>
          <li>{t('हाथ न हिले', 'Hold your hand steady')}</li>
        </ul>

        <p className="rounded-[8px] bg-vn-bg px-3 py-2 text-[16px] font-bold text-vn-muted">
          {t('JPG, PNG या PDF · 5 MB तक', 'JPG, PNG or PDF · Up to 5 MB')}
        </p>
      </div>

      {errorCode && (
        <ErrorNotice code={errorCode} lang={lang} onRetry={() => setErrorCode(null)} />
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.currentTarget.value = ''
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.currentTarget.value = ''
        }}
      />

      <div className="space-y-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraRef.current?.click()}
          className={BTN_PRIMARY}
        >
          <Icon name="camera" size={24} />
          <span>{busy ? t('जाँच रहे हैं…', 'Checking…') : t('फ़ोटो लें', 'Take photo')}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className={BTN_SECONDARY}
        >
          <Icon name="doc" size={24} />
          <span>{t('फ़ोन से चुनें', 'Choose from phone')}</span>
        </button>

        <button
          type="button"
          onClick={() => onOcrJsonLoaded(SAMPLE_OCR_EXTRACTION)}
          className={BTN_SECONDARY}
        >
          {t('नमूना MP खसरा OCR JSON से आज़माएँ', 'Try with sample MP Khasra OCR JSON')}
        </button>

        <button
          type="button"
          onClick={() => {
            setShowJsonBox((v) => !v)
            onUseSample
          }}
          className={BTN_SECONDARY}
        >
          {t('टीममेट का OCR JSON पेस्ट करें', 'Paste Teammate 1 OCR JSON')}
        </button>
      </div>

      {showJsonBox && (
        <div className={`${CARD_CLASS} space-y-3`}>
          <label htmlFor="raw-ocr-json" className="block text-[18px] font-bold text-vn-text">
            {t('ExtractionResponse JSON पेस्ट करें', 'Paste ExtractionResponse JSON')}
          </label>
          <textarea
            id="raw-ocr-json"
            rows={5}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value)
              setJsonError('')
            }}
            placeholder={t(
              'यहाँ पूरा OCR JSON पेस्ट करें (या ऊपर नमूना बटन दबाएँ)',
              'Paste full OCR JSON here (or click Try with sample JSON above)',
            )}
            className={`${INPUT_CLASS} text-[14px] font-mono`}
          />
          {jsonError && (
            <p role="alert" className="text-[16px] font-bold text-vn-red">
              {jsonError}
            </p>
          )}
          <button type="button" onClick={handleLoadRawOcrJson} className={BTN_PRIMARY}>
            {t('OCR डेटा लोड करें', 'Load OCR data')}
          </button>
        </div>
      )}
    </div>
  )
}

export function PreviewScreen({
  lang,
  meta,
  previewUrl,
  issueHint,
  failures,
  busy = false,
  uploadError = null,
  onSend,
  onRetake,
  onChangeFile,
  onHelp,
}: {
  lang: Lang
  meta: UploadedDocMeta
  previewUrl: string
  issueHint: 'blurry' | 'glare' | null
  failures: number
  busy?: boolean
  uploadError?: string | null
  onSend: () => void
  onRetake: () => void
  onChangeFile: () => void
  onHelp: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('कागज़ जाँचें', 'Check document')}
      </h2>

      {issueHint && (
        <div
          role="alert"
          className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 text-[18px] font-bold text-vn-red"
        >
          {issueHint === 'glare'
            ? t(
                'फ़ोटो में चमक (ग्लैयर) दिख रही है। कृपया छाया में साफ़ फ़ोटो लें।',
                'There is glare on the photo. Please take a clear photo without reflection.',
              )
            : t(
                'फ़ोटो धुंधली लग रही है। कृपया साफ़ फ़ोटो लें।',
                'The photo looks blurry. Please take a clearer photo.',
              )}
        </div>
      )}

      {failures >= 3 && (
        <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4 space-y-3">
          <p className="text-[18px] font-bold text-vn-text">
            {t(
              'तीन बार कोशिश के बाद भी साफ़ फ़ोटो नहीं आई। आप मदद केंद्र से सहायता ले सकते हैं।',
              'After three tries, the photo is still unclear. You can get help at a CSC.',
            )}
          </p>
          <button type="button" onClick={onHelp} className={BTN_SECONDARY}>
            {t('मदद केंद्र देखें', 'See Help & CSC')}
          </button>
        </div>
      )}

      <div className={`${CARD_CLASS} space-y-3`}>
        {meta.isPdf ? (
          <div className="space-y-2 rounded-[12px] border-2 border-vn-border bg-vn-bg p-4 text-center">
            <Icon name="doc" size={40} />
            <p className="text-[20px] font-bold text-vn-text">{meta.fileName}</p>
            <p className="text-[16px] text-vn-muted">
              {meta.pageCount > 0
                ? t(`PDF · सभी ${meta.pageCount} पेज तैयार`, `PDF · All ${meta.pageCount} pages ready`)
                : t('PDF · भेजने के लिए तैयार', 'PDF · Ready to upload')}
            </p>
          </div>
        ) : previewUrl ? (
          <img
            src={previewUrl}
            alt={t('चुने गए कागज़ की फ़ोटो', 'Selected document preview')}
            className="max-h-[360px] w-full rounded-[12px] border border-vn-border object-contain bg-vn-bg"
          />
        ) : (
          <SampleDocGraphic docKey={meta.docKey} lang={lang} />
        )}
      </div>

      {uploadError && (
        <div
          role="alert"
          className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 text-[17px] font-bold text-vn-red"
        >
          {uploadError}
        </div>
      )}

      <FixedBottomAction>
        <div className="space-y-3">
          <button type="button" disabled={busy} onClick={onSend} className={BTN_PRIMARY}>
            {busy ? t('भेज और पढ़ रहे हैं…', 'Uploading & reading…') : t('यही भेजें', 'Send this')}
          </button>
          <button type="button" disabled={busy} onClick={onRetake} className={BTN_SECONDARY}>
            {t('फिर लें', 'Retake')}
          </button>
          <button type="button" disabled={busy} onClick={onChangeFile} className={BTN_SECONDARY}>
            {t('फ़ाइल बदलें', 'Change file')}
          </button>
        </div>
      </FixedBottomAction>
    </div>
  )
}

export function UploadReadingScreen({
  lang,
  isOffline,
  onDone,
  onCancel,
}: {
  lang: Lang
  isOffline: boolean
  onDone: () => void
  onCancel: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [percent, setPercent] = useState(25)

  useEffect(() => {
    if (isOffline) return
    const id = window.setInterval(() => {
      setPercent((p) => (p >= 100 ? 100 : p + 25))
    }, 250)
    return () => window.clearInterval(id)
  }, [isOffline])

  useEffect(() => {
    if (percent >= 100 && !isOffline) {
      const doneTimer = window.setTimeout(onDone, 300)
      return () => window.clearTimeout(doneTimer)
    }
  }, [percent, isOffline, onDone])

  if (isOffline) {
    return (
      <ErrorNotice
        code="offline_upload"
        lang={lang}
        onRetry={onDone}
        secondaryLabel={t('रद्द करें', 'Cancel')}
        onSecondary={onCancel}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between text-[18px] font-bold">
          <span>{t('OCR जाँच रहे हैं…', 'Reading OCR data…')}</span>
          <span>{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2 h-4 w-full overflow-hidden rounded-full bg-vn-bg border border-vn-border"
        >
          <div className="h-full bg-vn-green" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <LoadingCard
        icon="doc"
        message={t('आपका कागज़ सत्यापित हो रहा है…', 'Validating extracted record…')}
        actionLabel={t('रद्द करें', 'Cancel')}
        onAction={onCancel}
      />
    </div>
  )
}

export function ConfirmDetailsScreen({
  lang,
  ocrRecord,
  allRecords,
  selectedRecordIndex = 0,
  onSelectRecordIndex,
  farmer,
  confirmedFields,
  fieldOverrides,
  provenanceRecords,
  conflicts,
  lowConfidencePrompts,
  onConfirmField,
  onOverrideField,
  onResolveConflict,
  onConfirmAll,
}: {
  lang: Lang
  ocrRecord: OcrLandRecordPayload
  allRecords?: OcrLandRecordPayload[]
  selectedRecordIndex?: number
  onSelectRecordIndex?: (idx: number) => void
  farmer: FarmerProfile
  confirmedFields: string[]
  fieldOverrides: Record<string, string>
  provenanceRecords?: Array<{ field: string; effective_value?: string | null }>
  conflicts: ApiConflictItem[]
  lowConfidencePrompts: ApiLowConfidenceField[]
  onConfirmField: (field: string) => void
  onOverrideField: (field: string, newVal: string) => void
  onResolveConflict: (field: string, resolution: 'use_ocr' | 'use_registration') => void
  onConfirmAll: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [editingField, setEditingField] = useState<string | null>(null)
  const [draftVal, setDraftVal] = useState('')
  const [listening, setListening] = useState(false)
  const recRef = useRef<SpeechRecognizer | null>(null)

  const lowConfMap = new Map(lowConfidencePrompts.map((p) => [p.field, p]))
  const provenanceMap = new Map(
    (provenanceRecords ?? []).map((p) => [p.field, p.effective_value ?? '']),
  )

  const rows: Array<{ key: keyof OcrLandRecordPayload; labelHi: string; labelEn: string }> = [
    { key: 'landholder_name', labelHi: 'भूमिस्वामी का नाम', labelEn: 'Landholder name' },
    { key: 'father_or_husband_name', labelHi: 'पिता / पति का नाम', labelEn: 'Father / husband name' },
    { key: 'district', labelHi: 'जिला', labelEn: 'District' },
    { key: 'tehsil', labelHi: 'तहसील', labelEn: 'Tehsil' },
    { key: 'village', labelHi: 'गाँव', labelEn: 'Village' },
    { key: 'record_year', labelHi: 'अभिलेख वर्ष', labelEn: 'Record year' },
    { key: 'khata_number', labelHi: 'खाता क्रमांक', labelEn: 'Khata number' },
    { key: 'khasra_number', labelHi: 'खसरा नंबर', labelEn: 'Khasra number' },
    { key: 'total_area', labelHi: 'ज़मीन का रकबा', labelEn: 'Land area' },
    { key: 'land_share', labelHi: 'हिस्सा / अंश', labelEn: 'Ownership share' },
    { key: 'land_type', labelHi: 'भूमि का प्रकार', labelEn: 'Land type' },
    { key: 'crop_details', labelHi: 'फसल विवरण', labelEn: 'Crop details' },
  ]

  useEffect(() => {
    return () => {
      recRef.current?.abort()
      recRef.current = null
    }
  }, [])

  function startVoiceEdit(fieldKey: string) {
    if (listening && editingField === fieldKey) {
      recRef.current?.abort()
      recRef.current = null
      setListening(false)
      return
    }
    recRef.current?.abort()
    recRef.current = null
    const rec = createSpeechRecognizer(
      lang,
      (val) => setDraftVal(val),
      () => setListening(false),
      () => setListening(false),
      { interimResults: false },
    )
    if (rec) {
      recRef.current = rec
      setEditingField(fieldKey)
      try {
        setListening(true)
        rec.start()
      } catch {
        setListening(false)
      }
    }
  }

  const allResolved = conflicts.length === 0 && lowConfidencePrompts.length === 0

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('क्या यह जानकारी सही है?', 'Is this information correct?')}
      </h2>

      <div className={`${CARD_CLASS} flex flex-wrap items-center justify-between gap-2 text-[16px]`}>
        <span>
          <strong>{t('दस्तावेज़ प्रकार:', 'Document type:')}</strong> {ocrRecord.document_type}
        </span>
        {typeof ocrRecord.extraction_confidence === 'number' && (
          <span className="rounded-[8px] border border-vn-border bg-vn-bg px-3 py-1 font-bold text-vn-text">
            {t('OCR विश्वास:', 'OCR confidence:')} {Math.round(ocrRecord.extraction_confidence * 100)}%
          </span>
        )}
      </div>

      {allRecords && allRecords.length > 1 && onSelectRecordIndex && (
        <div className={`${CARD_CLASS} space-y-2`}>
          <p className="text-[16px] font-bold text-vn-text">
            {t(
              `इस कागज़ में ${allRecords.length} खातेदार मिले — चुनें:`,
              `${allRecords.length} landholders found — select one:`,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {allRecords.map((rec, idx) => (
              <button
                key={`${rec.landholder_name ?? 'owner'}-${idx}`}
                type="button"
                onClick={() => onSelectRecordIndex(idx)}
                className={`min-h-[44px] rounded-[8px] border px-3 py-1.5 text-[15px] font-bold ${
                  idx === selectedRecordIndex
                    ? 'border-vn-green bg-vn-green text-white'
                    : 'border-vn-border bg-white text-vn-text'
                }`}
              >
                {rec.landholder_name || `#${idx + 1}`}
                {rec.land_share ? ` (${rec.land_share})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}

      {conflicts.map((conflict) => (
        <div
          key={conflict.field}
          className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4 space-y-3"
        >
          <p className="text-[18px] font-bold text-vn-text">
            {t(conflict.prompt_hi, conflict.prompt_en)}
          </p>
          <p className="text-[16px] text-vn-muted">
            {t('मूल OCR मान सुरक्षित रखा गया है:', 'Original OCR value retained:')} {conflict.ocr_value}
          </p>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onResolveConflict(conflict.field, 'use_ocr')}
              className={BTN_SECONDARY}
            >
              {t(`कागज़ वाला सही है: ${conflict.ocr_value}`, `Use document: ${conflict.ocr_value}`)}
            </button>
            <button
              type="button"
              onClick={() => onResolveConflict(conflict.field, 'use_registration')}
              className={BTN_SECONDARY}
            >
              {t(
                `पंजीकरण वाला सही है: ${conflict.registration_value}`,
                `Use registration: ${conflict.registration_value}`,
              )}
            </button>
          </div>
        </div>
      ))}

      <div className="space-y-3">
        {rows.map((row) => {
          const originalVal = ocrRecord[row.key]
          const baseDisplayVal =
            fieldOverrides[row.key] ??
            provenanceMap.get(row.key) ??
            (typeof originalVal === 'string' ? originalVal : '') ??
            ''
          const effectiveVal =
            row.key === 'total_area' && baseDisplayVal && ocrRecord.area_unit
              ? baseDisplayVal.includes(ocrRecord.area_unit)
                ? baseDisplayVal
                : `${baseDisplayVal} ${ocrRecord.area_unit}`
              : baseDisplayVal
          const lowItem = lowConfMap.get(row.key)
          const fieldScore = ocrRecord.field_confidence?.[row.key]
          const effectiveScore =
            lowItem?.confidence ?? (typeof fieldScore === 'number' ? fieldScore : undefined)
          const isLowByScore =
            typeof effectiveScore === 'number' &&
            effectiveScore < 0.85 &&
            Boolean(baseDisplayVal)
          const isUncertain =
            (Boolean(lowItem) || isLowByScore) && !confirmedFields.includes(row.key)
          const isEditing = editingField === row.key

          return (
            <div
              key={row.key}
              className={`rounded-[12px] border-2 p-4 ${
                isUncertain
                  ? 'border-vn-amber-border bg-vn-amber'
                  : 'border-vn-border bg-white'
              }`}
            >
              {isUncertain && typeof effectiveScore === 'number' && (
                <div className="mb-2 flex items-center gap-2 text-[16px] font-bold text-vn-text">
                  <Icon name="warn" size={20} />
                  <span>
                    {t(
                      `कम विश्वास स्कोर (${Math.round(effectiveScore * 100)}%) — कृपया जाँचें`,
                      `Low OCR confidence (${Math.round(effectiveScore * 100)}%) — please verify`,
                    )}
                  </span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] text-vn-muted">
                    {t(row.labelHi, row.labelEn)}
                    {!isUncertain && typeof effectiveScore === 'number' && (
                      <span className="ml-2 text-[13px] font-semibold text-vn-green">
                        ({Math.round(effectiveScore * 100)}%)
                      </span>
                    )}
                  </p>
                  <p className="text-[20px] font-bold text-vn-text">
                    {effectiveVal || t('उपलब्ध नहीं', 'Not extracted')}
                  </p>
                  {row.key === 'landholder_name' && farmer.fullName && (
                    <p className="text-[14px] text-vn-muted">
                      {t('पंजीकरण नाम:', 'Registered:')} {farmer.fullName}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingField(isEditing ? null : row.key)
                      setDraftVal(effectiveVal)
                    }}
                    className="min-h-[48px] rounded-[12px] border-2 border-vn-green bg-white px-3 text-[16px] font-bold text-vn-green"
                  >
                    {t('बदलें', 'Change')}
                  </button>
                  {isUncertain && (
                    <button
                      type="button"
                      onClick={() => onConfirmField(row.key)}
                      className="min-h-[48px] rounded-[12px] bg-vn-green px-3 text-[16px] font-bold text-white"
                    >
                      {t('सही है', 'Confirm')}
                    </button>
                  )}
                </div>
              </div>

              {isEditing && (
                <div className="mt-3 space-y-3 border-t border-vn-border pt-3">
                  <div className="flex justify-end">
                    <VoiceFieldButton
                      listening={listening}
                      onToggle={() => startVoiceEdit(row.key)}
                      lang={lang}
                    />
                  </div>
                  <input
                    type="text"
                    value={draftVal}
                    onChange={(e) => setDraftVal(e.target.value)}
                    className={INPUT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (draftVal.trim()) {
                        onOverrideField(row.key, draftVal.trim())
                      }
                      setEditingField(null)
                    }}
                    className={BTN_PRIMARY}
                  >
                    {t('सहेजें', 'Save')}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <FixedBottomAction>
        <button
          type="button"
          disabled={!allResolved}
          onClick={onConfirmAll}
          className={BTN_PRIMARY}
        >
          {allResolved
            ? t('सब सही है — आगे बढ़ें', 'Everything confirmed — continue')
            : t('पहले सभी चेतावनी / अंतर की पुष्टि करें', 'Confirm flagged fields and conflicts first')}
        </button>
      </FixedBottomAction>
    </div>
  )
}

export function MissingInfoScreen({
  lang,
  speakingSpeed,
  consentGiven,
  questions,
  voiceAnswers,
  onSubmitAnswer,
  onFinish,
}: {
  lang: Lang
  speakingSpeed: SpeakingSpeed
  consentGiven: boolean
  questions: ApiFollowUpQuestion[]
  voiceAnswers: Record<string, string>
  onSubmitAnswer: (
    field: string,
    value: string,
    source: 'voice' | 'button' | 'text',
  ) => Promise<number | void> | void
  onFinish: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [qIdx, setQIdx] = useState(0)
  const [listening, setListening] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [voiceError, setVoiceError] = useState<ErrorCode | null>(null)
  const [numberInput, setNumberInput] = useState('')
  const recRef = useRef<SpeechRecognizer | null>(null)

  useEffect(() => {
    return () => {
      recRef.current?.abort()
      stopEngineSpeech()
    }
  }, [])

  const currentQuestion = questions[Math.min(qIdx, Math.max(questions.length - 1, 0))]

  useEffect(() => {
    if (consentGiven && currentQuestion) {
      speakEnginePrompt(
        currentQuestion.question_hi,
        currentQuestion.question_en,
        lang,
        speakingSpeed,
      )
    }
  }, [consentGiven, currentQuestion, lang, speakingSpeed])

  if (questions.length === 0) {
    return (
      <div className={`${CARD_CLASS} space-y-4`}>
        <h2 className="text-[24px] font-bold text-vn-text">
          {t('सभी ज़रूरी सवाल पूरे हैं।', 'All required questions are answered.')}
        </h2>
        <button type="button" onClick={onFinish} className={BTN_PRIMARY}>
          {t('पात्रता जाँचें', 'Check eligibility')}
        </button>
      </div>
    )
  }

  const safeIdx = Math.min(qIdx, questions.length - 1)
  const q = questions[safeIdx]
  const currentVal = voiceAnswers[q.field] ?? ''

  async function advanceWith(value: string, source: 'voice' | 'button' | 'text') {
    if (submitting) return
    setSubmitting(true)
    setNumberInput('')
    setVoiceError(null)
    try {
      const remainingCount = await onSubmitAnswer(q.field, value, source)
      if (typeof remainingCount === 'number') {
        if (remainingCount === 0) {
          onFinish()
        } else {
          setQIdx(0)
        }
      } else if (safeIdx < questions.length - 1) {
        setQIdx(safeIdx + 1)
      } else {
        onFinish()
      }
    } finally {
      setSubmitting(false)
    }
  }

  function startMic() {
    if (listening) {
      recRef.current?.abort()
      recRef.current = null
      setListening(false)
      return
    }
    setVoiceError(null)
    recRef.current?.abort()
    recRef.current = null
    const rec = listenForStructuredAnswer(
      lang,
      (choice, rawTranscript, recognized) => {
        if (q.field === 'monthly_pension') {
          const num = rawTranscript.replace(/[^\d.]/g, '')
          if (num) {
            advanceWith(num, 'voice')
            return
          }
        }
        if (q.field === 'farmer_category') {
          if (/tenant|किराये|ठेका/i.test(rawTranscript)) {
            advanceWith('tenant', 'voice')
            return
          }
          if (/share|बटाई/i.test(rawTranscript)) {
            advanceWith('sharecropper', 'voice')
            return
          }
          if (/owner|भूमिस्वामी|स्वयं/i.test(rawTranscript)) {
            advanceWith('owner', 'voice')
            return
          }
        }
        if (!recognized) {
          setVoiceError('speech_not_understood')
        } else {
          advanceWith(choice, 'voice')
        }
      },
      (err) => {
        setVoiceError(err)
        setListening(false)
      },
      () => setListening(false),
    )
    if (rec) {
      recRef.current = rec
      try {
        setListening(true)
        rec.start()
      } catch {
        setListening(false)
        setVoiceError('mic_denied')
      }
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border-2 border-vn-border bg-white px-4 py-3 text-[18px] font-bold text-vn-green">
        {t(
          `सवाल ${safeIdx + 1} / ${questions.length}`,
          `Question ${safeIdx + 1} / ${questions.length}`,
        )}
      </div>

      <div className={`${CARD_CLASS} space-y-5`}>
        <h2 className="text-[24px] font-bold text-vn-text">
          {t(q.question_hi, q.question_en)}
        </h2>

        <button
          type="button"
          onClick={() => speakEnginePrompt(q.question_hi, q.question_en, lang, speakingSpeed)}
          className={BTN_SECONDARY}
        >
          <Icon name="speaker" size={22} />
          <span>{t('सवाल सुनें', 'Hear question')}</span>
        </button>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={startMic}
            aria-label={t('बोलकर जवाब दें', 'Answer by speaking')}
            className="grid size-[96px] place-items-center rounded-full bg-vn-marigold text-vn-text border-4 border-vn-text"
          >
            <Icon name="mic" size={36} />
          </button>
        </div>
        <p className="text-center text-[16px] text-vn-muted">
          {listening
            ? t('सुन रहा हूँ… हाँ, नहीं या पता नहीं बोलें', 'Listening… say Yes, No, or Not sure')
            : t('माइक दबाकर बोलें या नीचे विकल्प चुनें', 'Tap mic to speak or tap options below')}
        </p>

        {voiceError && (
          <ErrorNotice code={voiceError} lang={lang} onRetry={startMic} />
        )}

        {q.field === 'farmer_category' ? (
          <div className="space-y-3">
            {(
              [
                ['owner', 'भूमिस्वामी', 'Landowner'],
                ['tenant', 'किरायेदार (ठेका)', 'Tenant farmer'],
                ['sharecropper', 'बटाईदार', 'Sharecropper'],
                ['not_sure', 'पता नहीं', 'Not sure'],
              ] as const
            ).map(([val, hi, en]) => (
              <button
                key={val}
                type="button"
                onClick={() => advanceWith(val, 'button')}
                className={currentVal === val ? BTN_PRIMARY : BTN_SECONDARY}
              >
                {t(hi, en)}
              </button>
            ))}
          </div>
        ) : q.field === 'monthly_pension' ? (
          <div className="space-y-3">
            <input
              type="number"
              min="0"
              value={numberInput}
              onChange={(e) => setNumberInput(e.target.value)}
              placeholder={t('मासिक पेंशन ₹ (नहीं तो 0)', 'Monthly pension ₹ (0 if none)')}
              className={INPUT_CLASS}
            />
            <button
              type="button"
              disabled={numberInput.trim() === ''}
              onClick={() => advanceWith(numberInput.trim(), 'text')}
              className={BTN_PRIMARY}
            >
              {t('जवाब दर्ज करें', 'Save answer')}
            </button>
            <button
              type="button"
              onClick={() => advanceWith('0', 'button')}
              className={BTN_SECONDARY}
            >
              {t('कोई पेंशन नहीं (0)', 'No pension (0)')}
            </button>
            <button
              type="button"
              onClick={() => advanceWith('not_sure', 'button')}
              className={BTN_SECONDARY}
            >
              {t('पता नहीं', 'Not sure')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {(
              [
                ['yes', 'हाँ', 'Yes'],
                ['no', 'नहीं', 'No'],
                ['not_sure', 'पता नहीं', 'Not sure'],
              ] as const
            ).map(([val, hi, en]) => (
              <button
                key={val}
                type="button"
                onClick={() => advanceWith(val, 'button')}
                className={currentVal === val ? BTN_PRIMARY : BTN_SECONDARY}
              >
                {t(hi, en)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
