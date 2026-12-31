import { useEffect, useRef, useState } from 'react'
import { SCHEMES } from '../data/mockData'
import { createSpeechRecognizer, processDocumentFile } from '../lib/speech'
import type { SpeechRecognizer } from '../lib/speech'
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
  DocKey,
  ErrorCode,
  ExtractedDocDetails,
  FarmerProfile,
  Lang,
  MissingAnswers,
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
  schemeId,
  uploadedDocs,
  onSelectDoc,
  onContinue,
}: {
  lang: Lang
  schemeId: string
  uploadedDocs: Record<DocKey, boolean>
  onSelectDoc: (doc: DocKey) => void
  onContinue: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const docs: Array<{ key: DocKey; titleHi: string; titleEn: string }> = [
    { key: 'khasra', titleHi: 'खसरा', titleEn: 'Khasra' },
    { key: 'b1', titleHi: 'B-1 (खतौनी)', titleEn: 'B-1 (Khatauni)' },
  ]
  const anyDone = scheme.requiredDocs.some((d) => uploadedDocs[d])

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('कागज़ चुनें', 'Choose document')}
      </h2>

      {docs.map((d) => {
        const needed = scheme.requiredDocs.includes(d.key)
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
                    : needed
                      ? 'bg-vn-amber text-vn-text border border-vn-amber-border'
                      : 'bg-vn-bg text-vn-muted border border-vn-border'
                }`}
              >
                {done
                  ? t('हो गया ✓', 'Done ✓')
                  : needed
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
              'MP Bhulekh (mpbhulekh.gov.in), लोक सेवा केंद्र, MP ऑनलाइन कियोस्क या CSC से। पक्की कॉपी का थोड़ा शुल्क लग सकता है।',
              'MP Bhulekh (mpbhulekh.gov.in), Lok Seva Kendra, MP Online kiosk, or CSC. A certified copy may have a fee.',
            )}
          </p>
          <p className="text-vn-muted">
            {t(
              'दूसरे राज्यों के लिए अपने राज्य के भूलेख पोर्टल या नज़दीकी CSC से जाँच करें।',
              'For other states, check your state land-record portal or nearby CSC.',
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
  onUseSample,
}: {
  lang: Lang
  docKey: DocKey
  onFileReady: (meta: UploadedDocMeta, previewUrl: string, issueHint?: 'blurry' | 'glare' | null) => void
  onUseSample: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null)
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
    )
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
        <ErrorNotice
          code={errorCode}
          lang={lang}
          onRetry={() => setErrorCode(null)}
        />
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
          onClick={onUseSample}
          className={BTN_SECONDARY}
        >
          {t('नमूना कागज़ से आज़माएँ', 'Try with sample document')}
        </button>
      </div>
    </div>
  )
}

export function PreviewScreen({
  lang,
  meta,
  previewUrl,
  issueHint,
  failures,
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
              {t(`PDF · सभी ${meta.pageCount} पेज तैयार`, `PDF · All ${meta.pageCount} pages ready`)}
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

      <FixedBottomAction>
        <div className="space-y-3">
          <button type="button" onClick={onSend} className={BTN_PRIMARY}>
            {t('यही भेजें', 'Send this')}
          </button>
          <button type="button" onClick={onRetake} className={BTN_SECONDARY}>
            {t('फिर लें', 'Retake')}
          </button>
          <button type="button" onClick={onChangeFile} className={BTN_SECONDARY}>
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
  const [percent, setPercent] = useState(15)
  const [offlineErr, setOfflineErr] = useState(isOffline)

  useEffect(() => {
    if (isOffline) {
      setOfflineErr(true)
      return
    }
    setOfflineErr(false)
    const id = window.setInterval(() => {
      setPercent((p) => {
        if (p >= 100) {
          window.clearInterval(id)
          return 100
        }
        return p + 25
      })
    }, 350)
    return () => window.clearInterval(id)
  }, [isOffline])

  useEffect(() => {
    if (percent >= 100 && !offlineErr) {
      const doneTimer = window.setTimeout(onDone, 500)
      return () => window.clearTimeout(doneTimer)
    }
  }, [percent, offlineErr, onDone])

  if (offlineErr) {
    return (
      <div className="space-y-4">
        <ErrorNotice
          code="offline_upload"
          lang={lang}
          onRetry={() => {
            if (!isOffline) setOfflineErr(false)
          }}
          secondaryLabel={t('रद्द करें', 'Cancel')}
          onSecondary={onCancel}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between text-[18px] font-bold">
          <span>{t('भेज रहे हैं…', 'Sending…')}</span>
          <span>{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2 h-4 w-full overflow-hidden rounded-full bg-vn-bg border border-vn-border"
        >
          <div
            className="h-full bg-vn-green"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <LoadingCard
        icon="doc"
        message={t('आपका कागज़ पढ़ रहे हैं…', 'Reading your document…')}
        actionLabel={t('रद्द करें', 'Cancel')}
        onAction={onCancel}
      />
    </div>
  )
}

export function ConfirmDetailsScreen({
  lang,
  extracted,
  farmer,
  onChangeExtracted,
  onConfirmAll,
}: {
  lang: Lang
  extracted: ExtractedDocDetails
  farmer: FarmerProfile
  onChangeExtracted: (next: ExtractedDocDetails) => void
  onConfirmAll: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [editingKey, setEditingKey] = useState<'name' | 'village' | 'khasraNumber' | 'landArea' | null>(null)
  const [listening, setListening] = useState(false)
  const recRef = useRef<SpeechRecognizer | null>(null)

  const nameDiffers =
    Boolean(farmer.fullName.trim()) &&
    farmer.fullName.trim().toLowerCase() !== extracted.name.trim().toLowerCase()

  const allUncertainConfirmed = extracted.uncertainFields.every((f) =>
    extracted.confirmedFields.includes(f),
  )

  function confirmField(key: 'name' | 'village' | 'khasraNumber' | 'landArea') {
    if (!extracted.confirmedFields.includes(key)) {
      onChangeExtracted({
        ...extracted,
        confirmedFields: [...extracted.confirmedFields, key],
      })
    }
  }

  function startVoiceEdit(key: 'name' | 'village' | 'khasraNumber' | 'landArea') {
    recRef.current?.abort()
    const rec = createSpeechRecognizer(
      lang,
      (val) => {
        onChangeExtracted({
          ...extracted,
          [key]: val,
          confirmedFields: extracted.confirmedFields.includes(key)
            ? extracted.confirmedFields
            : [...extracted.confirmedFields, key],
        })
      },
      () => setListening(false),
      () => setListening(false),
    )
    if (rec) {
      recRef.current = rec
      setListening(true)
      rec.start()
    }
  }

  const rows: Array<{
    key: 'name' | 'village' | 'khasraNumber' | 'landArea'
    label: string
    value: string
  }> = [
    { key: 'name', label: t('नाम', 'Name'), value: extracted.name },
    { key: 'village', label: t('गाँव', 'Village'), value: extracted.village },
    { key: 'khasraNumber', label: t('खसरा नंबर', 'Khasra number'), value: extracted.khasraNumber },
    {
      key: 'landArea',
      label: t('ज़मीन का रकबा', 'Land area'),
      value: `${extracted.landArea} ${extracted.landUnit}`,
    },
  ]

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('क्या यह सही है?', 'Is this correct?')}
      </h2>

      {nameDiffers && (
        <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4 space-y-2">
          <p className="text-[18px] font-bold text-vn-text">
            {t(
              'पंजीकरण और कागज़ में नाम अलग है। कौन सा सही है?',
              'Name differs from registration. Which one is right?',
            )}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeExtracted({
                  ...extracted,
                  name: farmer.fullName,
                  confirmedFields: Array.from(
                    new Set([...extracted.confirmedFields, 'name' as const]),
                  ),
                })
              }
              className={BTN_SECONDARY}
            >
              {farmer.fullName}
            </button>
            <button
              type="button"
              onClick={() => confirmField('name')}
              className={BTN_SECONDARY}
            >
              {extracted.name}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {rows.map((row) => {
          const isUncertain =
            extracted.uncertainFields.includes(row.key) &&
            !extracted.confirmedFields.includes(row.key)
          const isEditing = editingKey === row.key

          return (
            <div
              key={row.key}
              className={`rounded-[12px] border-2 p-4 ${
                isUncertain
                  ? 'border-vn-amber-border bg-vn-amber'
                  : 'border-vn-border bg-white'
              }`}
            >
              {isUncertain && (
                <div className="mb-2 flex items-center gap-2 text-[16px] font-bold text-vn-text">
                  <Icon name="warn" size={20} />
                  <span>{t('कृपया जाँचें', 'Please check')}</span>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] text-vn-muted">{row.label}</p>
                  <p className="text-[20px] font-bold text-vn-text">{row.value}</p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingKey(isEditing ? null : row.key)
                    }
                    className="min-h-[48px] rounded-[12px] border-2 border-vn-green bg-white px-3 text-[16px] font-bold text-vn-green"
                  >
                    {t('बदलें', 'Change')}
                  </button>
                  {isUncertain && (
                    <button
                      type="button"
                      onClick={() => confirmField(row.key)}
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
                    value={extracted[row.key]}
                    onChange={(e) =>
                      onChangeExtracted({
                        ...extracted,
                        [row.key]: e.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                  {row.key === 'landArea' && (
                    <select
                      value={extracted.landUnit}
                      onChange={(e) =>
                        onChangeExtracted({
                          ...extracted,
                          landUnit: e.target.value as 'hectare' | 'acre' | 'bigha',
                        })
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="hectare">{t('हेक्टेयर', 'Hectare')}</option>
                      <option value="acre">{t('एकड़', 'Acre')}</option>
                      <option value="bigha">{t('बीघा', 'Bigha')}</option>
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      confirmField(row.key)
                      setEditingKey(null)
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
          disabled={!allUncertainConfirmed}
          onClick={onConfirmAll}
          className={BTN_PRIMARY}
        >
          {t('सब सही है', 'Everything is right')}
        </button>
      </FixedBottomAction>
    </div>
  )
}

export function MissingInfoScreen({
  lang,
  schemeId,
  answers,
  onAnswer,
  onFinish,
}: {
  lang: Lang
  schemeId: string
  answers: MissingAnswers
  onAnswer: (next: MissingAnswers) => void
  onFinish: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const [qIdx, setQIdx] = useState(0)
  const [listening, setListening] = useState(false)
  const recRef = useRef<SpeechRecognizer | null>(null)

  const q = scheme.questions[qIdx]
  const currentVal = answers[q.key]

  function choose(val: 'yes' | 'no' | 'unknown') {
    const next = { ...answers, [q.key]: val }
    onAnswer(next)
    if (qIdx < scheme.questions.length - 1) {
      setQIdx(qIdx + 1)
    } else {
      onFinish()
    }
  }

  function speakAnswer() {
    recRef.current?.abort()
    const rec = createSpeechRecognizer(
      lang,
      (val) => {
        if (/^(हाँ|हां|yes)/i.test(val)) choose('yes')
        else if (/^(नहीं|no)/i.test(val)) choose('no')
        else choose('unknown')
      },
      () => setListening(false),
      () => setListening(false),
    )
    if (rec) {
      recRef.current = rec
      setListening(true)
      rec.start()
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border-2 border-vn-border bg-white px-4 py-3 text-[18px] font-bold text-vn-green">
        {t(`सवाल ${qIdx + 1} / ${scheme.questions.length}`, `Question ${qIdx + 1} / ${scheme.questions.length}`)}
      </div>

      <div className={`${CARD_CLASS} space-y-5`}>
        <h2 className="text-[24px] font-bold text-vn-text">
          {t(q.textHi, q.textEn)}
        </h2>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={speakAnswer}
            aria-label={t('बोलकर जवाब दें', 'Answer by speaking')}
            className="grid size-[96px] place-items-center rounded-full bg-vn-marigold text-vn-text border-4 border-vn-text"
          >
            <Icon name="mic" size={36} />
          </button>
        </div>
        <p className="text-center text-[16px] text-vn-muted">
          {listening
            ? t('सुन रहा हूँ… हाँ, नहीं या पता नहीं बोलें', 'Listening… say Yes, No, or Not sure')
            : t('माइक दबाकर बोलें या नीचे दबाएँ', 'Tap mic to speak or tap below')}
        </p>

        <div className="space-y-3">
          {(
            [
              ['yes', 'हाँ', 'Yes'],
              ['no', 'नहीं', 'No'],
              ['unknown', 'पता नहीं', 'Not sure'],
            ] as const
          ).map(([val, hi, en]) => (
            <button
              key={val}
              type="button"
              onClick={() => choose(val)}
              className={
                currentVal === val ? BTN_PRIMARY : BTN_SECONDARY
              }
            >
              {t(hi, en)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
