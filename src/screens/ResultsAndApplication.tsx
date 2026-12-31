import { useEffect, useState } from 'react'
import { SCHEMES } from '../data/mockData'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ConfirmModal,
  FixedBottomAction,
  Icon,
  LoadingCard,
} from '../components/Layout'
import type {
  EligibilityVerdict,
  ExtractedDocDetails,
  FarmerProfile,
  Lang,
  MissingAnswers,
} from '../types'

export function CheckingScreen({
  lang,
  onDone,
}: {
  lang: Lang
  onDone: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  useEffect(() => {
    const timer = window.setTimeout(onDone, 1200)
    return () => window.clearTimeout(timer)
  }, [onDone])

  return (
    <LoadingCard
      icon="shield"
      message={t('नियमों से जाँच रहे हैं…', 'Checking against scheme rules…')}
    />
  )
}

export function EligibilityResultScreen({
  lang,
  schemeId,
  verdict,
  missingAnswers,
  onSpeak,
  onStartForm,
  onOtherSchemes,
  onHelp,
}: {
  lang: Lang
  schemeId: string
  verdict: EligibilityVerdict
  missingAnswers: MissingAnswers
  onSpeak: (text: string) => void
  onStartForm: () => void
  onOtherSchemes: () => void
  onHelp: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const [confirmStart, setConfirmStart] = useState(false)

  const badge =
    verdict === 'eligible'
      ? {
          icon: 'check',
          box: 'border-vn-green bg-vn-green-soft text-vn-green',
          heading: t('आप पात्र हो सकते हैं', 'You may be eligible'),
          btnLabel: t('फ़ॉर्म भरें', 'Fill form'),
          reason: t(
            'आपकी दी गई जानकारी और कागज़ इस योजना के नियमों से मेल खाते हैं।',
            'Your details and documents match the basic rules of this scheme.',
          ),
          nextStep: t(
            'अगला कदम: नमूना फ़ॉर्म देखें और सरकारी पोर्टल पर आवेदन पूरा करें।',
            'Next step: Review demo form filling and complete submission on the official portal.',
          ),
        }
      : verdict === 'not_eligible'
        ? {
            icon: 'cross',
            box: 'border-vn-red bg-vn-red-soft text-vn-red',
            heading: t(
              'इस जानकारी के आधार पर आप अभी पात्र नहीं दिखते',
              'Based on this information, you do not appear eligible right now',
            ),
            btnLabel: t('दूसरी योजनाएँ देखें', 'See other schemes'),
            reason: t(
              'आपके जवाब योजना की मुख्य शर्त से मेल नहीं खाते।',
              'One or more answers do not match the main scheme requirement.',
            ),
            nextStep: t(
              'अगला कदम: दूसरी योजनाएँ देखें या मदद केंद्र (CSC) से पूछें।',
              'Next step: Check other schemes or ask a CSC operator.',
            ),
          }
        : {
            icon: 'help',
            box: 'border-vn-amber-border bg-vn-amber text-vn-text',
            heading: t(
              'किसी अधिकारी से जाँच ज़रूरी है',
              'Review by an officer is needed',
            ),
            btnLabel: t('मदद केंद्र देखें', 'See Help & CSC'),
            reason: t(
              'कुछ सवालों का जवाब "पता नहीं" था या जानकारी अधूरी है।',
              'Some answers were "Not sure" or need verification.',
            ),
            nextStep: t(
              'अगला कदम: अपने कागज़ लेकर नज़दीकी CSC केंद्र जाएँ।',
              'Next step: Take your papers to the nearest CSC centre.',
            ),
          }

  const hasUnknown = Object.values(missingAnswers).includes('unknown')

  function handleMainAction() {
    if (verdict === 'eligible') {
      setConfirmStart(true)
    } else if (verdict === 'not_eligible') {
      onOtherSchemes()
    } else {
      onHelp()
    }
  }

  return (
    <div className="space-y-4">
      <div className={`rounded-[12px] border-2 p-5 ${badge.box}`}>
        <div className="flex items-start gap-3">
          <Icon name={badge.icon} size={32} />
          <h2 className="text-[26px] font-bold leading-snug">{badge.heading}</h2>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <p className="text-[20px] font-bold text-vn-text">
          {t(scheme.nameHi, scheme.nameEn)}
        </p>
        <p className="text-[18px] text-vn-text">{badge.reason}</p>
        {hasUnknown && (
          <p className="rounded-[8px] bg-vn-amber p-3 text-[16px] font-bold text-vn-text">
            {t(
              'बाकी जानकारी: कुछ सवालों की पुष्टि CSC पर करनी होगी।',
              'Missing requirement: Some questions need confirmation at a CSC.',
            )}
          </p>
        )}
        <p className="text-[18px] font-bold text-vn-green">{badge.nextStep}</p>

        <p className="rounded-[8px] bg-vn-bg p-3 text-[16px] font-bold text-vn-muted">
          {t('यह सरकारी मंज़ूरी नहीं है।', 'This is not government approval.')}
        </p>

        <button
          type="button"
          onClick={() =>
            onSpeak(
              `${badge.heading}. ${badge.reason}. ${badge.nextStep}. ${t(
                'यह सरकारी मंज़ूरी नहीं है।',
                'This is not government approval.',
              )}`,
            )
          }
          className={BTN_SECONDARY}
        >
          <Icon name="speaker" size={22} />
          <span>{t('नतीजा सुनें', 'Hear result')}</span>
        </button>
      </div>

      <details className={CARD_CLASS}>
        <summary className="min-h-[48px] cursor-pointer py-2 text-[20px] font-bold text-vn-green">
          {t('सरकारी नियम देखें', 'View official rule')}
        </summary>
        <div className="mt-3 space-y-2 text-[16px] text-vn-text border-t border-vn-border pt-3">
          <p>
            <strong>{t('धारा:', 'Clause:')}</strong> {scheme.ruleClause}
          </p>
          <p>{t(scheme.ruleTextHi, scheme.ruleTextEn)}</p>
          <p>
            <strong>{t('स्रोत:', 'Source:')}</strong> {scheme.ruleSource}
          </p>
          <p>
            <strong>{t('जाँच की तारीख:', 'Date checked:')}</strong> {scheme.dateChecked}
          </p>
        </div>
      </details>

      <FixedBottomAction>
        <button type="button" onClick={handleMainAction} className={BTN_PRIMARY}>
          {badge.btnLabel}
        </button>
      </FixedBottomAction>

      <ConfirmModal
        open={confirmStart}
        title={t('फ़ॉर्म भरना शुरू करें?', 'Start filling the form?')}
        message={t(
          'यह एक नमूना पूर्वावलोकन है। हम आपकी भरी जानकारी दिखाएँगे।',
          'This is a demo preview showing how your details fill into the form.',
        )}
        confirmLabel={t('हाँ, शुरू करें', 'Yes, start')}
        cancelLabel={t('रुकें', 'Cancel')}
        onConfirm={() => {
          setConfirmStart(false)
          onStartForm()
        }}
        onCancel={() => setConfirmStart(false)}
      />
    </div>
  )
}

export function FormFillingScreen({
  lang,
  schemeId,
  farmer,
  extracted,
  phone,
  onDone,
  onStop,
}: {
  lang: Lang
  schemeId: string
  farmer: FarmerProfile
  extracted: ExtractedDocDetails
  phone: string
  onDone: () => void
  onStop: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const [filledCount, setFilledCount] = useState(0)

  const fields = scheme.demoFields.map((f) => {
    let val = ''
    if (f.valueFrom === 'name') val = extracted.name || farmer.fullName || t('आशा पटेल', 'Asha Patel')
    if (f.valueFrom === 'village') val = extracted.village || farmer.village || t('अमलाहा', 'Amlaha')
    if (f.valueFrom === 'khasra') val = extracted.khasraNumber
    if (f.valueFrom === 'area') val = `${extracted.landArea} ${extracted.landUnit}`
    if (f.valueFrom === 'phone') val = phone ? `+91 ${phone}` : '+91 98XXXXXXXX'
    return { label: t(f.labelHi, f.labelEn), value: val }
  })

  useEffect(() => {
    if (filledCount >= fields.length) {
      const doneTimer = window.setTimeout(onDone, 700)
      return () => window.clearTimeout(doneTimer)
    }
    const timer = window.setTimeout(() => setFilledCount((c) => c + 1), 650)
    return () => window.clearTimeout(timer)
  }, [filledCount, fields.length, onDone])

  return (
    <div className="space-y-4">
      <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber px-4 py-3 text-[16px] font-bold text-vn-text">
        {t('नमूना (Demo): यह सिर्फ़ दिखाने के लिए है।', 'Demo preview: mock form filling.')}
      </div>

      <h2 className="text-[28px] font-bold text-vn-text">
        {t('फ़ॉर्म भरा जा रहा है…', 'Filling form…')}
      </h2>

      <div className={`${CARD_CLASS} space-y-3`}>
        {fields.map((f, idx) => {
          const ticked = idx < filledCount
          return (
            <div
              key={f.label}
              className={`flex items-center justify-between gap-3 rounded-[12px] border p-3 ${
                ticked
                  ? 'border-vn-green bg-vn-green-soft'
                  : 'border-vn-border bg-vn-bg'
              }`}
            >
              <div>
                <p className="text-[16px] text-vn-muted">{f.label}</p>
                <p className="text-[18px] font-bold text-vn-text">{f.value}</p>
              </div>
              <span className={ticked ? 'text-vn-green' : 'text-vn-muted'}>
                <Icon name={ticked ? 'check' : 'doc'} size={22} />
              </span>
            </div>
          )
        })}
      </div>

      <FixedBottomAction>
        <button type="button" onClick={onStop} className={BTN_SECONDARY}>
          {t('रोकें', 'Stop')}
        </button>
      </FixedBottomAction>
    </div>
  )
}

export function PortalGateScreen({
  lang,
  schemeId,
  onSubmittedYes,
  onRetry,
  onHelp,
}: {
  lang: Lang
  schemeId: string
  onSubmittedYes: () => void
  onRetry: () => void
  onHelp: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const [notSubmitted, setNotSubmitted] = useState(false)

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} space-y-4`}>
        <div className="flex items-center gap-3 text-vn-green">
          <Icon name="lock" size={28} />
          <h2 className="text-[26px] font-bold text-vn-text">
            {t('अब आपकी बारी', 'Now your turn')}
          </h2>
        </div>
        <p className="text-[20px] text-vn-text">
          {t(
            'सरकारी पोर्टल पर OTP या CAPTCHA खुद डालें। यह किसी को न बताएँ।',
            'Enter the OTP or CAPTCHA yourself on the government portal. Never share it with anyone.',
          )}
        </p>
        <a
          href={scheme.portalUrl}
          target="_blank"
          rel="noreferrer"
          className={BTN_PRIMARY}
        >
          <span>{t('पोर्टल खोलें', 'Open portal')}</span>
          <Icon name="external" size={22} />
        </a>
      </div>

      <div className={`${CARD_CLASS} space-y-4`}>
        <h3 className="text-[22px] font-bold text-vn-text">
          {t('क्या आवेदन जमा हो गया?', 'Was the application submitted?')}
        </h3>
        <div className="space-y-3">
          <button type="button" onClick={onSubmittedYes} className={BTN_PRIMARY}>
            {t('हाँ', 'Yes')}
          </button>
          <button
            type="button"
            onClick={() => setNotSubmitted(true)}
            className={BTN_SECONDARY}
          >
            {t('नहीं', 'No')}
          </button>
        </div>

        {notSubmitted && (
          <div className="space-y-3 rounded-[12px] bg-vn-amber p-4">
            <p className="text-[18px] font-bold text-vn-text">
              {t(
                'कोई बात नहीं। आपकी भरी जानकारी सुरक्षित है।',
                'No problem. Your draft is saved safely.',
              )}
            </p>
            <button type="button" onClick={onRetry} className={BTN_SECONDARY}>
              {t('फिर कोशिश करें', 'Try again')}
            </button>
            <button type="button" onClick={onHelp} className={BTN_SECONDARY}>
              {t('मदद केंद्र देखें', 'See Help & CSC')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function FinishedScreen({
  lang,
  schemeId,
  onSave,
  onHome,
}: {
  lang: Lang
  schemeId: string
  onSave: (appNo: string) => void
  onHome: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
  const [saved, setSaved] = useState(false)
  const appNo = 'VN-DEMO-2026-104'
  const today = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')

  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border-2 border-vn-green bg-vn-green-soft p-5 text-vn-green">
        <div className="flex items-start gap-3">
          <Icon name="check" size={32} />
          <h2 className="text-[26px] font-bold">
            {t(
              'आपने बताया कि आवेदन जमा हो गया',
              'You confirmed the application was submitted',
            )}
          </h2>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-2`}>
        <p className="text-[20px] font-bold text-vn-text">
          {t(scheme.nameHi, scheme.nameEn)}
        </p>
        <p className="text-[18px] text-vn-text">
          <strong>{t('आवेदन नंबर:', 'Application number:')}</strong> {appNo}
        </p>
        <p className="text-[18px] text-vn-text">
          <strong>{t('तारीख:', 'Date:')}</strong> {today}
        </p>
        <p className="pt-2 text-[16px] text-vn-muted">
          {t(
            'अगला कदम: पोर्टल से मिली रसीद संभाल कर रखें और SMS की सूचना देखते रहें।',
            'Next steps: Keep your portal receipt safe and watch for SMS updates.',
          )}
        </p>
      </div>

      {saved && (
        <p
          role="status"
          className="rounded-[12px] border-2 border-vn-green bg-vn-green-soft p-4 text-[18px] font-bold text-vn-green"
        >
          {t('आपके आवेदनों में सहेज लिया गया।', 'Saved to My applications.')}
        </p>
      )}

      <FixedBottomAction>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              onSave(appNo)
              setSaved(true)
            }}
            className={BTN_PRIMARY}
          >
            {t('सेव करें', 'Save')}
          </button>
          <button type="button" onClick={onHome} className={BTN_SECONDARY}>
            {t('घर जाएँ', 'Go Home')}
          </button>
        </div>
      </FixedBottomAction>
    </div>
  )
}
