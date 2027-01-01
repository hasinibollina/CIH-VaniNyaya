import { useEffect, useState } from 'react'
import {
  prepareSchemeApplication,
  submitGovernmentApplication,
  verifyGovernmentPortalEmailOtp,
} from '../lib/api'
import { supabase } from '../lib/supabase'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ConfirmModal,
  FixedBottomAction,
  Icon,
  INPUT_CLASS,
  LoadingCard,
} from '../components/Layout'
import type {
  ApiApplicationPrepareResponse,
  ApiPortalWorkflowResponse,
  ApiSchemeResult,
  DraftState,
  Lang,
} from '../types'

export function CheckingScreen({
  lang,
  error,
  onRunCheck,
  onRetry,
  onBack,
}: {
  lang: Lang
  error: string | null
  onRunCheck: () => Promise<void>
  onRetry: () => void
  onBack: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)

  useEffect(() => {
    void onRunCheck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (error) {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 space-y-3">
          <p className="text-[18px] font-bold text-vn-red">
            {t(
              'नियम इंजन से पात्रता जाँच नहीं हो सकी। आपकी पुष्ट जानकारी सुरक्षित है।',
              'Could not complete rule engine evaluation. Your confirmed answers are preserved.',
            )}
          </p>
          <p className="text-[16px] text-vn-text">{error}</p>
          <div className="space-y-2">
            <button type="button" onClick={onRetry} className={BTN_PRIMARY}>
              {t('फिर कोशिश करें', 'Retry check')}
            </button>
            <button type="button" onClick={onBack} className={BTN_SECONDARY}>
              {t('वापस जाएं', 'Go back')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <LoadingCard
      icon="shield"
      message={t(
        'नियम इंजन से आपकी पात्रता की जाँच हो रही है…',
        'Evaluating your details against deterministic scheme rules…',
      )}
    />
  )
}

export function EligibilityResultScreen({
  lang,
  result,
  allResults,
  onSelectScheme,
  onSpeak,
  onAnswerMissing,
  onVerifyDetails,
  onStartForm,
  onOtherSchemes,
  onHelp,
  onEndSession,
}: {
  lang: Lang
  result: ApiSchemeResult
  allResults?: ApiSchemeResult[]
  onSelectScheme?: (schemeId: string) => void
  onSpeak: (text: string) => void
  onAnswerMissing: () => void
  onVerifyDetails: () => void
  onStartForm: () => void
  onOtherSchemes: () => void
  onHelp: () => void
  onEndSession?: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [confirmStart, setConfirmStart] = useState(false)

  const cfgMap = {
    ELIGIBLE: {
      icon: 'check',
      box: 'border-vn-green bg-vn-green-soft text-vn-green',
      heading: t('आप पात्र हैं (ELIGIBLE)', 'You are eligible (ELIGIBLE)'),
      btnLabel: t('आवेदन तैयार करें', 'Prepare application'),
    },
    INELIGIBLE: {
      icon: 'cross',
      box: 'border-vn-red bg-vn-red-soft text-vn-red',
      heading: t('आप पात्र नहीं हैं (INELIGIBLE)', 'Not eligible (INELIGIBLE)'),
      btnLabel: t('दूसरी योजनाएँ देखें', 'See other schemes'),
    },
    NEEDS_INFORMATION: {
      icon: 'help',
      box: 'border-vn-amber-border bg-vn-amber text-vn-text',
      heading: t('अतिरिक्त जानकारी चाहिए (NEEDS_INFORMATION)', 'More information needed'),
      btnLabel: t('बोलकर सवालों के जवाब दें', 'Answer missing questions'),
    },
    NEEDS_VERIFICATION: {
      icon: 'warn',
      box: 'border-vn-amber-border bg-vn-amber text-vn-text',
      heading: t('सत्यापन ज़रूरी है (NEEDS_VERIFICATION)', 'Verification needed'),
      btnLabel: t('दस्तावेज़ / जानकारी जाँचें', 'Verify document & details'),
    },
    PENDING: {
      icon: 'doc',
      box: 'border-vn-border bg-vn-bg text-vn-text',
      heading: t('आधिकारिक पुष्टि लंबित (PENDING)', 'Pending verification'),
      btnLabel: t('मदद केंद्र देखें', 'See Help & CSC'),
    },
  } as const

  const badge = cfgMap[result.status]
  const eligibleList = (allResults ?? []).filter((r) => r.status === 'ELIGIBLE')

  function handlePrimaryAction() {
    if (result.status === 'ELIGIBLE') setConfirmStart(true)
    else if (result.status === 'INELIGIBLE') onOtherSchemes()
    else if (result.status === 'NEEDS_INFORMATION') onAnswerMissing()
    else if (result.status === 'NEEDS_VERIFICATION') onVerifyDetails()
    else onHelp()
  }

  return (
    <div className="space-y-4">
      {eligibleList.length > 1 && onSelectScheme && (
        <div className={`${CARD_CLASS} space-y-2 border-vn-green bg-vn-green-soft`}>
          <p className="text-[16px] font-bold text-vn-green">
            {t(
              `आप ${eligibleList.length} योजनाओं के लिए पात्र हैं — चुनें:`,
              `You are eligible for ${eligibleList.length} schemes — select one:`,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {eligibleList.map((item) => (
              <button
                key={item.scheme_id}
                type="button"
                onClick={() => onSelectScheme(item.scheme_id)}
                className={`min-h-[44px] rounded-[8px] border px-3 py-1.5 text-[15px] font-bold ${
                  item.scheme_id === result.scheme_id
                    ? 'border-vn-green bg-vn-green text-white'
                    : 'border-vn-green bg-white text-vn-green'
                }`}
              >
                {t(item.scheme_name_hi, item.scheme_name)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={`rounded-[12px] border-2 p-5 ${badge.box}`}>
        <div className="flex items-start gap-3">
          <Icon name={badge.icon} size={32} />
          <h2 className="text-[26px] font-bold leading-snug">{badge.heading}</h2>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <p className="text-[20px] font-bold text-vn-text">
          {t(result.scheme_name_hi, result.scheme_name)}
        </p>
        <p className="text-[18px] text-vn-text">
          {t(result.explanation_hi, result.explanation_en)}
        </p>

        {result.failed_clauses.length > 0 && (
          <div className="rounded-[8px] border border-vn-red bg-vn-red-soft p-3 space-y-1.5">
            <p className="text-[16px] font-bold text-vn-red">
              {t('असफल शर्तें:', 'Failed conditions:')}
            </p>
            {result.failed_clauses.map((fc) => (
              <p key={fc.rule_id} className="text-[15px] text-vn-text">
                • <strong>{fc.rule_id}:</strong>{' '}
                {t(fc.reason_hi || fc.description_en, fc.reason_en || fc.description_en)}{' '}
                <span className="text-vn-muted">({fc.clause_ref})</span>
              </p>
            ))}
          </div>
        )}

        {result.missing_information.length > 0 && (
          <div className="rounded-[8px] bg-vn-amber p-3 text-[16px] text-vn-text">
            <strong>{t('बाकी जानकारी:', 'Missing information:')}</strong>{' '}
            {result.missing_information.join(', ')}
          </div>
        )}

        {result.verification_requirements.length > 0 && (
          <div className="rounded-[8px] bg-vn-bg p-3 text-[15px] text-vn-muted">
            <strong>{t('आधिकारिक सत्यापन आवश्यकताएँ:', 'Verification requirements:')}</strong>
            <ul className="list-disc pl-5 mt-1">
              {result.verification_requirements.map((req) => (
                <li key={req}>{req}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            onSpeak(
              `${badge.heading}. ${t(result.explanation_hi, result.explanation_en)}`,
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
          {t('नियम-वार जाँच और स्रोत देखें', 'View rule-by-rule evaluation')}
        </summary>
        <div className="mt-3 space-y-2 border-t border-vn-border pt-3 text-[15px]">
          {result.rule_results.map((r) => (
            <div key={r.rule_id} className="rounded-[8px] border border-vn-border p-2.5">
              <div className="flex items-center justify-between gap-2">
                <strong>{r.rule_id}</strong>
                <span className="font-bold">
                  {r.outcome} ({r.evidence_source})
                </span>
              </div>
              <p className="text-vn-text mt-1">{r.description_en}</p>
              <p className="text-vn-muted text-[13px]">{r.clause_ref}</p>
            </div>
          ))}
        </div>
      </details>

      {result.status === 'NEEDS_VERIFICATION' && (
        <button type="button" onClick={onHelp} className={BTN_SECONDARY}>
          {t('CSC मदद केंद्र देखें', 'Get CSC help')}
        </button>
      )}

      {onEndSession && (
        <div className={`${CARD_CLASS} space-y-2`}>
          <p className="text-[15px] text-vn-muted">
            {t(
              'गोपनीयता के लिए, पात्रता देखने के बाद लॉग आउट करें ताकि अगला किसान आपकी योजनाएँ न देख सके।',
              'For privacy, log out after reviewing your schemes so the next farmer cannot see your details.',
            )}
          </p>
          <button type="button" onClick={onEndSession} className={BTN_SECONDARY}>
            {t('लॉग आउट · नया किसान शुरू करें', 'Log out · Start new farmer session')}
          </button>
        </div>
      )}

      <FixedBottomAction>
        <button type="button" onClick={handlePrimaryAction} className={BTN_PRIMARY}>
          {badge.btnLabel}
        </button>
      </FixedBottomAction>

      <ConfirmModal
        open={confirmStart}
        title={t('आवेदन डेटा तैयार करें?', 'Prepare application data?')}
        message={t(
          'हम आपकी पुष्ट जानकारी को इस योजना के आधिकारिक फ़ॉर्म फ़ील्ड में मैप करेंगे।',
          'We will map and validate your confirmed information into this scheme’s application fields.',
        )}
        confirmLabel={t('हाँ, तैयार करें', 'Yes, prepare')}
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
  draft,
  onPrepared,
  onUpdatePhone,
  onProceedToPortal,
  onBackToDetails,
}: {
  lang: Lang
  schemeId: string
  draft: DraftState
  onPrepared: (prepared: ApiApplicationPrepareResponse) => void
  onUpdatePhone: (phone: string) => void
  onProceedToPortal: () => void
  onBackToDetails: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mobileFix, setMobileFix] = useState(draft.phone)
  const [prepared, setPrepared] = useState<ApiApplicationPrepareResponse | null>(
    draft.preparedApplication?.scheme_id === schemeId ? draft.preparedApplication : null,
  )

  async function runPrepare(nextDraft: DraftState) {
    setLoading(true)
    setError(null)
    try {
      const res = await prepareSchemeApplication(schemeId, nextDraft)
      setPrepared(res)
      onPrepared(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preparation failed')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void runPrepare(draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeId])

  if (loading) {
    return (
      <LoadingCard
        icon="doc"
        message={t('आवेदन फ़ॉर्म डेटा तैयार व सत्यापित हो रहा है…', 'Preparing & validating application fields…')}
      />
    )
  }

  if (error || !prepared) {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] border-2 border-vn-red bg-vn-red-soft p-4 space-y-3">
          <p className="text-[18px] font-bold text-vn-red">
            {t('आवेदन तैयारी में त्रुटि:', 'Application preparation error:')} {error}
          </p>
          <button type="button" onClick={onBackToDetails} className={BTN_SECONDARY}>
            {t('वापस जाएं', 'Go back')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('आवेदन विवरण समीक्षा', 'Review prepared application')}
      </h2>

      <p className="rounded-[12px] bg-vn-bg border border-vn-border p-3 text-[16px] text-vn-text">
        {t(prepared.message_hi, prepared.message_en)}
      </p>

      <div className={`${CARD_CLASS} space-y-3`}>
        {prepared.fields.map((f) => (
          <div
            key={f.field_key}
            className={`rounded-[12px] border p-3 ${
              f.valid ? 'border-vn-green bg-vn-green-soft' : 'border-vn-red bg-vn-red-soft'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] text-vn-muted">{t(f.label_hi, f.label_en)}</p>
              <span className="rounded-[6px] bg-white px-2 py-0.5 text-[12px] font-bold text-vn-text border border-vn-border">
                {f.verification_level}
              </span>
            </div>
            <p className="text-[18px] font-bold text-vn-text mt-0.5">
              {f.value || t('उपलब्ध नहीं (अनिवार्य)', 'Missing')}
            </p>
            {!f.valid && (f.error_hi || f.error_en) && (
              <p className="text-[14px] font-bold text-vn-red mt-1">
                {t(f.error_hi || '', f.error_en || '')}
              </p>
            )}
          </div>
        ))}
      </div>

      {prepared.fields.some((f) => f.field_key === 'mobile_number' && !f.valid) && (
        <div className={`${CARD_CLASS} space-y-3 border-vn-amber-border bg-vn-amber`}>
          <label htmlFor="prep-mobile-fix" className="block text-[18px] font-bold text-vn-text">
            {t(
              'आवेदन के लिए 10 अंकों का मोबाइल नंबर दर्ज करें:',
              'Enter your 10-digit mobile number for this application:',
            )}
          </label>
          <input
            id="prep-mobile-fix"
            type="text"
            inputMode="numeric"
            maxLength={10}
            value={mobileFix}
            onChange={(e) => setMobileFix(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder={t(
              '10 अंक टाइप करें (जैसे 9876543210)',
              'Type 10 digits here (e.g. 9876543210)',
            )}
            className={INPUT_CLASS}
          />
          <p className="text-[14px] font-bold text-vn-muted">
            {t(
              `दर्ज अंक: ${mobileFix.length} / 10`,
              `Digits entered: ${mobileFix.length} / 10`,
            )}
          </p>
          <button
            type="button"
            disabled={mobileFix.length !== 10 || loading}
            onClick={() => {
              onUpdatePhone(mobileFix)
              void runPrepare({ ...draft, phone: mobileFix })
            }}
            className={BTN_PRIMARY}
          >
            {t('नंबर सहेजें और फिर जाँचें', 'Save mobile & re-validate')}
          </button>
        </div>
      )}

      <FixedBottomAction>
        <div className="space-y-3">
          {prepared.ready_to_proceed ? (
            <button type="button" onClick={onProceedToPortal} className={BTN_PRIMARY}>
              {t('सरकारी पोर्टल OTP चरण पर जाएँ', 'Proceed to portal OTP step')}
            </button>
          ) : (
            <button type="button" onClick={onBackToDetails} className={BTN_SECONDARY}>
              {t('अन्य अधूरी जानकारी सुधारें', 'Review details')}
            </button>
          )}
        </div>
      </FixedBottomAction>
    </div>
  )
}

export function PortalGateScreen({
  lang,
  prepared,
  defaultMobile,
  onCompleted,
  onRetryPrep,
  onHelp,
}: {
  lang: Lang
  prepared: ApiApplicationPrepareResponse
  defaultMobile: string
  onCompleted: (workflowRes: ApiPortalWorkflowResponse) => void
  onRetryPrep: () => void
  onHelp: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [email, setEmail] = useState(
    defaultMobile.includes('@') ? defaultMobile : '',
  )
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [manualRef, setManualRef] = useState('')
  const [applicantConfirmed, setApplicantConfirmed] = useState(false)
  const [workflow, setWorkflow] = useState<ApiPortalWorkflowResponse | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const portalUrl = prepared.portal_info.portal_url || 'https://pmkisan.gov.in/'
  const cleanEmail = email.trim().toLowerCase()
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)

  async function handleRequestOtp() {
    if (!emailValid) {
      setErrorMsg(t('सही ईमेल पता दर्ज करें।', 'Please enter a valid email address.'))
      return
    }
    setErrorMsg('')
    setBusy(true)
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      })
      if (error) {
        setErrorMsg(error.message)
      } else {
        setOtpSentTo(cleanEmail)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send email OTP.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOtp() {
    const targetEmail = otpSentTo || cleanEmail
    const token = otpCode.trim()
    if (!targetEmail || token.length < 6) {
      setErrorMsg(
        t('ईमेल में आया 6 अंकों का OTP दर्ज करें।', 'Enter the 6-digit OTP sent to your email.'),
      )
      return
    }
    setErrorMsg('')
    setBusy(true)
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token,
        type: 'email',
      })
      if (error || !data.session?.access_token) {
        setErrorMsg(
          error?.message ||
            t(
              'गलत या समाप्त OTP। कृपया ईमेल से ताज़ा कोड डालें।',
              'Invalid or expired OTP. Please check your email and try again.',
            ),
        )
        return
      }
      const res = await verifyGovernmentPortalEmailOtp(
        prepared.draft_id,
        data.session.access_token,
      )
      setWorkflow(res)
      // Keep shared kiosk/browser login-free by clearing local auth session after verification
      await supabase.auth.signOut({ scope: 'local' })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(channel: 'assisted_manual_confirm' | 'sandbox_simulation') {
    setErrorMsg('')
    if (!applicantConfirmed) {
      setErrorMsg(
        t(
          'जमा करने से पहले कृपया ऊपर पुष्टि चेकबॉक्स चुनें।',
          'Please check the applicant confirmation box before submitting.',
        ),
      )
      return
    }
    setBusy(true)
    try {
      const res = await submitGovernmentApplication({
        draftId: prepared.draft_id,
        applicantConfirmed,
        submissionChannel: channel,
        manualPortalReference: manualRef,
      })
      setWorkflow(res)
      if (res.status === 'SUBMITTED') {
        onCompleted(res)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} space-y-3`}>
        <div className="flex items-center gap-3 text-vn-green">
          <Icon name="lock" size={28} />
          <h2 className="text-[26px] font-bold text-vn-text">
            {t('सरकारी पोर्टल OTP व सबमिशन', 'Government portal OTP & submission')}
          </h2>
        </div>
        <p className="text-[16px] text-vn-muted">
          {t(
            'यह पोर्टल OTP आपके ऐप लॉगिन OTP से अलग है। हम कभी भी बिना आपकी पुष्टि के आवेदन जमा नहीं करते।',
            'Government portal OTP is separate from your platform login OTP. We never bypass portal authentication.',
          )}
        </p>
        <a href={portalUrl} target="_blank" rel="noreferrer" className={BTN_PRIMARY}>
          <span>{t('आधिकारिक पोर्टल खोलें', 'Open official portal')}</span>
          <Icon name="external" size={22} />
        </a>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h3 className="text-[20px] font-bold text-vn-text">
          {t('1. ईमेल OTP सत्यापन (Supabase Gmail SMTP)', '1. Real Email OTP verification (Supabase)')}
        </h3>
        <p className="text-[15px] text-vn-muted">
          {t(
            'अपना ईमेल दर्ज करें — आपके इनबॉक्स में असली 6 अंकों का OTP भेजा जाएगा।',
            'Enter your email address to receive a real 6-digit OTP via Supabase SMTP.',
          )}
        </p>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@gmail.com"
          className={INPUT_CLASS}
        />
        <button
          type="button"
          disabled={busy || !emailValid}
          onClick={() => void handleRequestOtp()}
          className={BTN_SECONDARY}
        >
          {busy
            ? t('OTP भेज रहे हैं…', 'Sending OTP…')
            : otpSentTo
              ? t('नया ईमेल OTP फिर भेजें', 'Resend Email OTP')
              : t('ईमेल पर असली OTP भेजें', 'Send Real OTP to Email')}
        </button>

        {otpSentTo && !workflow?.otp_verified && (
          <div className="space-y-2 pt-2">
            <p className="rounded-[8px] border border-vn-green bg-vn-green-soft p-3 text-[15px] font-bold text-vn-green">
              {t(
                `असली OTP ${otpSentTo} पर भेज दिया गया है। अपना इनबॉक्स (या Spam फ़ोल्डर) जांचें और कोड डालें।`,
                `Real OTP sent to ${otpSentTo}. Check your inbox (or Spam folder) and enter the code below.`,
              )}
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder={t('ईमेल में आया 6 अंकों का OTP डालें', 'Enter the 6-digit OTP from your email')}
              className={INPUT_CLASS}
            />
            <button
              type="button"
              disabled={busy || otpCode.trim().length < 6}
              onClick={() => void handleVerifyOtp()}
              className={BTN_PRIMARY}
            >
              {busy ? t('जाँच रहे हैं…', 'Verifying…') : t('ईमेल OTP सत्यापित करें', 'Verify Email OTP')}
            </button>
          </div>
        )}

        {workflow && (
          <p className="rounded-[8px] bg-vn-bg p-3 text-[16px] text-vn-text">
            {t(workflow.message_hi, workflow.message_en)}
          </p>
        )}
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h3 className="text-[20px] font-bold text-vn-text">
          {t('2. अंतिम समीक्षा व पुष्टि', '2. Final review & confirmation')}
        </h3>
        <label className="flex min-h-[48px] items-center gap-3 text-[16px] font-bold text-vn-text">
          <input
            type="checkbox"
            checked={applicantConfirmed}
            onChange={(e) => setApplicantConfirmed(e.target.checked)}
            className="size-6 shrink-0 accent-vn-green"
          />
          <span>
            {t(
              'मैंने सभी विवरण जाँच लिए हैं और आवेदन दर्ज करने की पुष्टि करता/करती हूँ।',
              'I have reviewed my details and confirm submission.',
            )}
          </span>
        </label>

        <input
          type="text"
          value={manualRef}
          onChange={(e) => setManualRef(e.target.value)}
          placeholder={t('आधिकारिक पोर्टल रसीद नंबर (यदि पोर्टल पर जमा किया हो)', 'Official portal receipt reference (if submitted on portal)')}
          className={INPUT_CLASS}
        />

        {errorMsg && (
          <p role="alert" className="text-[16px] font-bold text-vn-red">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          disabled={busy || !manualRef.trim()}
          onClick={() => void handleSubmit('assisted_manual_confirm')}
          className={BTN_PRIMARY}
        >
          {t('आधिकारिक रसीद नंबर सेव करें', 'Save official portal reference')}
        </button>

        {workflow?.otp_verified && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit('sandbox_simulation')}
            className={BTN_SECONDARY}
          >
            {t('सैंडबॉक्स परीक्षण सबमिट चलाएँ', 'Run sandbox simulated submission')}
          </button>
        )}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onRetryPrep} className={BTN_SECONDARY}>
            {t('फ़ॉर्म फिर देखें', 'Review form')}
          </button>
          <button type="button" onClick={onHelp} className={BTN_SECONDARY}>
            {t('CSC मदद', 'CSC Help')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function FinishedScreen({
  lang,
  schemeNameHi,
  schemeNameEn,
  portalStatus,
  onClearSession,
  onSave,
  onHome,
}: {
  lang: Lang
  schemeNameHi: string
  schemeNameEn: string
  portalStatus: ApiPortalWorkflowResponse
  onClearSession?: () => void
  onSave: (appNo: string) => void
  onHome: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [saved, setSaved] = useState(false)
  const appNo = portalStatus.application_reference || 'PENDING-REF'
  const today = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')

  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border-2 border-vn-green bg-vn-green-soft p-5 text-vn-green">
        <div className="flex items-start gap-3">
          <Icon name="check" size={32} />
          <h2 className="text-[26px] font-bold">
            {portalStatus.is_simulated_portal
              ? t('सैंडबॉक्स आवेदन दर्ज हुआ (डेमो)', 'Sandbox submission recorded (Simulated)')
              : t('आवेदन संदर्भ संख्या सहेजी गई', 'Official application reference saved')}
          </h2>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-2`}>
        <p className="text-[20px] font-bold text-vn-text">{t(schemeNameHi, schemeNameEn)}</p>
        <p className="text-[18px] text-vn-text">
          <strong>{t('संदर्भ संख्या:', 'Application reference:')}</strong> {appNo}
        </p>
        <p className="text-[18px] text-vn-text">
          <strong>{t('तारीख:', 'Date:')}</strong> {today}
        </p>
        <p className="text-[16px] text-vn-muted">
          {t(portalStatus.message_hi, portalStatus.message_en)}
        </p>
      </div>

      {onClearSession && (
        <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4 space-y-3">
          <p className="text-[16px] font-bold text-vn-text">
            {t(
              'आपका आवेदन इस सत्र में सहेजा गया है। अगले किसान को यह डेटा न दिखे, इसके लिए अभी लॉग आउट करें।',
              'Log out now so this farmer’s eligible schemes and applications are completely cleared before the next farmer starts.',
            )}
          </p>
          <button type="button" onClick={onClearSession} className={BTN_PRIMARY}>
            {t('लॉग आउट · नया किसान शुरू करें', 'Log out · Start new farmer session')}
          </button>
        </div>
      )}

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
