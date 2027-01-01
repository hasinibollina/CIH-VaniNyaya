import { useEffect, useRef, useState } from 'react'
import { LOCATION_TREE } from '../data/mockData'
import { createSpeechRecognizer } from '../lib/speech'
import type { SpeechRecognizer } from '../lib/speech'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_CLASS,
  ConfirmModal,
  ErrorNotice,
  FixedBottomAction,
  INPUT_CLASS,
  SearchableSelect,
  VoiceFieldButton,
} from '../components/Layout'
import type { ErrorCode, FarmerProfile, LandOwnership, Lang } from '../types'

export function RegistrationScreen({
  lang,
  step,
  farmer,
  mobile = '',
  onChangeMobile,
  onChangeFarmer,
  onStepChange,
  onComplete,
  onNonFarmer,
}: {
  lang: Lang
  step: 1 | 2 | 3 | 4
  farmer: FarmerProfile
  mobile?: string
  onChangeMobile?: (mobile: string) => void
  onChangeFarmer: (next: FarmerProfile) => void
  onStepChange: (nextStep: 1 | 2 | 3 | 4) => void
  onComplete: () => void
  onNonFarmer: () => void
}) {
  const t = (hi: string, en: string) => (lang === 'hi' ? hi : en)
  const [listeningField, setListeningField] = useState<string | null>(null)
  const [voiceError, setVoiceError] = useState<ErrorCode | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const recRef = useRef<SpeechRecognizer | null>(null)

  useEffect(() => {
    return () => {
      recRef.current?.abort()
      recRef.current = null
    }
  }, [])

  function toggleVoice(fieldName: string, onValue: (val: string) => void) {
    setVoiceError(null)
    if (listeningField === fieldName) {
      recRef.current?.abort()
      recRef.current = null
      setListeningField(null)
      return
    }
    recRef.current?.abort()
    recRef.current = null
    const rec = createSpeechRecognizer(
      lang,
      (text) => onValue(text),
      (err) => {
        setVoiceError(err)
        setListeningField(null)
      },
      () => setListeningField(null),
      { interimResults: false },
    )
    if (rec) {
      recRef.current = rec
      try {
        setListeningField(fieldName)
        rec.start()
      } catch {
        setListeningField(null)
        setVoiceError('mic_denied')
      }
    }
  }

  const states = Object.keys(LOCATION_TREE)
  const districts = farmer.state && LOCATION_TREE[farmer.state]
    ? Object.keys(LOCATION_TREE[farmer.state])
    : []
  const tehsils =
    farmer.state && farmer.district && LOCATION_TREE[farmer.state]?.[farmer.district]
      ? Object.keys(LOCATION_TREE[farmer.state][farmer.district])
      : []
  const villages =
    farmer.state &&
    farmer.district &&
    farmer.tehsil &&
    LOCATION_TREE[farmer.state]?.[farmer.district]?.[farmer.tehsil]
      ? LOCATION_TREE[farmer.state][farmer.district][farmer.tehsil]
      : []

  const ownershipOptions: Array<{ key: LandOwnership; hi: string; en: string }> = [
    { key: 'own', hi: 'अपने नाम', en: 'In my own name' },
    { key: 'joint', hi: 'साझा', en: 'Joint ownership' },
    { key: 'family', hi: 'परिवार के नाम', en: 'In family’s name' },
    { key: 'lease', hi: 'किराये या बटाई', en: 'Rented / Sharecropping' },
    { key: 'none', hi: 'ज़मीन नहीं', en: 'No land' },
    { key: 'unknown', hi: 'पता नहीं', en: 'Not sure' },
  ]

  const selectedOwnerLabel = ownershipOptions.find((o) => o.key === farmer.ownership)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-[12px] border-2 border-vn-border bg-white px-4 py-3">
        <span className="text-[18px] font-bold text-vn-green">
          {t(`कदम ${step} / 4`, `Step ${step} / 4`)}
        </span>
        <button
          type="button"
          onClick={onNonFarmer}
          className="min-h-[48px] px-2 text-[16px] font-bold text-vn-green underline"
        >
          {t('मैं किसान नहीं हूँ', 'I am not a farmer')}
        </button>
      </div>

      {voiceError && (
        <ErrorNotice
          code={voiceError}
          lang={lang}
          onRetry={() => setVoiceError(null)}
        />
      )}

      {step === 1 && (
        <div className={`${CARD_CLASS} space-y-5`}>
          <h2 className="text-[28px] font-bold text-vn-text">
            {t('1. आप', '1. About you')}
          </h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="reg-name" className="text-[18px] font-bold text-vn-text">
                {t('पूरा नाम *', 'Full name *')}
              </label>
              <VoiceFieldButton
                listening={listeningField === 'name'}
                onToggle={() =>
                  toggleVoice('name', (val) =>
                    onChangeFarmer({ ...farmer, fullName: val }),
                  )
                }
                lang={lang}
              />
            </div>
            <input
              id="reg-name"
              type="text"
              required
              value={farmer.fullName}
              onChange={(e) =>
                onChangeFarmer({ ...farmer, fullName: e.target.value })
              }
              placeholder={t('जैसे: आशा पटेल', 'e.g. Asha Patel')}
              className={INPUT_CLASS}
            />
          </div>

          {onChangeMobile && (
            <div className="space-y-2">
              <label htmlFor="reg-mobile" className="text-[18px] font-bold text-vn-text">
                {t('मोबाइल नंबर (OTP व ट्रैकिंग के लिए)', 'Mobile number (for OTP & tracking)')}
              </label>
              <input
                id="reg-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={mobile}
                onChange={(e) =>
                  onChangeMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="9876543210"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div className="rounded-[12px] bg-vn-bg p-4 border border-vn-border">
            <p className="text-[16px] text-vn-muted">{t('चुनी हुई भाषा', 'Preferred language')}</p>
            <p className="mt-1 text-[20px] font-bold text-vn-text">
              {lang === 'hi' ? 'हिंदी' : 'English'}
            </p>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className={`${CARD_CLASS} space-y-4`}>
          <h2 className="text-[28px] font-bold text-vn-text">
            {t('2. पता', '2. Address')}
          </h2>

          <SearchableSelect
            label={t('राज्य', 'State')}
            options={states}
            value={farmer.state}
            onChange={(val) =>
              onChangeFarmer({
                ...farmer,
                state: val,
                district: '',
                tehsil: '',
                village: '',
                villageNotListed: false,
              })
            }
            lang={lang}
          />

          <SearchableSelect
            label={t('ज़िला', 'District')}
            options={districts}
            value={farmer.district}
            disabled={!farmer.state}
            onChange={(val) =>
              onChangeFarmer({
                ...farmer,
                district: val,
                tehsil: '',
                village: '',
                villageNotListed: false,
              })
            }
            lang={lang}
          />

          <SearchableSelect
            label={t('तहसील / ब्लॉक', 'Tehsil / Block')}
            options={tehsils}
            value={farmer.tehsil}
            disabled={!farmer.district}
            onChange={(val) =>
              onChangeFarmer({
                ...farmer,
                tehsil: val,
                village: '',
                villageNotListed: false,
              })
            }
            lang={lang}
          />

          <SearchableSelect
            label={t('गाँव', 'Village')}
            options={villages}
            value={farmer.villageNotListed ? '' : farmer.village}
            disabled={!farmer.tehsil}
            notListedLabel={t('सूची में नहीं है', 'Not in the list')}
            onNotListed={() =>
              onChangeFarmer({ ...farmer, villageNotListed: true, village: '' })
            }
            onChange={(val) =>
              onChangeFarmer({ ...farmer, village: val, villageNotListed: false })
            }
            lang={lang}
          />

          {farmer.villageNotListed && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="custom-village" className="text-[18px] font-bold">
                  {t('अपने गाँव का नाम लिखें', 'Enter your village name')}
                </label>
                <VoiceFieldButton
                  listening={listeningField === 'village'}
                  onToggle={() =>
                    toggleVoice('village', (val) =>
                      onChangeFarmer({ ...farmer, village: val }),
                    )
                  }
                  lang={lang}
                />
              </div>
              <input
                id="custom-village"
                type="text"
                value={farmer.village}
                onChange={(e) =>
                  onChangeFarmer({ ...farmer, village: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="reg-pin" className="block text-[18px] font-bold text-vn-text">
              {t('पिनकोड (ज़रूरी नहीं)', 'Pincode (optional)')}
            </label>
            <input
              id="reg-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={farmer.pincode}
              onChange={(e) =>
                onChangeFarmer({
                  ...farmer,
                  pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                })
              }
              placeholder="466116"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className={`${CARD_CLASS} space-y-5`}>
          <h2 className="text-[28px] font-bold text-vn-text">
            {t('3. ज़मीन', '3. Land')}
          </h2>

          <div className="space-y-2">
            <p className="text-[18px] font-bold text-vn-text">
              {t('ज़मीन किसके नाम है?', 'Who owns the land?')}
            </p>
            <div className="grid gap-3">
              {ownershipOptions.map((opt) => {
                const active = farmer.ownership === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChangeFarmer({ ...farmer, ownership: opt.key })
                    }
                    className={`flex min-h-[56px] w-full items-center justify-between rounded-[12px] border-2 px-4 py-3 text-left text-[20px] font-bold ${
                      active
                        ? 'border-vn-green bg-vn-green-soft text-vn-green'
                        : 'border-vn-border bg-white text-vn-text'
                    }`}
                  >
                    <span>{t(opt.hi, opt.en)}</span>
                    {active && <span>✓</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-area" className="block text-[18px] font-bold text-vn-text">
                {t('रकबा (ज़रूरी नहीं)', 'Area (optional)')}
              </label>
              <input
                id="reg-area"
                type="text"
                inputMode="decimal"
                value={farmer.area}
                onChange={(e) =>
                  onChangeFarmer({ ...farmer, area: e.target.value })
                }
                placeholder="1.5"
                className={`${INPUT_CLASS} mt-2`}
              />
            </div>
            <div>
              <label htmlFor="reg-unit" className="block text-[18px] font-bold text-vn-text">
                {t('इकाई', 'Unit')}
              </label>
              <select
                id="reg-unit"
                value={farmer.unit}
                onChange={(e) =>
                  onChangeFarmer({
                    ...farmer,
                    unit: e.target.value as 'hectare' | 'acre' | 'bigha',
                  })
                }
                className={`${INPUT_CLASS} mt-2`}
              >
                <option value="hectare">{t('हेक्टेयर', 'Hectare')}</option>
                <option value="acre">{t('एकड़', 'Acre')}</option>
                <option value="bigha">{t('बीघा', 'Bigha')}</option>
              </select>
            </div>
          </div>

          <p className="rounded-[12px] bg-vn-bg p-3 text-[16px] text-vn-muted border border-vn-border">
            {t(
              'खसरा नंबर बाद में आपके कागज़ से पढ़ा जाएगा।',
              'Khasra number will be read later from your document.',
            )}
          </p>
        </div>
      )}

      {step === 4 && (
        <div className={`${CARD_CLASS} space-y-4`}>
          <h2 className="text-[28px] font-bold text-vn-text">
            {t('4. जाँचें', '4. Review')}
          </h2>

          {[
            {
              label: t('नाम', 'Name'),
              value: farmer.fullName || t('नहीं लिखा', 'Not entered'),
              goto: 1 as const,
            },
            {
              label: t('पता', 'Address'),
              value:
                [farmer.village, farmer.tehsil, farmer.district, farmer.state]
                  .filter(Boolean)
                  .join(', ') || t('नहीं चुना', 'Not selected'),
              goto: 2 as const,
            },
            {
              label: t('ज़मीन', 'Land'),
              value: selectedOwnerLabel
                ? `${t(selectedOwnerLabel.hi, selectedOwnerLabel.en)}${
                    farmer.area ? ` · ${farmer.area} ${farmer.unit}` : ''
                  }`
                : t('नहीं चुना', 'Not selected'),
              goto: 3 as const,
            },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-3 border-b border-vn-border pb-3 last:border-none last:pb-0"
            >
              <div>
                <p className="text-[16px] text-vn-muted">{row.label}</p>
                <p className="text-[20px] font-bold text-vn-text">{row.value}</p>
              </div>
              <button
                type="button"
                onClick={() => onStepChange(row.goto)}
                className="min-h-[48px] shrink-0 rounded-[12px] border-2 border-vn-green px-3 text-[16px] font-bold text-vn-green"
              >
                {t('बदलें', 'Change')}
              </button>
            </div>
          ))}
        </div>
      )}

      <FixedBottomAction>
        <div className="space-y-3">
          {step < 4 ? (
            <button
              type="button"
              disabled={step === 1 && !farmer.fullName.trim()}
              onClick={() => onStepChange((step + 1) as 1 | 2 | 3 | 4)}
              className={BTN_PRIMARY}
            >
              {t('अगला', 'Next')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className={BTN_PRIMARY}
            >
              {t('जमा करें', 'Submit')}
            </button>
          )}
          {step > 1 && (
            <button
              type="button"
              onClick={() => onStepChange((step - 1) as 1 | 2 | 3 | 4)}
              className={BTN_SECONDARY}
            >
              {t('पिछला कदम', 'Previous step')}
            </button>
          )}
        </div>
      </FixedBottomAction>

      <ConfirmModal
        open={confirmOpen}
        title={t('जानकारी पक्की करें?', 'Confirm registration?')}
        message={t(
          'क्या आप यह जानकारी सहेजकर आगे बढ़ना चाहते हैं?',
          'Save these details and continue to Home?',
        )}
        confirmLabel={t('हाँ, जमा करें', 'Yes, save')}
        cancelLabel={t('जाँचें', 'Review')}
        onConfirm={() => {
          setConfirmOpen(false)
          onComplete()
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
