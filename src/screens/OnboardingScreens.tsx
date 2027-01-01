import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CONSENT_QA } from '../data/mockData'
import { sendPlatformLoginOtp, verifyPlatformLoginOtp } from '../lib/api'
import { supabase } from '../lib/supabase'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ErrorNotice,
  FixedBottomAction,
  Icon,
  INPUT_CLASS,
} from '../components/Layout'
import type { ErrorCode, Lang } from '../types'

export function LanguageScreen({
  lang,
  onSelect,
  onSpeak,
}: {
  lang: Lang
  onSelect: (l: Lang) => void
  onSpeak: (text: string, overrideLang?: Lang) => void
}) {
  return (
    <div className="space-y-6">
      <div className={`${CARD_CLASS} text-center`}>
        <div className="mx-auto mb-3 grid size-16 place-items-center rounded-[12px] bg-vn-green text-white">
          <Icon name="speaker" size={34} />
        </div>
        <h2 className="text-[28px] font-bold text-vn-text">VaniNyaya</h2>
        <p className="mt-2 text-[22px] font-bold text-vn-green">
          सरकारी योजना, आपकी भाषा में
        </p>
        <p className="mt-1 text-[16px] text-vn-muted">
          Government schemes, in your language
        </p>
      </div>

      <div className="space-y-4">
        <div className={`${CARD_CLASS} flex items-center justify-between gap-3`}>
          <button
            type="button"
            onClick={() => onSelect('hi')}
            className="flex min-h-[56px] flex-1 items-center justify-start gap-3 rounded-[12px] bg-vn-green px-5 py-3 text-[24px] font-bold text-white"
          >
            <span>हिंदी</span>
          </button>
          <button
            type="button"
            aria-label="हिंदी में सुनें"
            onClick={() => onSpeak('सरकारी योजना, आपकी भाषा में। हिंदी चुनने के लिए दबाएँ।', 'hi')}
            className="flex min-h-[56px] min-w-[56px] items-center justify-center gap-1.5 rounded-[12px] border-2 border-vn-green bg-white px-3 text-[16px] font-bold text-vn-green"
          >
            <Icon name="speaker" size={22} />
            <span>सुनें</span>
          </button>
        </div>

        <div className={`${CARD_CLASS} flex items-center justify-between gap-3`}>
          <button
            type="button"
            onClick={() => onSelect('en')}
            className="flex min-h-[56px] flex-1 items-center justify-start gap-3 rounded-[12px] border-2 border-vn-green bg-white px-5 py-3 text-[24px] font-bold text-vn-green"
          >
            <span>English</span>
          </button>
          <button
            type="button"
            aria-label="Listen in English"
            onClick={() => onSpeak('Government schemes in your language. Tap to choose English.', 'en')}
            className="flex min-h-[56px] min-w-[56px] items-center justify-center gap-1.5 rounded-[12px] border-2 border-vn-green bg-white px-3 text-[16px] font-bold text-vn-green"
          >
            <Icon name="speaker" size={22} />
            <span>Listen</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export function IntroScreen({
  lang,
  onDone,
  onSpeak,
}: {
  lang: Lang
  onDone: () => void
  onSpeak: (text: string) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const steps = [
    {
      num: 1,
      done: true,
      icon: 'check',
      hi: 'भाषा चुनें',
      en: 'Choose your language',
      descHi: 'आपने भाषा चुन ली है।',
      descEn: 'You have chosen your language.',
    },
    {
      num: 2,
      done: false,
      icon: 'mic',
      hi: 'माइक दबाकर बोलें या विकल्प चुनें',
      en: 'Tap the mic to speak, or tap options',
      descHi: 'पीला माइक दबाकर बोलें, या स्क्रीन के बटन दबाएँ।',
      descEn: 'Press the yellow mic to speak, or tap the buttons on screen.',
    },
    {
      num: 3,
      done: false,
      icon: 'speaker',
      hi: 'निर्देश सुनने के लिए स्पीकर दबाएँ',
      en: 'Tap the speaker to hear instructions',
      descHi: 'हर स्क्रीन पर ऊपर दाईं ओर "सुनें" बटन है।',
      descEn: 'Every screen has a "Listen" button at the top right.',
    },
  ]

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('ऐप कैसे इस्तेमाल करें', 'How to use this app')}
      </h2>

      <div className="space-y-3">
        {steps.map((s) => (
          <div
            key={s.num}
            className={`${CARD_CLASS} flex items-start gap-4 ${
              s.done ? 'border-vn-green bg-vn-green-soft' : ''
            }`}
          >
            <div
              className={`grid size-14 shrink-0 place-items-center rounded-[12px] ${
                s.done
                  ? 'bg-vn-green text-white'
                  : s.icon === 'mic'
                    ? 'bg-vn-marigold text-vn-text'
                    : 'bg-vn-bg text-vn-green border-2 border-vn-border'
              }`}
            >
              <Icon name={s.icon} size={28} />
            </div>
            <div className="flex-1">
              <p className="text-[20px] font-bold text-vn-text">
                {s.num}. {t(s.hi, s.en)}
              </p>
              <p className="mt-1 text-[16px] text-vn-muted">{t(s.descHi, s.descEn)}</p>
            </div>
            <button
              type="button"
              aria-label={t(`कदम ${s.num} सुनें`, `Listen to step ${s.num}`)}
              onClick={() => onSpeak(`${t(s.hi, s.en)}. ${t(s.descHi, s.descEn)}`)}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[12px] border-2 border-vn-border bg-white px-2 text-vn-green"
            >
              <Icon name="speaker" size={20} />
            </button>
          </div>
        ))}
      </div>

      <FixedBottomAction>
        <div className="space-y-3">
          <button type="button" onClick={onDone} className={BTN_PRIMARY}>
            {t('आगे बढ़ें', 'Continue')}
          </button>
          <button type="button" onClick={onDone} className={BTN_SECONDARY}>
            {t('छोड़ें', 'Skip')}
          </button>
        </div>
      </FixedBottomAction>
    </div>
  )
}

export type OtpProviderMode = 'textbee' | 'supabase' | 'email' | 'demo'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function MobileScreen({
  lang,
  initialPhone,
  initialEmail,
  isOffline,
  onSendOtp,
}: {
  lang: Lang
  initialPhone: string
  initialEmail?: string
  isOffline: boolean
  onSendOtp: (target: string, provider: OtpProviderMode) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [channel, setChannel] = useState<'email' | 'phone'>('phone')
  const [phone, setPhone] = useState(initialPhone)
  const [email, setEmail] = useState(initialEmail ?? '')
  const [errorMsg, setErrorMsg] = useState('')
  const [serviceErr, setServiceErr] = useState<ErrorCode | null>(null)
  const [busy, setBusy] = useState(false)

  const digits = phone.replace(/\D/g, '').slice(0, 10)
  const cleanEmail = email.trim().toLowerCase()
  const isValid = channel === 'phone' ? digits.length === 10 : EMAIL_RE.test(cleanEmail)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!isValid) {
      setErrorMsg(
        channel === 'phone'
          ? t('पूरा 10 अंकों का नंबर डालें', 'Enter a complete 10-digit number')
          : t('सही ईमेल पता डालें', 'Enter a valid email address'),
      )
      return
    }
    if (isOffline) {
      setServiceErr('offline')
      return
    }
    setErrorMsg('')
    setServiceErr(null)
    setBusy(true)
    try {
      if (channel === 'email') {
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { shouldCreateUser: true },
        })
        if (error) {
          setErrorMsg(error.message)
          setServiceErr('service_unavailable')
        } else {
          onSendOtp(cleanEmail, 'email')
        }
        return
      }

      // 1. Prefer real TextBee SMS gateway when configured on backend
      const textbeeRes = await sendPlatformLoginOtp(digits)
      if (textbeeRes.ok) {
        onSendOtp(digits, 'textbee')
        return
      }
      if (textbeeRes.configured) {
        setServiceErr('service_unavailable')
        return
      }

      // 2. Fallback to Supabase Phone Auth if configured
      const { error } = await supabase.auth.signInWithOtp({
        phone: `+91${digits}`,
      })
      if (error) {
        setServiceErr('service_unavailable')
      } else {
        onSendOtp(digits, 'supabase')
      }
    } catch {
      setServiceErr('service_unavailable')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className={CARD_CLASS}>
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setChannel('email')
              setErrorMsg('')
              setServiceErr(null)
            }}
            className={`min-h-[48px] rounded-[12px] border-2 px-3 py-2 text-[16px] font-bold ${
              channel === 'email'
                ? 'border-vn-green bg-vn-green text-white'
                : 'border-vn-border bg-vn-bg text-vn-text'
            }`}
          >
            {t('ईमेल OTP (असली)', 'Real Email OTP')}
          </button>
          <button
            type="button"
            onClick={() => {
              setChannel('phone')
              setErrorMsg('')
              setServiceErr(null)
            }}
            className={`min-h-[48px] rounded-[12px] border-2 px-3 py-2 text-[16px] font-bold ${
              channel === 'phone'
                ? 'border-vn-green bg-vn-green text-white'
                : 'border-vn-border bg-vn-bg text-vn-text'
            }`}
          >
            {t('मोबाइल नंबर', 'Mobile Number')}
          </button>
        </div>

        <h2 className="text-[28px] font-bold text-vn-text">
          {channel === 'email'
            ? t('अपना ईमेल पता डालें', 'Enter your email address')
            : t('अपना मोबाइल नंबर डालें', 'Enter your mobile number')}
        </h2>
        <p className="mt-2 text-[18px] text-vn-muted">
          {channel === 'email'
            ? t(
                'जाँच के लिए आपके ईमेल पर असली OTP कोड भेजा जाएगा।',
                'We will send a real 6-digit OTP code to your email inbox.',
              )
            : t(
                'जाँच के लिए आपके नंबर पर 6 अंकों का कोड आएगा।',
                'We will send a 6-digit code to your number.',
              )}
        </p>

        {channel === 'email' ? (
          <div className="mt-5">
            <label htmlFor="email-otp-input" className="block text-[18px] font-bold text-vn-text">
              {t('ईमेल पता', 'Email address')}
            </label>
            <input
              id="email-otp-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setErrorMsg('')
                setServiceErr(null)
              }}
              placeholder="name@example.com"
              className={`${INPUT_CLASS} mt-2`}
            />
          </div>
        ) : (
          <div className="mt-5">
            <label htmlFor="mobile-input" className="block text-[18px] font-bold text-vn-text">
              {t('10 अंकों का मोबाइल नंबर', '10-digit mobile number')}
            </label>
            <div className="mt-2 flex items-stretch gap-2">
              <span className="flex min-h-[56px] items-center rounded-[12px] border-2 border-vn-border bg-vn-bg px-4 text-[20px] font-bold text-vn-text">
                +91
              </span>
              <input
                id="mobile-input"
                type="text"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={digits}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                  setErrorMsg('')
                  setServiceErr(null)
                }}
                placeholder="9876543210"
                className={`${INPUT_CLASS} flex-1 tracking-wider`}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="mt-3 text-[18px] font-bold text-vn-red">
            {errorMsg}
          </p>
        )}
      </div>

      {serviceErr && (
        <ErrorNotice
          code={serviceErr}
          lang={lang}
          onRetry={() => setServiceErr(null)}
          secondaryLabel={t('नमूना OTP से आगे बढ़ें', 'Continue with demo OTP')}
          onSecondary={() => onSendOtp(digits || '9876543210', 'demo')}
        />
      )}

      <FixedBottomAction>
        <div className="space-y-2">
          <button
            type="submit"
            disabled={!isValid || busy}
            className={BTN_PRIMARY}
          >
            {busy ? t('भेज रहे हैं…', 'Sending…') : t('OTP भेजें', 'Send OTP')}
          </button>
          <button
            type="button"
            onClick={() => onSendOtp(digits || '9876543210', 'demo')}
            className={BTN_SECONDARY}
          >
            {t('त्वरित डेमो OTP (123456) से आगे बढ़ें', 'Quick Demo OTP (123456)')}
          </button>
        </div>
      </FixedBottomAction>
    </form>
  )
}

