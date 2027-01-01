import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { SCHEMES } from '../data/mockData'
import { createSpeechRecognizer } from '../lib/speech'
import type { SpeechRecognizer } from '../lib/speech'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ErrorNotice,
  FixedBottomAction,
  Icon,
  INPUT_CLASS,
} from '../components/Layout'
import type {
  ApiEligibilityBatchResponse,
  ApiSchemeCatalogItem,
  ApplicationRecord,
  ErrorCode,
  Lang,
  ScreenId,
} from '../types'

export function HomeScreen({
  lang,
  userName,
  unfinishedApp,
  hasActiveSession = false,
  onSaveName,
  onEndSession,
  onToggleLang,
  onStartVoice,
  onOpenCategory,
  onBrowseSchemes,
  onCheckDocuments,
  onResumeApp,
}: {
  lang: Lang
  userName: string
  unfinishedApp: ApplicationRecord | undefined
  hasActiveSession?: boolean
  onSaveName?: (name: string) => void
  onEndSession?: () => void
  onToggleLang: () => void
  onStartVoice: () => void
  onOpenCategory: (cat: 'farming' | 'business' | 'help') => void
  onBrowseSchemes?: () => void
  onCheckDocuments?: () => void
  onResumeApp: (app: ApplicationRecord) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const cleanName = userName.trim()
  const [nameInput, setNameInput] = useState(cleanName)
  const [editingName, setEditingName] = useState(false)

  useEffect(() => {
    setNameInput(userName.trim())
    if (!userName.trim()) setEditingName(false)
  }, [userName])

  const needsNamePrompt = !cleanName || editingName

  function submitName(e: FormEvent) {
    e.preventDefault()
    const trimmed = nameInput.trim()
    if (!trimmed) return
    onSaveName?.(trimmed)
    setEditingName(false)
  }

  return (
    <div className="space-y-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          {cleanName ? (
            <>
              <p className="text-[16px] text-vn-muted">{t('नमस्ते,', 'Hi,')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[28px] font-bold leading-tight text-vn-text">
                  {cleanName}
                </h2>
                {onSaveName && !editingName && (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="rounded-[8px] border border-vn-border bg-white px-2.5 py-1 text-[13px] font-bold text-vn-muted"
                  >
                    {t('नाम बदलें', 'Edit')}
                  </button>
                )}
              </div>
            </>
          ) : (
            <h2 className="text-[26px] font-bold leading-tight text-vn-text">
              {t('वाणी-न्याय में आपका स्वागत है', 'Welcome to VaniNyaya')}
            </h2>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleLang}
          className="min-h-[48px] shrink-0 rounded-[12px] border-2 border-vn-green bg-white px-4 py-2 text-[16px] font-bold text-vn-green"
        >
          {lang === 'hi' ? 'English' : 'हिंदी'}
        </button>
      </div>

      {needsNamePrompt && onSaveName && (
        <form
          onSubmit={submitName}
          className={`${CARD_CLASS} space-y-3 border-vn-green bg-vn-green-soft`}
        >
          <label
            htmlFor="farmer-welcome-name"
            className="block text-[20px] font-bold text-vn-text"
          >
            {t('आपका शुभ नाम क्या है?', 'What is your name?')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="farmer-welcome-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={t(
                'अपना नाम लिखें (जैसे: आशा पटेल)',
                'Enter your name (e.g. Asha Patel)',
              )}
              className={`${INPUT_CLASS} flex-1`}
            />
            <button
              type="submit"
              disabled={!nameInput.trim()}
              className="min-h-[56px] shrink-0 rounded-[12px] bg-vn-green px-6 py-3 text-[18px] font-bold text-white disabled:opacity-45"
            >
              {t('आगे बढ़ें', 'Continue')}
            </button>
          </div>
        </form>
      )}

      {hasActiveSession && onEndSession && (
        <div className="rounded-[12px] border-2 border-vn-border bg-white p-4 space-y-2">
          <p className="text-[15px] text-vn-muted">
            {t(
              'दूसरा किसान शुरू करने से पहले मौजूदा सत्र की जानकारी लॉग-आउट करके साफ़ करें।',
              'Finished checking schemes? Log out to clear this farmer’s session before the next farmer begins.',
            )}
          </p>
          <button type="button" onClick={onEndSession} className={BTN_SECONDARY}>
            {t('लॉग आउट · नया किसान शुरू करें', 'Log out · Start new farmer session')}
          </button>
        </div>
      )}

      {unfinishedApp && (
        <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4">
          <p className="text-[16px] font-bold text-vn-text">
            {t('आपका अधूरा काम यहाँ है।', 'Your unfinished work is here.')}
          </p>
          <p className="mt-1 text-[20px] font-bold text-vn-text">
            {t(
              SCHEMES.find((s) => s.id === unfinishedApp.schemeId)?.nameHi ?? unfinishedApp.schemeId,
              SCHEMES.find((s) => s.id === unfinishedApp.schemeId)?.nameEn ?? unfinishedApp.schemeId,
            )}
          </p>
          <p className="mt-1 text-[16px] text-vn-muted">
            {t(unfinishedApp.stepLabelHi, unfinishedApp.stepLabelEn)}
          </p>
          <button
            type="button"
            onClick={() => onResumeApp(unfinishedApp)}
            className={`${BTN_PRIMARY} mt-3`}
          >
            {t('आगे बढ़ें', 'Continue')}
          </button>
        </div>
      )}

      <div className={`${CARD_CLASS} flex flex-col items-center py-6 text-center`}>
        <button
          type="button"
          onClick={onStartVoice}
          aria-label={t('बोलकर पूछें', 'Ask by speaking')}
          className="grid size-[112px] place-items-center rounded-full bg-vn-marigold text-vn-text border-4 border-vn-text"
        >
          <Icon name="mic" size={44} />
        </button>
        <p className="mt-4 text-[24px] font-bold text-vn-text">
          {t('बोलकर पूछें', 'Ask by speaking')}
        </p>
        <p className="mt-1 text-[16px] text-vn-muted">
          {t(
            'जैसे: "मुझे खेती के लिए मदद चाहिए"',
            'Example: "I need help for farming"',
          )}
        </p>
        {(onBrowseSchemes || onCheckDocuments) && (
          <div className="mt-4 grid w-full gap-2 sm:grid-cols-2">
            {onBrowseSchemes && (
              <button type="button" onClick={onBrowseSchemes} className={BTN_SECONDARY}>
                <Icon name="search" size={20} />
                <span>{t('योजनाएँ देखें', 'Browse schemes')}</span>
              </button>
            )}
            {onCheckDocuments && (
              <button type="button" onClick={onCheckDocuments} className={BTN_SECONDARY}>
                <Icon name="doc" size={20} />
                <span>{t('कागज़ जाँचें', 'Check documents')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {[
          {
            key: 'farming' as const,
            icon: 'leaf',
            hi: 'खेती',
            en: 'Farming',
            descHi: 'किसान सम्मान, फसल बीमा, ई-उपार्जन योजनाएँ',
            descEn: 'Farmer income, crop insurance, and MSP schemes',
          },
          {
            key: 'business' as const,
            icon: 'brief',
            hi: 'छोटा कारोबार',
            en: 'Small business',
            descHi: 'दुकान, कारीगरी, काम-धंधे के लिए ऋण',
            descEn: 'Loans for shop, craft, or micro-business',
          },
          {
            key: 'help' as const,
            icon: 'help',
            hi: 'मदद',
            en: 'Help',
            descHi: 'नज़दीकी CSC केंद्र और सहायता',
            descEn: 'Nearby CSC centre and support',
          },
        ].map((tile) => (
          <button
            key={tile.key}
            type="button"
            onClick={() => onOpenCategory(tile.key)}
            className="flex min-h-[72px] w-full items-center gap-4 rounded-[12px] border-2 border-vn-border bg-white p-4 text-left"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-vn-green-soft text-vn-green">
              <Icon name={tile.icon} size={28} />
            </span>
            <div>
              <p className="text-[22px] font-bold text-vn-text">{t(tile.hi, tile.en)}</p>
              <p className="text-[16px] text-vn-muted">{t(tile.descHi, tile.descEn)}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

export function ListeningScreen({
  lang,
  initialQuery,
  onConfirmQuery,
  onChooseTile,
}: {
  lang: Lang
  initialQuery: string
  onConfirmQuery: (text: string) => void
  onChooseTile: (cat: 'farming' | 'business' | 'help') => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState(initialQuery)
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null)
  const [phase, setPhase] = useState<'listening' | 'review'>(
    initialQuery ? 'review' : 'listening',
  )
  const recRef = useRef<SpeechRecognizer | null>(null)
  const transcriptRef = useRef(initialQuery)

  useEffect(() => {
    transcriptRef.current = transcript
  }, [transcript])

  function beginListening() {
    recRef.current?.abort()
    recRef.current = null
    setErrorCode(null)
    setTranscript('')
    transcriptRef.current = ''
    setPhase('listening')
    const rec = createSpeechRecognizer(
      lang,
      (text) => {
        transcriptRef.current = text
        setTranscript(text)
      },
      (err) => {
        setErrorCode(err)
        setListening(false)
        setPhase('review')
      },
      () => {
        setListening(false)
        setPhase('review')
      },
    )
    if (rec) {
      recRef.current = rec
      try {
        setListening(true)
        rec.start()
      } catch {
        setListening(false)
        setErrorCode('mic_denied')
        setPhase('review')
      }
    }
  }

  useEffect(() => {
    if (initialQuery) return
    const timer = window.setTimeout(() => {
      beginListening()
    }, 60)
    return () => {
      window.clearTimeout(timer)
      recRef.current?.abort()
      recRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function stopListening() {
    recRef.current?.abort()
    recRef.current = null
    setListening(false)
    setPhase('review')
    if (!transcriptRef.current.trim() && !errorCode) {
      setErrorCode('speech_not_understood')
    }
  }

  return (
    <div className="space-y-5">
      {phase === 'listening' ? (
        <div className={`${CARD_CLASS} flex flex-col items-center py-6 text-center`}>
          <div
            className={`grid size-[112px] place-items-center rounded-full bg-vn-marigold text-vn-text border-4 border-vn-text ${
              listening ? 'motion-safe:animate-pulse' : ''
            }`}
          >
            <Icon name="mic" size={44} />
          </div>
          <p className="mt-4 text-[24px] font-bold text-vn-text">
            {t('सुन रहा हूँ…', 'Listening…')}
          </p>
          <p className="mt-3 min-h-[56px] w-full rounded-[12px] bg-vn-bg p-3 text-[20px] text-vn-text border border-vn-border">
            {transcript || t('अपनी बात बोलें…', 'Speak your need…')}
          </p>
          {transcript.trim() ? (
            <button
              type="button"
              onClick={() => {
                recRef.current?.abort()
                onConfirmQuery(transcript.trim())
              }}
              className={`${BTN_PRIMARY} mt-4`}
            >
              {t('सही है — आगे बढ़ें', 'Done — continue')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={stopListening}
            className={`${BTN_SECONDARY} mt-3`}
          >
            {transcript.trim() ? t('रोकें और बदलें', 'Stop & edit') : t('रोकें / टाइप करें', 'Stop / type instead')}
          </button>
        </div>
      ) : (
        <div className={`${CARD_CLASS} space-y-4`}>
          <h2 className="text-[24px] font-bold text-vn-text">
            {t('आपने कहा:', 'You said:')}
          </h2>
          <input
            type="text"
            aria-label={t('अपना सवाल लिखें या सुधारें', 'Type or edit your request')}
            value={transcript}
            onChange={(e) => {
              transcriptRef.current = e.target.value
              setTranscript(e.target.value)
              setErrorCode(null)
            }}
            placeholder={t(
              'यहाँ लिखें, जैसे: मुझे खेती के लिए मदद चाहिए',
              'Type here, e.g. I need help for farming',
            )}
            className={INPUT_CLASS}
          />
          <div className="space-y-3">
            <button
              type="button"
              disabled={!transcript.trim()}
              onClick={() => onConfirmQuery(transcript.trim())}
              className={BTN_PRIMARY}
            >
              {t('सही है', 'This is right')}
            </button>
            <button
              type="button"
              onClick={beginListening}
              className={BTN_SECONDARY}
            >
              {t('फिर बोलें', 'Speak again')}
            </button>
          </div>
        </div>
      )}

      {errorCode && (
        <ErrorNotice
          code={errorCode}
          lang={lang}
          onRetry={beginListening}
        />
      )}

      <div className="space-y-3">
        <p className="text-[18px] font-bold text-vn-muted">
          {t('या नीचे से चुनें:', 'Or choose below:')}
        </p>
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => onChooseTile('farming')}
            className={BTN_SECONDARY}
          >
            <Icon name="leaf" size={22} />
            <span>{t('खेती', 'Farming')}</span>
          </button>
          <button
            type="button"
            onClick={() => onChooseTile('business')}
            className={BTN_SECONDARY}
          >
            <Icon name="brief" size={22} />
            <span>{t('छोटा कारोबार', 'Small business')}</span>
          </button>
          <button
            type="button"
            onClick={() => onChooseTile('help')}
            className={BTN_SECONDARY}
          >
            <Icon name="help" size={22} />
            <span>{t('मदद', 'Help')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export function SchemesScreen({
  lang,
  catalog,
  catalogError,
  schemeIds,
  batchEligibility,
  checkingSchemeId,
  onCheckEligibility,
  onProceedToApplication,
  onRetryCatalog,
  onClearFilter,
  onCheckDetailsOrCsc,
}: {
  lang: Lang
  catalog: ApiSchemeCatalogItem[]
  catalogError: string | null
  schemeIds: string[]
  batchEligibility: ApiEligibilityBatchResponse | null
  checkingSchemeId: string | null
  onCheckEligibility: (schemeId: string) => void
  onProceedToApplication: (schemeId: string) => void
  onRetryCatalog: () => void
  onClearFilter?: () => void
  onCheckDetailsOrCsc: (target: ScreenId) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedSchemeId, setExpandedSchemeId] = useState<string | null>(null)

  const suggestedChips = [
    { key: 'PM-KISAN', hi: 'पीएम-किसान', en: 'PM-KISAN', query: 'PM-KISAN' },
    { key: 'insurance', hi: 'फसल बीमा', en: 'Crop insurance', query: 'insurance' },
    { key: 'loan', hi: 'कर्ज़ / मुद्रा', en: 'Loan / MUDRA', query: 'loan' },
    { key: 'solar', hi: 'सोलर पंप', en: 'Solar pump', query: 'solar' },
  ]

  const categoryFiltered = catalog.length
    ? catalog.filter(
        (s) =>
          schemeIds.length === 0 ||
          schemeIds.includes(s.scheme_id) ||
          schemeIds.includes(s.ui_id),
      )
    : []

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const items = normalizedQuery
    ? categoryFiltered.filter((s) => {
        const haystack = [
          s.scheme_name,
          s.scheme_name_hi,
          s.benefit,
          s.benefit_hi,
          s.description_en,
          s.description_hi,
          s.applicant_criteria_en,
          s.applicant_criteria_hi,
          s.category,
          s.jurisdiction,
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(normalizedQuery)
      })
    : categoryFiltered

  if (catalogError) {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 space-y-3">
          <p className="text-[18px] font-bold text-vn-red">
            {t(
              'पात्रता नियम सेवा उपलब्ध नहीं है। कृपया बैकएंड सर्वर चलाकर फिर कोशिश करें।',
              'Eligibility service is unavailable. Please ensure the backend server is running and retry.',
            )}
          </p>
          <p className="text-[16px] text-vn-text">{catalogError}</p>
          <button type="button" onClick={onRetryCatalog} className={BTN_PRIMARY}>
            {t('फिर कोशिश करें', 'Retry')}
          </button>
        </div>
      </div>
    )
  }

  if (categoryFiltered.length === 0) {
    return (
      <div className="space-y-4">
        <ErrorNotice
          code="no_eligible_scheme"
          lang={lang}
          onRetry={() => onCheckDetailsOrCsc('registration')}
          secondaryLabel={t('मदद केंद्र देखें', 'See Help & CSC')}
          onSecondary={() => onCheckDetailsOrCsc('help')}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[28px] font-bold text-vn-text">
          {t('आपके लिए योजनाएँ', 'Find schemes')}
        </h2>
        <span className="rounded-[8px] border border-vn-border bg-white px-3 py-1 text-[15px] font-bold text-vn-muted">
          {t(
            `${items.length} / ${catalog.length} योजनाएँ`,
            `Showing ${items.length} of ${catalog.length}`,
          )}
        </span>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <label htmlFor="scheme-search" className="block text-[18px] font-bold text-vn-text">
          {t('योजना खोजें', 'Search schemes')}
        </label>
        <div className="relative flex items-center gap-2">
          <input
            id="scheme-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              'नाम या लाभ लिखें (जैसे: किसान, बीमा, ऋण)',
              'Search by name or benefit (e.g. KISAN, insurance, loan)',
            )}
            className={INPUT_CLASS}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[48px] shrink-0 rounded-[12px] border-2 border-vn-border bg-vn-bg px-3 text-[15px] font-bold text-vn-text"
            >
              {t('साफ़ करें', 'Clear')}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {suggestedChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setSearchQuery(chip.query)}
              className={`min-h-[40px] rounded-full border px-3 py-1 text-[14px] font-bold ${
                normalizedQuery === chip.query.toLowerCase()
                  ? 'border-vn-green bg-vn-green text-white'
                  : 'border-vn-border bg-vn-bg text-vn-text'
              }`}
            >
              {t(chip.hi, chip.en)}
            </button>
          ))}
          {schemeIds.length > 0 && onClearFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                onClearFilter()
              }}
              className="min-h-[40px] rounded-full border border-vn-green bg-vn-green-soft px-3 py-1 text-[14px] font-bold text-vn-green"
            >
              {t('सभी योजनाएँ दिखाएँ', 'Show all schemes')}
            </button>
          )}
        </div>
      </div>

      {items.length === 0 && (
        <div className={`${CARD_CLASS} space-y-3 text-center`}>
          <p className="text-[18px] font-bold text-vn-text">
            {t(
              'इस खोज से कोई योजना नहीं मिली।',
              'No schemes match your search.',
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('')
              onClearFilter?.()
            }}
            className={BTN_SECONDARY}
          >
            {t('सभी योजनाएँ दिखाएँ', 'Show all schemes')}
          </button>
        </div>
      )}

      {items.map((s) => {
        const evalRes = batchEligibility?.results.find(
          (r) => r.scheme_id === s.scheme_id || r.ui_id === s.ui_id,
        )
        const isChecking = checkingSchemeId === s.scheme_id
        const staticMeta = SCHEMES.find((m) => m.id === s.ui_id)
        const isExpanded = expandedSchemeId === s.scheme_id

        let badgeClass = 'bg-vn-bg text-vn-muted border border-vn-border'
        let badgeIcon = 'help'
        let statusText = t('जाँच बाकी (PENDING)', 'Check pending')
        if (evalRes) {
          if (evalRes.status === 'ELIGIBLE') {
            badgeClass = 'bg-vn-green-soft text-vn-green border border-vn-green'
            badgeIcon = 'check'
            statusText = t('पात्र (ELIGIBLE)', 'ELIGIBLE')
          } else if (evalRes.status === 'INELIGIBLE') {
            badgeClass = 'bg-vn-red-soft text-vn-red border border-vn-red'
            badgeIcon = 'cross'
            statusText = t('अपात्र (INELIGIBLE)', 'INELIGIBLE')
          } else if (evalRes.status === 'NEEDS_INFORMATION') {
            badgeClass = 'bg-vn-amber text-vn-text border border-vn-amber-border'
            badgeIcon = 'help'
            statusText = t('जानकारी चाहिए (NEEDS_INFORMATION)', 'NEEDS_INFORMATION')
          } else if (evalRes.status === 'NEEDS_VERIFICATION') {
            badgeClass = 'bg-vn-amber text-vn-text border border-vn-amber-border'
            badgeIcon = 'warn'
            statusText = t('सत्यापन ज़रूरी (NEEDS_VERIFICATION)', 'NEEDS_VERIFICATION')
          } else {
            statusText = t('लंबित (PENDING)', 'PENDING')
          }
        }

        const missingSummary = evalRes?.missing_information.length
          ? evalRes.missing_information.join(', ')
          : evalRes?.low_confidence_fields.length
            ? evalRes.low_confidence_fields.map((f) => f.field).join(', ')
            : t('कोई नहीं / दस्तावेज़ जाँचें', 'None / verify required records')

        const nextStepLabel = evalRes
          ? evalRes.next_recommended_action.replace(/_/g, ' ')
          : s.requires_land_record
            ? t('खसरा/B-1 जाँचें और पात्रता जांच दबाएँ', 'Check Khasra/B-1 & run eligibility check')
            : t('सवालों के जवाब देकर पात्रता जाँचें', 'Answer questions to check eligibility')

        return (
          <article key={s.scheme_id} className={`${CARD_CLASS} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1 text-[16px] font-bold ${badgeClass}`}
              >
                <Icon name={badgeIcon} size={18} />
                <span>{statusText}</span>
              </span>
              <span className="text-[16px] text-vn-muted">{s.jurisdiction}</span>
            </div>

            <h3 className="text-[24px] font-bold text-vn-text">
              {t(s.scheme_name_hi, s.scheme_name)}
            </h3>

            <p className="text-[18px] font-bold text-vn-green">
              {t(s.benefit_hi, s.benefit)}
            </p>

            <div className="space-y-1.5 text-[16px] text-vn-text">
              <p>
                <strong>{t('कौन आवेदन कर सकता है:', 'Who can apply:')}</strong>{' '}
                {t(s.applicant_criteria_hi, s.applicant_criteria_en)}
              </p>
              <p>
                <strong>{t('ज़रूरी कागज़:', 'Required documents:')}</strong>{' '}
                {t(s.required_documents_hi.join(', '), s.required_documents.join(', '))}
              </p>
              <p>
                <strong>{t('क्या जानकारी चाहिए:', 'Missing information:')}</strong>{' '}
                {missingSummary}
              </p>
              <p>
                <strong>{t('अगला कदम:', 'Next step:')}</strong> {nextStepLabel}
              </p>
            </div>

            {evalRes && (
              <p className="rounded-[8px] bg-vn-bg px-3 py-2 text-[16px] text-vn-text">
                {t(evalRes.explanation_hi, evalRes.explanation_en)}
              </p>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setExpandedSchemeId(isExpanded ? null : s.scheme_id)
                }
                className={BTN_SECONDARY}
              >
                <span>
                  {isExpanded
                    ? t('योजना विवरण छिपाएँ', 'Hide scheme details')
                    : t('योजना विवरण देखें', 'View scheme details')}
                </span>
              </button>

              {isExpanded && (
                <div className="rounded-[12px] border border-vn-border bg-vn-bg p-4 space-y-2.5 text-[16px] text-vn-text">
                  <p>{t(s.description_hi, s.description_en)}</p>
                  {staticMeta && (
                    <div className="space-y-1">
                      <p className="font-bold text-vn-green">
                        {staticMeta.ruleClause}
                      </p>
                      <p>{t(staticMeta.ruleTextHi, staticMeta.ruleTextEn)}</p>
                      <p className="text-[14px] text-vn-muted">
                        {t('आधिकारिक स्रोत:', 'Official source:')}{' '}
                        {staticMeta.ruleSource}
                      </p>
                    </div>
                  )}
                  {s.verification_requirements.length > 0 && (
                    <p>
                      <strong>
                        {t('सत्यापन आवश्यकता:', 'Verification required:')}
                      </strong>{' '}
                      {s.verification_requirements.join(', ')}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {s.requires_land_record && (
                      <button
                        type="button"
                        onClick={() => onCheckDetailsOrCsc('choose-doc')}
                        className="min-h-[44px] rounded-[10px] border border-vn-green bg-white px-3 py-1.5 text-[15px] font-bold text-vn-green"
                      >
                        {t('भूमि रिकॉर्ड जाँचें', 'Review land record')}
                      </button>
                    )}
                    {(s.application_portal?.portal_url || staticMeta?.portalUrl) && (
                      <a
                        href={
                          s.application_portal?.portal_url || staticMeta?.portalUrl
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-vn-border bg-white px-3 py-1.5 text-[15px] font-bold text-vn-text"
                      >
                        <Icon name="external" size={16} />
                        <span>
                          {t('आधिकारिक वेबसाइट', 'Official scheme website')}
                        </span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isChecking}
                onClick={() => onCheckEligibility(s.scheme_id)}
                className={BTN_PRIMARY}
              >
                {isChecking
                  ? t('पात्रता जाँच रहे हैं…', 'Checking eligibility…')
                  : t('पात्रता जाँचें', 'Check eligibility')}
              </button>

              {evalRes?.status === 'ELIGIBLE' && (
                <button
                  type="button"
                  onClick={() => onProceedToApplication(s.scheme_id)}
                  className={BTN_SECONDARY}
                >
                  {t('आवेदन के लिए आगे बढ़ें', 'Proceed to application')}
                </button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}

export function NotSupportedScreen({
  lang,
  catalog,
  onSelectScheme,
  onHelp,
  onHome,
}: {
  lang: Lang
  catalog: ApiSchemeCatalogItem[]
  onSelectScheme: (schemeId: string) => void
  onHelp: () => void
  onHome: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  return (
    <div className="space-y-5">
      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[28px] font-bold text-vn-text">
          {t(
            'इस काम में हम अभी मदद नहीं कर सकते।',
            'We cannot help with this request yet.',
          )}
        </h2>
        <p className="text-[18px] text-vn-muted">
          {t(
            'अभी हम इन योजनाओं में मदद कर सकते हैं। किसी कागज़ की ज़रूरत नहीं है।',
            'Right now we support these schemes. No document is needed yet.',
          )}
        </p>
      </div>

      <div className="space-y-3">
        {catalog.map((s) => (
          <button
            key={s.scheme_id}
            type="button"
            onClick={() => onSelectScheme(s.scheme_id)}
            className={`${CARD_CLASS} flex w-full items-center justify-between gap-3 text-left`}
          >
            <div>
              <p className="text-[20px] font-bold text-vn-text">
                {t(s.scheme_name_hi, s.scheme_name)}
              </p>
              <p className="text-[16px] text-vn-muted">{t(s.benefit_hi, s.benefit)}</p>
            </div>
            <span className="text-[16px] font-bold text-vn-green">
              {t('देखें', 'View')}
            </span>
          </button>
        ))}
      </div>

      <FixedBottomAction>
        <div className="space-y-3">
          <button type="button" onClick={onHelp} className={BTN_PRIMARY}>
            {t('मदद केंद्र देखें', 'See Help & CSC')}
          </button>
          <button type="button" onClick={onHome} className={BTN_SECONDARY}>
            {t('घर जाएँ', 'Go Home')}
          </button>
        </div>
      </FixedBottomAction>
    </div>
  )
}
