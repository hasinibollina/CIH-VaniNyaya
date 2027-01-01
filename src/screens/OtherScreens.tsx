import { useState } from 'react'
import { CSC_CENTERS, LOCATION_TREE, SCHEMES } from '../data/mockData'
import {
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ConfirmModal,
  Icon,
  SearchableSelect,
} from '../components/Layout'
import type {
  ApplicationRecord,
  Lang,
  ScreenId,
  SpeakingSpeed,
  TextSize,
} from '../types'

export function MyApplicationsScreen({
  lang,
  applications,
  onContinue,
  onStartVoice,
  onEndSession,
}: {
  lang: Lang
  applications: ApplicationRecord[]
  onContinue: (app: ApplicationRecord) => void
  onStartVoice: () => void
  onEndSession?: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)

  if (applications.length === 0) {
    return (
      <div className={`${CARD_CLASS} space-y-5 py-8 text-center`}>
        <div className="mx-auto grid size-16 place-items-center rounded-[12px] bg-vn-bg text-vn-muted">
          <Icon name="apps" size={34} />
        </div>
        <h2 className="text-[24px] font-bold text-vn-text">
          {t('अभी कोई आवेदन नहीं', 'No applications yet')}
        </h2>
        <button type="button" onClick={onStartVoice} className={BTN_PRIMARY}>
          <Icon name="mic" size={22} />
          <span>{t('बोलकर शुरू करें', 'Start by speaking')}</span>
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-[28px] font-bold text-vn-text">
        {t('मेरे आवेदन', 'My applications')}
      </h2>

      {applications.map((app) => {
        const scheme = SCHEMES.find((s) => s.id === app.schemeId)
        const statusCfg =
          app.status === 'submitted'
            ? {
                icon: 'check',
                cls: 'border-vn-green bg-vn-green-soft text-vn-green',
                hi: 'जमा किया',
                en: 'Submitted',
              }
            : app.status === 'needs_help'
              ? {
                  icon: 'warn',
                  cls: 'border-vn-amber-border bg-vn-amber text-vn-text',
                  hi: 'मदद चाहिए',
                  en: 'Needs help',
                }
              : {
                  icon: 'doc',
                  cls: 'border-vn-border bg-vn-bg text-vn-text',
                  hi: 'अधूरा',
                  en: 'Incomplete',
                }

        return (
          <article key={app.id} className={`${CARD_CLASS} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1 text-[16px] font-bold ${statusCfg.cls}`}
              >
                <Icon name={statusCfg.icon} size={18} />
                <span>{t(statusCfg.hi, statusCfg.en)}</span>
              </span>
              <span className="text-[16px] text-vn-muted">{app.date}</span>
            </div>

            <h3 className="text-[22px] font-bold text-vn-text">
              {scheme ? t(scheme.nameHi, scheme.nameEn) : app.schemeId}
            </h3>

            <p className="text-[16px] text-vn-muted">
              {t(app.detailsSummaryHi, app.detailsSummaryEn)}
            </p>

            {app.applicationNumber && (
              <p className="text-[16px] font-bold text-vn-text">
                {t('नंबर:', 'No.:')} {app.applicationNumber}
              </p>
            )}

            <button
              type="button"
              onClick={() => onContinue(app)}
              className={BTN_PRIMARY}
            >
              {t('आगे बढ़ें', 'Continue')}
            </button>
          </article>
        )
      })}

      {onEndSession && (
        <div className="rounded-[12px] border-2 border-vn-amber-border bg-vn-amber p-4 space-y-3">
          <p className="text-[15px] font-bold text-vn-text">
            {t(
              'काम पूरा हो गया? दूसरे किसान के लिए यह सत्र लॉग आउट करके साफ़ करें।',
              'Done reviewing? Log out so the next farmer starts a fresh, private session.',
            )}
          </p>
          <button type="button" onClick={onEndSession} className={BTN_PRIMARY}>
            {t('लॉग आउट · नया किसान शुरू करें', 'Log out · Start new farmer session')}
          </button>
        </div>
      )}
    </div>
  )
}

export function HelpCscScreen({
  lang,
  hasUnfinished,
  selectedSchemeId,
  onResumeUnfinished,
  onReplayIntro,
  onOpenSettings,
}: {
  lang: Lang
  hasUnfinished: boolean
  selectedSchemeId: string
  onResumeUnfinished: () => void
  onReplayIntro: () => void
  onOpenSettings: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [district, setDistrict] = useState('सीहोर (Sehore)')
  const [tehsil, setTehsil] = useState('')
  const [locNotice, setLocNotice] = useState('')

  const mpDistricts = Object.keys(LOCATION_TREE['मध्य प्रदेश (Madhya Pradesh)'])
  const tehsils = district
    ? Object.keys(LOCATION_TREE['मध्य प्रदेश (Madhya Pradesh)']?.[district] ?? {})
    : []

  const matchedCenters = CSC_CENTERS.filter(
    (c) => (!district || c.district === district) && (!tehsil || c.tehsil === tehsil),
  )
  const displayCenters = matchedCenters.length > 0 ? matchedCenters : CSC_CENTERS

  const scheme = SCHEMES.find((s) => s.id === selectedSchemeId) ?? SCHEMES[0]

  function requestLocation() {
    if (!('geolocation' in navigator)) {
      setLocNotice(
        t(
          'स्थान की सेवा उपलब्ध नहीं है। नीचे ज़िला और तहसील चुनें।',
          'Location is unavailable. Choose district and tehsil below.',
        ),
      )
      return
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setDistrict('सीहोर (Sehore)')
        setTehsil('आष्टा (Ashta)')
        setLocNotice(
          t(
            'आपका क्षेत्र मिल गया: आष्टा, सीहोर।',
            'Area found: Ashta, Sehore.',
          ),
        )
      },
      () => {
        setLocNotice(
          t(
            'स्थान की अनुमति नहीं मिली। नीचे ज़िला और तहसील चुनें।',
            'Location permission denied. Choose district and tehsil below.',
          ),
        )
      },
    )
  }

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[26px] font-bold text-vn-text">
          {t('मदद के लिए कॉल करें', 'Call for help')}
        </h2>
        <p className="text-[16px] text-vn-muted">
          {t(
            'भारत सरकार और मध्य प्रदेश के आधिकारिक टोल-फ्री किसान हेल्पलाइन नंबर:',
            'Official toll-free Government of India & Madhya Pradesh farmer helplines:',
          )}
        </p>
        <a href="tel:18001801551" className={BTN_PRIMARY}>
          <Icon name="phone" size={22} />
          <span>1800-180-1551 · {t('किसान कॉल सेंटर (टोल-फ्री)', 'Kisan Call Centre (Toll-Free)')}</span>
        </a>
        <div className="grid gap-2 sm:grid-cols-2">
          <a href="tel:155261" className={BTN_SECONDARY}>
            <Icon name="phone" size={20} />
            <span>155261 · {t('पीएम-किसान', 'PM-KISAN')}</span>
          </a>
          <a href="tel:181" className={BTN_SECONDARY}>
            <Icon name="phone" size={20} />
            <span>181 · {t('म.प्र. सीएम हेल्पलाइन', 'MP CM Helpline')}</span>
          </a>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-4`}>
        <h2 className="text-[24px] font-bold text-vn-text">
          {t('पास का CSC केंद्र', 'Nearby CSC centre')}
        </h2>

        <button type="button" onClick={requestLocation} className={BTN_SECONDARY}>
          <Icon name="location" size={22} />
          <span>{t('मेरा स्थान खोजें', 'Find my location')}</span>
        </button>

        {locNotice && (
          <p role="status" className="rounded-[8px] bg-vn-amber p-3 text-[16px] font-bold text-vn-text">
            {locNotice}
          </p>
        )}

        <SearchableSelect
          label={t('ज़िला चुनें', 'Choose district')}
          options={mpDistricts}
          value={district}
          onChange={(d) => {
            setDistrict(d)
            setTehsil('')
          }}
          lang={lang}
        />

        <SearchableSelect
          label={t('तहसील चुनें', 'Choose tehsil')}
          options={tehsils}
          value={tehsil}
          disabled={!district}
          onChange={setTehsil}
          lang={lang}
        />

        <div className="space-y-3 pt-2">
          {displayCenters.map((c) => (
            <div
              key={c.id}
              className="rounded-[12px] border-2 border-vn-border bg-vn-bg p-4 space-y-1.5"
            >
              <p className="text-[20px] font-bold text-vn-text">
                {t(c.nameHi, c.nameEn)}
              </p>
              <p className="text-[16px] text-vn-text">{t(c.addressHi, c.addressEn)}</p>
              <p className="text-[16px] font-bold text-vn-green">{c.phone}</p>
              <p className="text-[16px] text-vn-muted">{t(c.hoursHi, c.hoursEn)}</p>
            </div>
          ))}
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h3 className="text-[22px] font-bold text-vn-text">
          {t('केंद्र पर क्या साथ ले जाएँ', 'Documents to carry')}
        </h3>
        <ul className="list-disc space-y-1.5 pl-6 text-[18px] text-vn-text">
          <li>{t('खसरा और B-1 (खतौनी) की कॉपी', 'Copy of Khasra and B-1 (Khatauni)')}</li>
          <li>{t('आधार कार्ड और बैंक पासबुक', 'Aadhaar card and bank passbook')}</li>
          <li>{t('चालू मोबाइल नंबर', 'Active mobile phone')}</li>
        </ul>
        <div className="rounded-[12px] bg-vn-amber p-3 text-[16px] text-vn-text">
          <strong>{t('ऑपरेटर को दिखाने के लिए:', 'To show the operator:')}</strong>{' '}
          {t(
            `${scheme.nameHi} की पात्रता और दस्तावेज़ जाँचने में मदद चाहिए।`,
            `Need help verifying eligibility and documents for ${scheme.nameEn}.`,
          )}
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h3 className="text-[22px] font-bold text-vn-text">
          {t('इस प्रीव्यू के बारे में', 'About this preview')}
        </h3>
        <div className="space-y-2">
          {[
            {
              qHi: 'क्या मेरी जानकारी सुरक्षित रहती है?',
              qEn: 'Are my details saved?',
              aHi: 'आपकी अनुमति के बिना कोई दस्तावेज़ साझा नहीं होता। स्थानीय ड्राफ्ट आपके ब्राउज़र में और तैयार किए गए आवेदन डेटाबेस में सुरक्षित रहते हैं। कच्चे दस्तावेज़ फोटो सहेजे नहीं जाते।',
              aEn: 'Nothing is submitted without your explicit confirmation. Local session drafts stay in your browser and prepared scheme applications are stored in the project database; raw document images are not permanently saved.',
            },
            {
              qHi: 'क्या यह सरकारी अंतिम निर्णय है?',
              qEn: 'Is this an official decision?',
              aHi: 'नहीं। यह नियम-आधारित पात्रता अनुमान है। अंतिम स्वीकृति केवल संबंधित सरकारी पोर्टल और सत्यापित भूमि अभिलेखों के आधार पर अधिकारी ही देते हैं।',
              aEn: 'No. This is a rule-based eligibility check to guide you. Official approval is always granted only by the government portal after verifying official records and OTP.',
            },
            {
              qHi: 'पायलट संस्करण में आगे क्या जुड़ा है?',
              qEn: 'What is planned for the pilot?',
              aHi: 'टीममेट के लाइव PaddleOCR सेवा, ईमेल SMTP OTP और मध्य प्रदेश के अतिरिक्त जिलों व CSC सहायता का पूर्ण एकीकरण।',
              aEn: 'Full integration with live PaddleOCR document scanning, production SMTP email OTP, and expanded district-level CSC assistance across Madhya Pradesh.',
            },
          ].map((faq) => (
            <details
              key={faq.qEn}
              className="rounded-[12px] border border-vn-border bg-vn-bg px-4 py-3"
            >
              <summary className="cursor-pointer text-[17px] font-bold text-vn-text">
                {t(faq.qHi, faq.qEn)}
              </summary>
              <p className="mt-2 text-[15px] leading-relaxed text-vn-muted">
                {t(faq.aHi, faq.aEn)}
              </p>
            </details>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {hasUnfinished && (
          <button type="button" onClick={onResumeUnfinished} className={BTN_PRIMARY}>
            {t('अधूरा आवेदन जारी रखें', 'Continue unfinished application')}
          </button>
        )}
        <button type="button" onClick={onReplayIntro} className={BTN_SECONDARY}>
          {t('परिचय फिर देखें', 'Watch introduction again')}
        </button>
        <button type="button" onClick={onOpenSettings} className={BTN_SECONDARY}>
          <Icon name="settings" size={22} />
          <span>{t('सेटिंग', 'Settings')}</span>
        </button>
      </div>
    </div>
  )
}

export function SettingsScreen({
  lang,
  speakingSpeed,
  textSize,
  onChangeLang,
  onChangeSpeed,
  onChangeTextSize,
  onDeleteData,
  onSignOut,
}: {
  lang: Lang
  speakingSpeed: SpeakingSpeed
  textSize: TextSize
  onChangeLang: (l: Lang) => void
  onChangeSpeed: (s: SpeakingSpeed) => void
  onChangeTextSize: (ts: TextSize) => void
  onDeleteData: () => void
  onSignOut: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [confirmMode, setConfirmMode] = useState<'delete' | 'signout' | null>(null)

  return (
    <div className="space-y-4">
      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[22px] font-bold text-vn-text">{t('भाषा', 'Language')}</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChangeLang('hi')}
            className={lang === 'hi' ? BTN_PRIMARY : BTN_SECONDARY}
          >
            हिंदी
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={lang === 'en' ? BTN_PRIMARY : BTN_SECONDARY}
          >
            English
          </button>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[22px] font-bold text-vn-text">
          {t('बोलने की गति', 'Speaking speed')}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChangeSpeed('slow')}
            className={speakingSpeed === 'slow' ? BTN_PRIMARY : BTN_SECONDARY}
          >
            {t('धीरे', 'Slow')}
          </button>
          <button
            type="button"
            onClick={() => onChangeSpeed('normal')}
            className={speakingSpeed === 'normal' ? BTN_PRIMARY : BTN_SECONDARY}
          >
            {t('सामान्य', 'Normal')}
          </button>
        </div>
      </div>

      <div className={`${CARD_CLASS} space-y-3`}>
        <h2 className="text-[22px] font-bold text-vn-text">
          {t('अक्षरों का आकार', 'Text size')}
        </h2>
        <div className="grid gap-3">
          {(
            [
              ['normal', 'सामान्य', 'Normal'],
              ['large', 'बड़ा', 'Large'],
              ['xlarge', 'बहुत बड़ा', 'Extra large'],
            ] as const
          ).map(([val, hi, en]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangeTextSize(val)}
              className={textSize === val ? BTN_PRIMARY : BTN_SECONDARY}
            >
              {t(hi, en)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 pt-2">
        <button
          type="button"
          onClick={() => setConfirmMode('delete')}
          className={BTN_DANGER}
        >
          {t('मेरा डेटा मिटाएँ', 'Delete my data')}
        </button>
        <button
          type="button"
          onClick={() => setConfirmMode('signout')}
          className={BTN_SECONDARY}
        >
          {t('साइन आउट करें', 'Sign out')}
        </button>
      </div>

      <ConfirmModal
        open={confirmMode !== null}
        danger={confirmMode === 'delete'}
        title={
          confirmMode === 'delete'
            ? t('सारा डेटा मिटाएँ?', 'Delete all your data?')
            : t('साइन आउट करें?', 'Sign out?')
        }
        message={
          confirmMode === 'delete'
            ? t(
                'इस फ़ोन से आपकी भरी जानकारी और अधूरे आवेदन हट जाएँगे।',
                'This will erase your saved details and drafts from this phone.',
              )
            : t(
                'साइन आउट करने से इस फ़ोन पर बचा हुआ मसौदा भी हट जाएगा।',
                'Signing out will also clear your saved draft on this phone.',
              )
        }
        confirmLabel={
          confirmMode === 'delete'
            ? t('हाँ, मिटाएँ', 'Yes, delete')
            : t('हाँ, साइन आउट करें', 'Yes, sign out')
        }
        cancelLabel={t('रुकें', 'Cancel')}
        onConfirm={() => {
          const mode = confirmMode
          setConfirmMode(null)
          if (mode === 'delete') onDeleteData()
          else onSignOut()
        }}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  )
}