export function OtpScreen({
  lang,
  phone,
  email,
  provider,
  isOffline,
  onChangeNumber,
  onVerified,
}: {
  lang: Lang
  phone: string
  email?: string
  provider: OtpProviderMode
  isOffline: boolean
  onChangeNumber: () => void
  onVerified: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [otp, setOtp] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(30)
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (secondsLeft <= 0) return
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [secondsLeft])

  // WebOTP API progressive enhancement with AbortController
  useEffect(() => {
    if (!('OTPCredential' in window)) return
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac

    void (navigator.credentials as unknown as {
      get: (opts: unknown) => Promise<{ code?: string } | null>
    })
      .get({
        otp: { transport: ['sms'] },
        signal: ac.signal,
      })
      .then((cred) => {
        if (cred?.code) {
          setOtp(cred.code.replace(/\D/g, '').slice(0, 6))
          formRef.current?.requestSubmit()
        }
      })
      .catch(() => {
        // Expected on abort or unsupported
      })

    return () => {
      ac.abort()
    }
  }, [secondsLeft === 30])

  async function handleVerify(e: FormEvent) {
    e.preventDefault()
    abortRef.current?.abort()
    if (otp.length !== 6) {
      setErrorCode('otp_invalid')
      return
    }
    if (isOffline) {
      setErrorCode('offline')
      return
    }
    if (provider === 'demo') {
      if (otp === '000000') {
        setErrorCode('otp_invalid')
        return
      }
      onVerified()
      return
    }
    setBusy(true)
    setErrorCode(null)
    try {
      if (provider === 'textbee') {
        const res = await verifyPlatformLoginOtp(phone, otp)
        if (!res.ok) {
          setErrorCode('otp_invalid')
        } else {
          onVerified()
        }
      } else if (provider === 'email') {
        const { error } = await supabase.auth.verifyOtp({
          email: (email ?? '').trim().toLowerCase(),
          token: otp,
          type: 'email',
        })
        if (error) {
          setErrorCode('otp_invalid')
        } else {
          onVerified()
        }
      } else {
        const { error } = await supabase.auth.verifyOtp({
          phone: `+91${phone}`,
          token: otp,
          type: 'sms',
        })
        if (error) {
          setErrorCode('otp_invalid')
        } else {
          onVerified()
        }
      }
    } catch {
      setErrorCode('otp_invalid')
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    if (secondsLeft > 0) return
    setErrorCode(null)
    setOtp('')
    setSecondsLeft(30)
    if (provider === 'textbee' && !isOffline) {
      try {
        await sendPlatformLoginOtp(phone)
      } catch {
        // Handled cleanly
      }
    } else if (provider === 'email' && !isOffline && email) {
      try {
        await supabase.auth.signInWithOtp({
          email: email.trim().toLowerCase(),
          options: { shouldCreateUser: true },
        })
      } catch {
        // Handled cleanly
      }
    } else if (provider === 'supabase' && !isOffline) {
      try {
        await supabase.auth.signInWithOtp({ phone: `+91${phone}` })
      } catch {
        // Handled cleanly
      }
    }
  }

  return (
    <form ref={formRef} onSubmit={handleVerify} className="space-y-5">
      <div className={CARD_CLASS}>
        <h2 className="text-[28px] font-bold text-vn-text">
          {t('OTP डालें', 'Enter OTP')}
        </h2>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[18px] font-bold text-vn-text break-all">
            {provider === 'email' ? email : `+91 ${phone}`}
          </p>
          <button
            type="button"
            onClick={onChangeNumber}
            className="min-h-[48px] px-2 text-[18px] font-bold text-vn-green underline"
          >
            {provider === 'email'
              ? t('ईमेल बदलें', 'Change email')
              : t('नंबर बदलें', 'Change number')}
          </button>
        </div>

        {provider === 'email' && (
          <p className="mt-3 rounded-[12px] bg-vn-green-soft p-3 text-[16px] font-bold text-vn-green">
            {t(
              'अपने ईमेल इनबॉक्स (या स्पैम) में आया 6 अंकों का कोड डालें।',
              'Enter the 6-digit OTP code sent to your email inbox (check spam if needed).',
            )}
          </p>
        )}

        {provider === 'demo' && (
          <p className="mt-3 rounded-[12px] bg-vn-amber p-3 text-[16px] font-bold text-vn-text">
            {t(
              'नमूना मोड: कोई भी 6 अंक डालें (जैसे 123456)।',
              'Demo mode: enter any 6 digits (e.g. 123456).',
            )}
          </p>
        )}

        <div className="mt-5">
          <label htmlFor="otp-input" className="block text-[18px] font-bold text-vn-text">
            {t('6 अंकों का OTP', '6-digit OTP')}
          </label>
          <p id="otp-hint" className="mt-1 text-[16px] text-vn-muted">
            {t(
              'SMS में आया 6 अंकों का कोड लिखें या पेस्ट करें।',
              'Type or paste the 6-digit code from your SMS.',
            )}
          </p>

          {/* Single accessible input overlaid on 6 visual boxes */}
          <div className="relative mt-3">
            <div className="grid grid-cols-6 gap-2" aria-hidden="true">
              {Array.from({ length: 6 }, (_, idx) => {
                const char = otp[idx] ?? ''
                const active = idx === Math.min(otp.length, 5)
                return (
                  <div
                    key={idx}
                    className={`flex h-16 items-center justify-center rounded-[12px] border-2 text-[24px] font-bold ${
                      active
                        ? 'border-vn-green bg-vn-green-soft text-vn-text'
                        : 'border-vn-border bg-white text-vn-text'
                    }`}
                  >
                    {char}
                  </div>
                )
              })}
            </div>
            <input
              id="otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              aria-describedby="otp-hint"
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                setErrorCode(null)
              }}
              className="absolute inset-0 h-full w-full cursor-text opacity-0"
              required
            />
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={handleResend}
            className="min-h-[48px] text-[18px] font-bold text-vn-green underline disabled:text-vn-muted disabled:no-underline"
          >
            {secondsLeft > 0
              ? t(
                  `OTP दोबारा भेजें (${secondsLeft} सेकंड)`,
                  `Resend OTP (${secondsLeft}s)`,
                )
              : t('OTP दोबारा भेजें', 'Resend OTP')}
          </button>
        </div>
      </div>

      {errorCode && (
        <ErrorNotice
          code={errorCode}
          lang={lang}
          onRetry={() => setErrorCode(null)}
        />
      )}

      <FixedBottomAction>
        <button
          type="submit"
          disabled={otp.length !== 6 || busy}
          className={BTN_PRIMARY}
        >
          {busy ? t('जाँच रहे हैं…', 'Checking…') : t('पुष्टि करें', 'Verify')}
        </button>
      </FixedBottomAction>
    </form>
  )
}

