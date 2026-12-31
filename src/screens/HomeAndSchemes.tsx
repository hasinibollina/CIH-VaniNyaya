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
  ApplicationRecord,
  EligibilityVerdict,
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
              SCHEMES.find((s) => s.id === unfinishedApp.schemeId)?.nameHi ?? '',
              SCHEMES.find((s) => s.id === unfinishedApp.schemeId)?.nameEn ?? '',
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
            descHi: 'किसान सम्मान, फसल बीमा की योजनाएँ',
            descEn: 'Farmer income and crop insurance schemes',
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
              <Icon name={tile.icon} size={26} />
            </span>
            <span className="flex-1">
              <span className="block text-[20px] font-bold text-vn-text">
                {t(tile.hi, tile.en)}
              </span>
              <span className="block text-[16px] text-vn-muted">
                {t(tile.descHi, tile.descEn)}
              </span>
            </span>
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
  schemeIds,
  checkedVerdict,
  selectedSchemeId,
  onSelectScheme,
  onCheckDetailsOrCsc,
}: {
  lang: Lang
  schemeIds: string[]
  checkedVerdict: EligibilityVerdict | ''
  selectedSchemeId: string
  onSelectScheme: (schemeId: string) => void
  onCheckDetailsOrCsc: (target: ScreenId) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const list = SCHEMES.filter((s) => schemeIds.includes(s.id)).slice(0, 3)

  if (list.length === 0) {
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

      {list.map((s) => {
        const isCheckedMatch =
          selectedSchemeId === s.id && checkedVerdict === 'eligible'
        const statusText = isCheckedMatch
          ? t('संभावित पात्र', 'Potentially eligible')
          : t('अभी जाँच बाकी', 'Check pending')

        return (
          <article key={s.id} className={`${CARD_CLASS} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1 text-[16px] font-bold ${
                  isCheckedMatch
                    ? 'bg-vn-green-soft text-vn-green border border-vn-green'
                    : 'bg-vn-bg text-vn-muted border border-vn-border'
                }`}
              >
                <Icon name={isCheckedMatch ? 'check' : 'help'} size={18} />
                <span>{statusText}</span>
              </span>
              <span className="text-[16px] text-vn-muted">
                {t(`जानकारी की जाँच: ${s.dateChecked}`, `Info checked: ${s.dateChecked}`)}
              </span>
            </div>

            <h3 className="text-[24px] font-bold text-vn-text">
              {t(s.nameHi, s.nameEn)}
            </h3>

            <p className="text-[18px] font-bold text-vn-green">
              {t(s.benefitHi, s.benefitEn)}
            </p>

            <div className="space-y-1.5 text-[16px] text-vn-text">
              <p>
                <strong>{t('कौन आवेदन कर सकता है:', 'Who can apply:')}</strong>{' '}
                {t(s.whoHi, s.whoEn)}
              </p>
              <p>
                <strong>{t('ज़रूरी कागज़:', 'Required documents:')}</strong>{' '}
                {t(s.docsSummaryHi, s.docsSummaryEn)}
              </p>
              <p>
                <strong>{t('क्या करना है:', 'What is missing:')}</strong>{' '}
                {t(s.missingDefaultHi, s.missingDefaultEn)}
              </p>
              <p>
                <strong>{t('अगला कदम:', 'Next step:')}</strong>{' '}
                {t(s.nextStepHi, s.nextStepEn)}
              </p>
            </div>

            <p className="rounded-[8px] bg-vn-bg px-3 py-2 text-[16px] text-vn-muted">
              {t('यह सरकारी मंज़ूरी नहीं है।', 'This is not government approval.')}
            </p>

            <button
              type="button"
              onClick={() => onSelectScheme(s.id)}
              className={BTN_PRIMARY}
            >
              {t('पात्रता जाँचें', 'Check eligibility')}
            </button>
          </article>
        )
      })}
    </div>
  )
}

export function NotSupportedScreen({
  lang,
  onSelectScheme,
  onHelp,
  onHome,
}: {
  lang: Lang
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
        {SCHEMES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelectScheme(s.id)}
            className={`${CARD_CLASS} flex w-full items-center justify-between gap-3 text-left`}
          >
            <div>
              <p className="text-[20px] font-bold text-vn-text">
                {t(s.nameHi, s.nameEn)}
              </p>
              <p className="text-[16px] text-vn-muted">{t(s.benefitHi, s.benefitEn)}</p>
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
