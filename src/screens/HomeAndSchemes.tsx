import { useEffect, useRef, useState } from 'react'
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
  onToggleLang,
  onStartVoice,
  onOpenCategory,
  onResumeApp,
}: {
  lang: Lang
  userName: string
  unfinishedApp: ApplicationRecord | undefined
  onToggleLang: () => void
  onStartVoice: () => void
  onOpenCategory: (cat: 'farming' | 'business' | 'help') => void
  onResumeApp: (app: ApplicationRecord) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const displayName = userName.trim() || t('किसान भाई/बहन', 'Friend')

  return (
    <div className="space-y-5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[16px] text-vn-muted">{t('नमस्ते,', 'Hello,')}</p>
          <h2 className="text-[28px] font-bold leading-tight text-vn-text">
            {displayName}
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleLang}
          className="min-h-[48px] shrink-0 rounded-[12px] border-2 border-vn-green bg-white px-4 py-2 text-[16px] font-bold text-vn-green"
        >
          {lang === 'hi' ? 'English' : 'हिंदी'}
        </button>
      </div>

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

  function beginListening() {
    setErrorCode(null)
    setTranscript('')
    setPhase('listening')
    const rec = createSpeechRecognizer(
      lang,
      (text) => setTranscript(text),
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
      setListening(true)
      rec.start()
    }
  }

  useEffect(() => {
    if (!initialQuery) {
      beginListening()
    }
    return () => {
      recRef.current?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function stopListening() {
    recRef.current?.abort()
    setListening(false)
    setPhase('review')
    if (!transcript.trim() && !errorCode) {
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
          <button
            type="button"
            onClick={stopListening}
            className={`${BTN_SECONDARY} mt-4`}
          >
            {t('रोकें', 'Stop')}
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
  onCheckDetailsOrCsc: (target: ScreenId) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)

  const items = catalog.length
    ? catalog.filter(
        (s) =>
          schemeIds.length === 0 ||
          schemeIds.includes(s.scheme_id) ||
          schemeIds.includes(s.ui_id),
      )
    : []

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

  if (items.length === 0) {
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
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('आपके लिए योजनाएँ', 'Schemes for you')}
      </h2>

      {items.map((s) => {
        const evalRes = batchEligibility?.results.find(
          (r) => r.scheme_id === s.scheme_id || r.ui_id === s.ui_id,
        )
        const isChecking = checkingSchemeId === s.scheme_id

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