export function ConsentScreen({
  lang,
  onAgree,
  onDecline,
  onSpeak,
}: {
  lang: Lang
  onAgree: () => void
  onDecline: () => void
  onSpeak: (text: string) => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [showFull, setShowFull] = useState(false)

  const shortRows = [
    {
      icon: 'shield',
      hi: 'आपकी जानकारी सुरक्षित रहती है। जब चाहें सेटिंग से हटा सकते हैं।',
      en: 'Your details stay safe. You can delete them anytime from Settings.',
    },
    {
      icon: 'mic',
      hi: 'आवाज़ कहीं सहेजी नहीं जाती। सिर्फ़ आपकी बात लिखने के लिए उपयोग होती है।',
      en: 'Voice recordings are not stored. They are only turned into text.',
    },
    {
      icon: 'doc',
      hi: 'कागज़ पढ़ने के बाद फ़ोटो हटा दी जाती है। सिर्फ़ पक्की जानकारी बचती है।',
      en: 'Document photos are deleted after reading. Only confirmed details stay.',
    },
  ]

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('आपकी अनुमति और गोपनीयता', 'Your consent and privacy')}
      </h2>

      <div className="space-y-3">
        {shortRows.map((row, i) => (
          <div key={i} className={`${CARD_CLASS} flex items-start gap-3`}>
            <span className="mt-1 text-vn-green">
              <Icon name={row.icon} size={24} />
            </span>
            <p className="flex-1 text-[18px] text-vn-text">{t(row.hi, row.en)}</p>
            <button
              type="button"
              aria-label={t('सुनें', 'Listen')}
              onClick={() => onSpeak(t(row.hi, row.en))}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[12px] border-2 border-vn-border bg-white text-vn-green"
            >
              <Icon name="speaker" size={20} />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        aria-expanded={showFull}
        onClick={() => setShowFull((v) => !v)}
        className={BTN_SECONDARY}
      >
        {showFull
          ? t('पूरी जानकारी बंद करें', 'Hide full details')
          : t('पूरी जानकारी', 'Full details')}
      </button>

      {showFull && (
        <div className={`${CARD_CLASS} space-y-4`}>
          {CONSENT_QA.map((qa, idx) => (
            <div key={idx} className="border-b border-vn-border pb-3 last:border-none last:pb-0">
              <p className="text-[18px] font-bold text-vn-text">{t(qa.qHi, qa.qEn)}</p>
              <p className="mt-1 text-[16px] text-vn-muted">{t(qa.aHi, qa.aEn)}</p>
            </div>
          ))}
        </div>
      )}

      <FixedBottomAction>
        <div className="space-y-3">
          <button type="button" onClick={onAgree} className={BTN_PRIMARY}>
            {t('हाँ, मैं सहमत हूँ', 'Yes, I agree')}
          </button>
          <button type="button" onClick={onDecline} className={BTN_SECONDARY}>
            {t('नहीं', 'No')}
          </button>
        </div>
      </FixedBottomAction>
    </div>
  )
}
