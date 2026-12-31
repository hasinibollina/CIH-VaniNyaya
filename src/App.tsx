import { useCallback, useEffect, useState } from 'react'
import { createInitialDraft, SAMPLE_OCR_EXTRACTION, SCHEMES } from './data/mockData'
import {
  evaluateAllSchemes,
  extractDocumentViaOcrApi,
  fetchRegisteredProfiles,
  fetchSchemeCatalog,
  saveRegisteredProfile,
} from './lib/api'
import { clearDraft, loadDraft, saveDraft } from './lib/db'
import { speakText, stopSpeaking } from './lib/speech'
import { supabase } from './lib/supabase'
import {
  BottomBar,
  LoadingCard,
  OfflineBanner,
  TaskStepStrip,
  TopBar,
} from './components/Layout'
import LockScreenCover from './components/LockScreenCover'
import {
  ConsentScreen,
  IntroScreen,
  LanguageScreen,
  MobileScreen,
  OtpScreen,
} from './screens/OnboardingScreens'
import type { OtpProviderMode } from './screens/OnboardingScreens'
import { RegistrationScreen } from './screens/RegistrationScreen'
import {
  HomeScreen,
  ListeningScreen,
  NotSupportedScreen,
  SchemesScreen,
} from './screens/HomeAndSchemes'
import {
  AddDocumentScreen,
  ChooseDocumentScreen,
  ConfirmDetailsScreen,
  MissingInfoScreen,
  PreviewScreen,
  UploadReadingScreen,
} from './screens/DocumentsFlow'
import {
  CheckingScreen,
  EligibilityResultScreen,
  FinishedScreen,
  FormFillingScreen,
  PortalGateScreen,
} from './screens/ResultsAndApplication'
import {
  HelpCscScreen,
  MyApplicationsScreen,
  SettingsScreen,
} from './screens/OtherScreens'
import type {
  ApiSchemeCatalogItem,
  ApiSchemeResult,
  ApplicationRecord,
  DocKey,
  DraftState,
  ExtractionResponsePayload,
  FarmerProfile,
  Lang,
  ProfileSessionSnapshot,
  RegisteredProfile,
  ScreenId,
  UploadedDocMeta,
} from './types'

const MAIN_PAGES: ScreenId[] = ['home', 'applications', 'help']

const TASK_STEP_MAP: Partial<Record<ScreenId, 1 | 2 | 3 | 4>> = {
  listening: 1,
  schemes: 1,
  'not-supported': 1,
  'choose-doc': 2,
  'add-doc': 2,
  'preview-doc': 2,
  'upload-doc': 2,
  'confirm-details': 3,
  'missing-info': 3,
  checking: 3,
  result: 3,
  'form-filling': 4,
  'portal-gate': 4,
  finished: 4,
}

const BACK_MAP: Partial<Record<ScreenId, ScreenId>> = {
  intro: 'language',
  mobile: 'intro',
  otp: 'mobile',
  consent: 'otp',
  registration: 'consent',
  listening: 'home',
  schemes: 'home',
  'not-supported': 'listening',
  'choose-doc': 'schemes',
  'add-doc': 'choose-doc',
  'preview-doc': 'add-doc',
  'upload-doc': 'preview-doc',
  'confirm-details': 'choose-doc',
  'missing-info': 'confirm-details',
  checking: 'missing-info',
  result: 'schemes',
  'form-filling': 'result',
  'portal-gate': 'form-filling',
  finished: 'home',
  applications: 'home',
  settings: 'help',
}

export default function App() {
  const [draft, setDraft] = useState<DraftState>(createInitialDraft)
  const [hydrated, setHydrated] = useState(false)
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  )
  const [otpProvider, setOtpProvider] = useState<OtpProviderMode>('demo')
  const [catalog, setCatalog] = useState<ApiSchemeCatalogItem[]>([])
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [schemeFilterIds, setSchemeFilterIds] = useState<string[]>([])
  const [checkingSchemeId, setCheckingSchemeId] = useState<string | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [coverUnlocked, setCoverUnlocked] = useState<boolean>(() => {
    const hash = window.location.hash.replace('#', '')
    return Boolean(hash && hash !== 'home')
  })
  const [profiles, setProfiles] = useState<RegisteredProfile[]>([])
  const [profileSyncInfo, setProfileSyncInfo] = useState<{
    synced: boolean
    setupRequired: boolean
    message: string
  } | null>(null)

  const [tempDocMeta, setTempDocMeta] = useState<UploadedDocMeta>({
    docKey: 'khasra',
    fileName: 'sample-khasra.jpg',
    fileType: 'image/jpeg',
    fileSize: 120000,
    isPdf: false,
    pageCount: 1,
    clarityFailures: 0,
  })
  const [tempPreviewUrl, setTempPreviewUrl] = useState('')
  const [tempFile, setTempFile] = useState<File | null>(null)
  const [tempIssueHint, setTempIssueHint] = useState<'blurry' | 'glare' | null>(null)
  const [clarityFailures, setClarityFailures] = useState(0)

  const lang = draft.lang
  const t = useCallback(
    (hi: string, en: string) => (lang === 'hi' ? hi : en),
    [lang],
  )

  const loadCatalog = useCallback(async () => {
    setCatalogError(null)
    try {
      const items = await fetchSchemeCatalog()
      setCatalog(items)
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to reach eligibility backend.',
      )
    }
  }, [])

  const loadProfiles = useCallback(async () => {
    try {
      const res = await fetchRegisteredProfiles()
      setProfiles(res.profiles)
      setProfileSyncInfo({
        synced: res.supabase_synced,
        setupRequired: res.supabase_setup_required,
        message: res.message,
      })
    } catch {
      // Keep local state if backend is temporarily unreachable
    }
  }, [])

  useEffect(() => {
    let active = true
    void loadCatalog()
    void loadProfiles()
    void loadDraft().then((saved) => {
      if (!active) return
      const hashScreen = window.location.hash.replace('#', '') as ScreenId
      const validHash = Boolean(hashScreen && hashScreen in BACK_MAP) || hashScreen === 'home'
      const loginScreens = new Set<ScreenId>(['language', 'intro', 'mobile', 'otp', 'consent'])
      const sanitizedSaved =
        saved && loginScreens.has(saved.currentScreen)
          ? { ...saved, currentScreen: 'home' as ScreenId, consentGiven: true }
          : saved
      setDraft((prev) => ({
        ...prev,
        ...(sanitizedSaved ?? {}),
        ...(validHash ? { currentScreen: hashScreen } : {}),
        consentGiven: true,
      }))
      setHydrated(true)
    })
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session && active) {
        setDraft((d) => ({ ...d, isSignedIn: true }))
      }
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setDraft((d) => ({ ...d, isSignedIn: true }))
      }
    })
    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [loadCatalog, loadProfiles])

  useEffect(() => {
    if (!hydrated) return
    void saveDraft(draft)
  }, [draft, hydrated])

  useEffect(() => {
    const html = document.documentElement
    html.lang = draft.lang
    html.classList.remove('text-size-normal', 'text-size-large', 'text-size-xlarge')
    html.classList.add(`text-size-${draft.textSize}`)
  }, [draft.lang, draft.textSize])

  useEffect(() => {
    const onOnline = () => setIsOffline(false)
    const onOffline = () => setIsOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.replace('#', '') as ScreenId
      if (hash && hash !== draft.currentScreen) {
        setDraft((d) => ({ ...d, currentScreen: hash }))
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [draft.currentScreen])

  const navigate = useCallback((next: ScreenId, extra?: Partial<DraftState>) => {
    stopSpeaking()
    setDraft((d) => {
      const returnScreen =
        next === 'help' && d.currentScreen !== 'help' && d.currentScreen !== 'settings'
          ? d.currentScreen
          : d.helpReturnScreen
      return {
        ...d,
        ...extra,
        currentScreen: next,
        helpReturnScreen: returnScreen,
      }
    })
    window.location.hash = next
    window.scrollTo(0, 0)
  }, [])

  function extractProfileSnapshot(d: DraftState): ProfileSessionSnapshot {
    return {
      phone: d.phone,
      email: d.email,
      farmer: d.farmer,
      selectedSchemeId: d.selectedSchemeId,
      spokenQuery: d.spokenQuery,
      uploadedDocs: d.uploadedDocs,
      activeDocKey: d.activeDocKey,
      extracted: d.extracted,
      missingAnswers: d.missingAnswers,
      verdict: d.verdict,
      ocrRecord: d.ocrRecord,
      ocrConfirmedFields: d.ocrConfirmedFields,
      ocrFieldOverrides: d.ocrFieldOverrides,
      conflictResolutions: d.conflictResolutions,
      voiceAnswersByField: d.voiceAnswersByField,
      voiceAnswerSources: d.voiceAnswerSources,
      batchEligibility: d.batchEligibility,
      preparedApplication: d.preparedApplication,
      portalStatus: d.portalStatus,
    }
  }

  async function persistFarmerToSupabase(
    farmer: FarmerProfile,
    overrides?: {
      id?: string | null
      phone?: string
      email?: string
      lang?: Lang
      lastSchemeId?: string
      lastAppRef?: string
    },
  ) {
    const cleanName = farmer.fullName.trim() || 'Farmer'
    try {
      const res = await saveRegisteredProfile({
        id: overrides?.id ?? draft.activeProfileId,
        full_name: cleanName,
        mobile: (overrides?.phone ?? draft.phone) || null,
        email: (overrides?.email ?? draft.email) || null,
        state: farmer.state || null,
        district: farmer.district || null,
        tehsil: farmer.tehsil || null,
        village: farmer.village || null,
        pincode: farmer.pincode || null,
        ownership: farmer.ownership || null,
        area: farmer.area || null,
        unit: farmer.unit || null,
        is_non_farmer: farmer.isNonFarmer,
        preferred_lang: overrides?.lang ?? draft.lang,
        last_scheme_id: overrides?.lastSchemeId ?? null,
        last_application_ref: overrides?.lastAppRef ?? null,
      })
      setProfileSyncInfo({
        synced: res.supabase_synced,
        setupRequired: res.supabase_setup_required,
        message: res.message,
      })
      setProfiles((prev) => [
        res.profile,
        ...prev.filter((p) => p.id !== res.profile.id),
      ])
      setDraft((d) => ({ ...d, activeProfileId: res.profile.id }))
    } catch {
      // Keep local draft intact if backend save fails
    }
  }

  function handleSwitchProfile(profile: RegisteredProfile) {
    stopSpeaking()
    setCheckError(null)
    setDraft((d) => {
      const nextSessions = d.activeProfileId
        ? { ...d.profileSessions, [d.activeProfileId]: extractProfileSnapshot(d) }
        : { ...d.profileSessions }
      const saved = nextSessions[profile.id]
      const base = createInitialDraft()
      const hydratedFarmer: FarmerProfile = saved?.farmer ?? {
        ...base.farmer,
        fullName: profile.full_name,
        state: profile.state || base.farmer.state,
        district: profile.district || '',
        tehsil: profile.tehsil || '',
        village: profile.village || '',
        pincode: profile.pincode || '',
        ownership: (profile.ownership as FarmerProfile['ownership']) || '',
        area: profile.area || '',
        unit: (profile.unit as FarmerProfile['unit']) || 'hectare',
        isNonFarmer: Boolean(profile.is_non_farmer),
        completed: true,
      }
      return {
        ...d,
        activeProfileId: profile.id,
        profileSessions: nextSessions,
        phone: saved?.phone ?? profile.mobile ?? '',
        email: saved?.email ?? profile.email ?? '',
        farmer: hydratedFarmer,
        selectedSchemeId: saved?.selectedSchemeId ?? base.selectedSchemeId,
        spokenQuery: saved?.spokenQuery ?? '',
        uploadedDocs: saved?.uploadedDocs ?? base.uploadedDocs,
        activeDocKey: saved?.activeDocKey ?? 'khasra',
        extracted: saved?.extracted ?? base.extracted,
        missingAnswers: saved?.missingAnswers ?? base.missingAnswers,
        verdict: saved?.verdict ?? '',
        ocrRecord: saved?.ocrRecord ?? null,
        ocrConfirmedFields: saved?.ocrConfirmedFields ?? [],
        ocrFieldOverrides: saved?.ocrFieldOverrides ?? {},
        conflictResolutions: saved?.conflictResolutions ?? [],
        voiceAnswersByField: saved?.voiceAnswersByField ?? {},
        voiceAnswerSources: saved?.voiceAnswerSources ?? {},
        batchEligibility: saved?.batchEligibility ?? null,
        preparedApplication: saved?.preparedApplication ?? null,
        portalStatus: saved?.portalStatus ?? null,
        regStep: 1,
        currentScreen: 'home',
      }
    })
    setSchemeFilterIds([])
    window.location.hash = 'home'
    window.scrollTo(0, 0)
  }

  function handleStartNewFarmer(openRegistration = true) {
    stopSpeaking()
    setCheckError(null)
    setTempFile(null)
    setTempPreviewUrl('')
    setDraft((d) => {
      const nextSessions = d.activeProfileId
        ? { ...d.profileSessions, [d.activeProfileId]: extractProfileSnapshot(d) }
        : { ...d.profileSessions }
      const fresh = createInitialDraft()
      return {
        ...fresh,
        lang: d.lang,
        textSize: d.textSize,
        speakingSpeed: d.speakingSpeed,
        applications: d.applications,
        profileSessions: nextSessions,
        activeProfileId: null,
        regStep: 1,
        currentScreen: openRegistration ? 'registration' : 'home',
      }
    })
    setSchemeFilterIds([])
    const target: ScreenId = openRegistration ? 'registration' : 'home'
    window.location.hash = target
    window.scrollTo(0, 0)
  }

  function upsertIncompleteApp(
    d: DraftState,
    schemeId: string,
    resumeScreen: ScreenId,
    stepLabelHi: string,
    stepLabelEn: string,
    status: ApplicationRecord['status'] = 'incomplete',
  ): ApplicationRecord[] {
    const existing = d.applications.filter((a) => a.schemeId !== schemeId)
    const record: ApplicationRecord = {
      id: `app-${schemeId}`,
      schemeId,
      date: new Date().toLocaleDateString(d.lang === 'hi' ? 'hi-IN' : 'en-IN'),
      status,
      stepLabelHi,
      stepLabelEn,
      resumeScreen,
      detailsSummaryHi: stepLabelHi,
      detailsSummaryEn: stepLabelEn,
    }
    return [record, ...existing]
  }

  async function runBatchEvaluation(
    overrideDraft?: DraftState,
    targetSchemeIds?: string[],
  ) {
    const activeDraft = overrideDraft ?? draft
    setCheckError(null)
    const res = await evaluateAllSchemes(activeDraft, targetSchemeIds)
    setDraft((d) => ({
      ...d,
      batchEligibility: res,
    }))
    return res
  }

  async function handleSchemeCheckClick(schemeId: string) {
    setCheckingSchemeId(schemeId)
    setCheckError(null)
    try {
      const batch = await evaluateAllSchemes(draft)
      const selected = batch.results.find(
        (r) => r.scheme_id === schemeId || r.ui_id === schemeId,
      )
      setDraft((d) => ({
        ...d,
        selectedSchemeId: selected?.scheme_id ?? schemeId,
        batchEligibility: batch,
        verdict: selected?.status ?? '',
      }))
      if (!selected) {
        navigate('result')
        return
      }
      if (
        selected.status === 'NEEDS_VERIFICATION' &&
        !draft.ocrRecord &&
        selected.missing_information.some((m) =>
          ['khasra_number', 'khata_number', 'total_area', 'land_type', 'crop_details', 'district'].includes(m),
        )
      ) {
        navigate('choose-doc', { selectedSchemeId: selected.scheme_id, batchEligibility: batch })
      } else if (
        selected.conflicting_information.length > 0 ||
        selected.low_confidence_fields.length > 0
      ) {
        navigate('confirm-details', { selectedSchemeId: selected.scheme_id, batchEligibility: batch })
      } else if (selected.follow_up_questions.length > 0) {
        navigate('missing-info', { selectedSchemeId: selected.scheme_id, batchEligibility: batch })
      } else {
        navigate('result', { selectedSchemeId: selected.scheme_id, batchEligibility: batch, verdict: selected.status })
      }
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Eligibility check failed.')
      navigate('checking', { selectedSchemeId: schemeId })
    } finally {
      setCheckingSchemeId(null)
    }
  }

  async function handleCheckingScreenRun() {
    setCheckError(null)
    try {
      const batch = await evaluateAllSchemes(draft)
      const selected =
        batch.results.find(
          (r) => r.scheme_id === draft.selectedSchemeId || r.ui_id === draft.selectedSchemeId,
        ) ?? batch.results[0]
      const nextApps = selected
        ? upsertIncompleteApp(
            draft,
            selected.scheme_id,
            'result',
            selected.status === 'ELIGIBLE' ? 'पात्र — आवेदन करें' : selected.status,
            selected.status === 'ELIGIBLE' ? 'Eligible — apply' : selected.status,
            selected.status === 'NEEDS_VERIFICATION' ? 'needs_help' : 'incomplete',
          )
        : draft.applications
      navigate('result', {
        batchEligibility: batch,
        selectedSchemeId: selected?.scheme_id ?? draft.selectedSchemeId,
        verdict: selected?.status ?? '',
        applications: nextApps,
      })
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Rule engine unreachable.')
    }
  }

  function handleSpeakScreen() {
    const titles: Record<ScreenId, [string, string]> = {
      language: ['अपनी भाषा चुनें। हिंदी या अंग्रेज़ी दबाएँ।', 'Choose your language.'],
      intro: ['ऐप कैसे इस्तेमाल करें।', 'How to use this app.'],
      mobile: ['अपना 10 अंकों का मोबाइल नंबर डालें।', 'Enter your 10-digit mobile number.'],
      otp: ['आपके नंबर पर आया 6 अंकों का OTP डालें।', 'Enter the 6-digit OTP.'],
      consent: ['आपकी अनुमति और गोपनीयता।', 'Your consent and privacy.'],
      registration: ['किसान पंजीकरण। अपनी जानकारी भरें।', 'Farmer registration.'],
      home: ['नमस्ते। बोलकर पूछें या खेती, छोटा कारोबार या मदद चुनें।', 'Hello. Ask by speaking or choose a category.'],
      listening: ['बोलकर अपनी ज़रूरत बताएँ।', 'Speak your need.'],
      schemes: ['आपके लिए योजनाएँ। पात्रता जाँचने के लिए बटन दबाएँ।', 'Schemes for you. Tap Check eligibility.'],
      'not-supported': ['उपलब्ध योजनाएँ देखें।', 'View supported schemes.'],
      'choose-doc': ['अपना खसरा या B-1 कागज़ चुनें।', 'Choose your Khasra or B-1 document.'],
      'add-doc': ['कागज़ की फ़ोटो लें या OCR JSON लोड करें।', 'Take a photo or load OCR JSON.'],
      'preview-doc': ['अपना कागज़ जाँचें।', 'Check your document.'],
      'upload-doc': ['आपका कागज़ पढ़ा जा रहा है।', 'Reading your document.'],
      'confirm-details': ['कागज़ और पंजीकरण की जानकारी की पुष्टि करें।', 'Confirm extracted details and resolve conflicts.'],
      'missing-info': ['योजना की जाँच के लिए सवाल का जवाब दें।', 'Answer follow-up questions.'],
      checking: ['नियम इंजन से पात्रता की जाँच हो रही है।', 'Checking eligibility against scheme rules.'],
      result: ['आपकी पात्रता का नतीजा स्क्रीन पर है।', 'Your eligibility result is on screen.'],
      'form-filling': ['आपकी पुष्ट जानकारी से आवेदन तैयार हो रहा है।', 'Review your prepared application fields.'],
      'portal-gate': ['सरकारी पोर्टल OTP सत्यापन और सबमिशन।', 'Government portal OTP verification and submission.'],
      finished: ['आवेदन प्रक्रिया स्थिति स्क्रीन पर है।', 'Application status is shown on screen.'],
      applications: ['यहाँ आपके आवेदन दिखते हैं।', 'Here are your applications.'],
      help: ['मदद और पास का CSC केंद्र।', 'Help and nearby CSC centre.'],
      settings: ['सेटिंग।', 'Settings.'],
    }
    const [hi, en] = titles[draft.currentScreen]
    speakText(t(hi, en), draft.lang, draft.speakingSpeed)
  }

  function getTitle(): string {
    const map: Record<ScreenId, [string, string]> = {
      language: ['VaniNyaya', 'VaniNyaya'],
      intro: ['परिचय', 'Introduction'],
      mobile: ['मोबाइल नंबर', 'Mobile number'],
      otp: ['OTP जाँच', 'Verify OTP'],
      consent: ['अनुमति', 'Consent'],
      registration: ['किसान पंजीकरण', 'Farmer registration'],
      home: ['VaniNyaya', 'VaniNyaya'],
      listening: ['बोलकर पूछें', 'Speak'],
      schemes: ['योजनाएँ', 'Schemes'],
      'not-supported': ['सहायता सूचना', 'Not supported'],
      'choose-doc': ['कागज़ चुनें', 'Choose paper'],
      'add-doc': ['कागज़ डालें', 'Add paper'],
      'preview-doc': ['कागज़ देखें', 'Preview'],
      'upload-doc': ['पढ़ रहे हैं', 'Reading'],
      'confirm-details': ['जानकारी जाँचें', 'Confirm details'],
      'missing-info': ['ज़रूरी सवाल', 'Questions'],
      checking: ['नियम जाँच', 'Checking'],
      result: ['नतीजा', 'Result'],
      'form-filling': ['फ़ॉर्म तैयारी', 'Application prep'],
      'portal-gate': ['सरकारी पोर्टल', 'Official portal'],
      finished: ['पूरा हुआ', 'Finished'],
      applications: ['मेरे आवेदन', 'My applications'],
      help: ['मदद और CSC', 'Help & CSC'],
      settings: ['सेटिंग', 'Settings'],
    }
    const [hi, en] = map[draft.currentScreen]
    return t(hi, en)
  }

  function handleBack() {
    if (draft.currentScreen === 'help') {
      navigate(draft.helpReturnScreen || 'home')
      return
    }
    navigate(BACK_MAP[draft.currentScreen] ?? 'home')
  }

  async function handleClearAllAndReset(targetScreen: ScreenId) {
    stopSpeaking()
    try {
      await supabase.auth.signOut()
    } catch {
      // Ignore if offline
    }
    await clearDraft()
    setTempPreviewUrl('')
    setClarityFailures(0)
    const fresh = createInitialDraft()
    fresh.lang = draft.lang
    fresh.currentScreen = targetScreen
    setDraft(fresh)
    window.location.hash = targetScreen
  }

  if (!hydrated) {
    return (
      <main className="mx-auto max-w-[480px] p-5">
        <LoadingCard
          icon="speaker"
          message={t('जानकारी लोड हो रही है…', 'Loading your saved draft…')}
        />
      </main>
    )
  }

  const screen = draft.currentScreen
  const showBack = screen !== 'language' && screen !== 'home'
  const showBottomBar = MAIN_PAGES.includes(screen)
  const taskStep = TASK_STEP_MAP[screen]
  const unfinishedApp = draft.applications.find((a) => a.status !== 'submitted')

  const activeSchemeResult: ApiSchemeResult | undefined =
    draft.batchEligibility?.results.find(
      (r) => r.scheme_id === draft.selectedSchemeId || r.ui_id === draft.selectedSchemeId,
    ) ?? draft.batchEligibility?.results[0]

  const activeCatalogScheme =
    catalog.find(
      (s) => s.scheme_id === draft.selectedSchemeId || s.ui_id === draft.selectedSchemeId,
    ) ?? catalog[0]

  const activeFollowUps =
    activeSchemeResult?.follow_up_questions ??
    draft.batchEligibility?.pending_follow_up_questions ??
    []

  const showFullScreenCover = screen === 'home' && !coverUnlocked

  return (
    <div className="min-h-screen bg-vn-bg text-vn-text">
      {showFullScreenCover && (
        <LockScreenCover lang={lang} onUnlock={() => setCoverUnlocked(true)} />
      )}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[12px] focus:bg-white focus:p-3 focus:font-bold focus:text-vn-green"
      >
        {t('मुख्य भाग पर जाएँ', 'Skip to main content')}
      </a>

      <TopBar
        title={getTitle()}
        showBack={showBack}
        onBack={handleBack}
        onSpeak={handleSpeakScreen}
        lang={lang}
      />

      {taskStep && (
        <TaskStepStrip
          currentStep={taskStep}
          lang={lang}
          onHelp={() => navigate('help')}
        />
      )}

      {isOffline && (
        <OfflineBanner lang={lang} onRetry={() => setIsOffline(!navigator.onLine)} />
      )}

      <main
        id="main-content"
        className={`mx-auto max-w-[480px] p-5 ${showBottomBar ? 'pb-28' : 'pb-10'}`}
      >
        {screen === 'language' && (
          <LanguageScreen
            lang={lang}
            onSpeak={(txt, overrideLang) =>
              speakText(txt, overrideLang ?? lang, draft.speakingSpeed)
            }
            onSelect={(chosen: Lang) => {
              navigate(draft.hasSeenIntro ? 'mobile' : 'intro', { lang: chosen })
            }}
          />
        )}

        {screen === 'intro' && (
          <IntroScreen
            lang={lang}
            onSpeak={(txt) => speakText(txt, lang, draft.speakingSpeed)}
            onDone={() =>
              navigate(draft.isSignedIn ? 'home' : 'mobile', { hasSeenIntro: true })
            }
          />
        )}

        {screen === 'mobile' && (
          <MobileScreen
            lang={lang}
            initialPhone={draft.phone}
            initialEmail={draft.email}
            isOffline={isOffline}
            onSendOtp={(target, provider) => {
              setOtpProvider(provider)
              if (provider === 'email') {
                navigate('otp', { email: target })
              } else {
                navigate('otp', { phone: target })
              }
            }}
          />
        )}

        {screen === 'otp' && (
          <OtpScreen
            lang={lang}
            phone={draft.phone}
            email={draft.email}
            provider={otpProvider}
            isOffline={isOffline}
            onChangeNumber={() => navigate('mobile')}
            onVerified={() =>
              navigate(draft.consentGiven ? 'registration' : 'consent', {
                isSignedIn: true,
              })
            }
          />
        )}

        {screen === 'consent' && (
          <ConsentScreen
            lang={lang}
            onSpeak={(txt) => speakText(txt, lang, draft.speakingSpeed)}
            onAgree={() =>
              navigate(draft.farmer.completed ? 'home' : 'registration', {
                consentGiven: true,
              })
            }
            onDecline={() => navigate('help', { consentGiven: false })}
          />
        )}

        {screen === 'registration' && (
          <RegistrationScreen
            lang={lang}
            farmer={draft.farmer}
            mobile={draft.phone}
            onChangeMobile={(phone) => setDraft((d) => ({ ...d, phone }))}
            step={draft.regStep}
            onStepChange={(regStep) => setDraft((d) => ({ ...d, regStep }))}
            onChangeFarmer={(farmer) => setDraft((d) => ({ ...d, farmer }))}
            onNonFarmer={() => {
              const updated = { ...draft.farmer, isNonFarmer: true, completed: true }
              setSchemeFilterIds(['PM_MUDRA'])
              void persistFarmerToSupabase(updated)
              navigate('schemes', { farmer: updated })
            }}
            onComplete={() => {
              const updated = { ...draft.farmer, completed: true }
              setSchemeFilterIds([])
              void persistFarmerToSupabase(updated)
              navigate('home', { farmer: updated })
            }}
          />
        )}

        {screen === 'home' && (
          <HomeScreen
            lang={lang}
            userName={draft.farmer.fullName}
            unfinishedApp={unfinishedApp}
            profiles={profiles}
            activeProfileId={draft.activeProfileId}
            profileSyncInfo={profileSyncInfo}
            onSwitchProfile={handleSwitchProfile}
            onNewProfile={() => handleStartNewFarmer(true)}
            onEditActiveProfile={() => navigate('registration', { regStep: 1 })}
            onToggleLang={() =>
              setDraft((d) => ({ ...d, lang: d.lang === 'hi' ? 'en' : 'hi' }))
            }
            onStartVoice={() => navigate('listening', { spokenQuery: '' })}
            onOpenCategory={(cat) => {
              if (cat === 'help') {
                navigate('help')
                return
              }
              const ids = catalog
                .filter((s) => s.category === cat)
                .map((s) => s.scheme_id)
              setSchemeFilterIds(ids)
              navigate('schemes')
            }}
            onBrowseSchemes={() => {
              setSchemeFilterIds([])
              navigate('schemes')
            }}
            onCheckDocuments={() => navigate('choose-doc')}
            onResumeApp={(app) =>
              navigate(app.resumeScreen, { selectedSchemeId: app.schemeId })
            }
          />
        )}

        {screen === 'listening' && (
          <ListeningScreen
            lang={lang}
            initialQuery={draft.spokenQuery}
            onConfirmQuery={(text) => {
              const businessTerms = /mudra|business|shop|loan|karobar|dukan|मुद्रा|कारोबार|दुकान|कर्ज़/i
              const farmingTerms = /kisan|kheti|farm|crop|bima|fasal|pump|किसान|खेती|फसल|बीमा|सोलर/i
              if (businessTerms.test(text)) {
                setSchemeFilterIds(['PM_MUDRA'])
                navigate('schemes', { spokenQuery: text })
              } else if (farmingTerms.test(text)) {
                setSchemeFilterIds(
                  catalog.filter((s) => s.category === 'farming').map((s) => s.scheme_id),
                )
                navigate('schemes', { spokenQuery: text })
              } else {
                navigate('not-supported', { spokenQuery: text })
              }
            }}
            onChooseTile={(cat) => {
              if (cat === 'help') navigate('help')
              else {
                setSchemeFilterIds(
                  catalog.filter((s) => s.category === cat).map((s) => s.scheme_id),
                )
                navigate('schemes')
              }
            }}
          />
        )}

        {screen === 'schemes' && (
          <SchemesScreen
            lang={lang}
            catalog={catalog}
            catalogError={catalogError}
            schemeIds={schemeFilterIds}
            batchEligibility={draft.batchEligibility}
            checkingSchemeId={checkingSchemeId}
            onCheckEligibility={(sid) => void handleSchemeCheckClick(sid)}
            onProceedToApplication={(sid) =>
              navigate('form-filling', { selectedSchemeId: sid })
            }
            onRetryCatalog={() => void loadCatalog()}
            onClearFilter={() => setSchemeFilterIds([])}
            onCheckDetailsOrCsc={(target) => navigate(target)}
          />
        )}

        {screen === 'not-supported' && (
          <NotSupportedScreen
            lang={lang}
            catalog={catalog}
            onSelectScheme={(sid) => {
              setSchemeFilterIds([sid])
              navigate('schemes', { selectedSchemeId: sid })
            }}
            onHelp={() => navigate('help')}
            onHome={() => navigate('home')}
          />
        )}

        {screen === 'choose-doc' && (
          <ChooseDocumentScreen
            lang={lang}
            uploadedDocs={draft.uploadedDocs}
            onSelectDoc={(docKey) => navigate('add-doc', { activeDocKey: docKey })}
            onContinue={() => navigate('confirm-details')}
          />
        )}

        {screen === 'add-doc' && (
          <AddDocumentScreen
            lang={lang}
            docKey={draft.activeDocKey}
            onFileReady={(meta, previewUrl, issueHint, rawFile) => {
              setTempDocMeta(meta)
              setTempPreviewUrl(previewUrl)
              setTempFile(rawFile ?? null)
              setTempIssueHint(issueHint ?? null)
              if (issueHint) setClarityFailures((c) => c + 1)
              navigate('preview-doc')
            }}
            onOcrJsonLoaded={(extraction: ExtractionResponsePayload) => {
              const rec = extraction.records[0]
              const nextDraft: DraftState = {
                ...draft,
                ocrRecord: rec,
                ocrConfirmedFields: [],
                ocrFieldOverrides: {},
                conflictResolutions: [],
                uploadedDocs: {
                  ...draft.uploadedDocs,
                  [rec.document_type === 'B-1' ? 'b1' : 'khasra']: true,
                },
              }
              setDraft(nextDraft)
              void runBatchEvaluation(nextDraft).then(() => {
                navigate('upload-doc')
              })
            }}
            onUseSample={() => {}}
          />
        )}

        {screen === 'preview-doc' && (
          <PreviewScreen
            lang={lang}
            meta={tempDocMeta}
            previewUrl={tempPreviewUrl}
            issueHint={tempIssueHint}
            failures={clarityFailures}
            onSend={() => {
              const resolveOcr = async () => {
                let extractedRec = draft.ocrRecord ?? SAMPLE_OCR_EXTRACTION.records[0]
                if (tempFile) {
                  try {
                    const liveOcr = await extractDocumentViaOcrApi(tempFile)
                    if (liveOcr?.success && liveOcr.records.length > 0) {
                      extractedRec = liveOcr.records[0]
                    }
                  } catch {
                    // Fall back to sample OCR structure if Teammate 1's OCR endpoint is offline
                  }
                }
                const nextDraft: DraftState = {
                  ...draft,
                  ocrRecord: extractedRec,
                  ocrConfirmedFields: [],
                  ocrFieldOverrides: {},
                  conflictResolutions: [],
                  uploadedDocs: { ...draft.uploadedDocs, [tempDocMeta.docKey]: true },
                }
                setDraft(nextDraft)
                await runBatchEvaluation(nextDraft)
                navigate('upload-doc')
              }
              void resolveOcr()
            }}
            onRetake={() => navigate('add-doc')}
            onChangeFile={() => navigate('add-doc')}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'upload-doc' && (
          <UploadReadingScreen
            lang={lang}
            isOffline={isOffline}
            onDone={() => navigate('confirm-details')}
            onCancel={() => navigate('choose-doc')}
          />
        )}

        {screen === 'confirm-details' && (
          <ConfirmDetailsScreen
            lang={lang}
            ocrRecord={draft.ocrRecord ?? SAMPLE_OCR_EXTRACTION.records[0]}
            farmer={draft.farmer}
            confirmedFields={draft.ocrConfirmedFields}
            fieldOverrides={draft.ocrFieldOverrides}
            provenanceRecords={draft.batchEligibility?.provenance_records}
            conflicts={draft.batchEligibility?.conflicts ?? []}
            lowConfidencePrompts={
              draft.batchEligibility?.pending_confirmation_prompts ?? []
            }
            onConfirmField={(fieldName) => {
              const nextConfirmed = Array.from(
                new Set([...draft.ocrConfirmedFields, fieldName]),
              )
              const nextDraft = { ...draft, ocrConfirmedFields: nextConfirmed }
              setDraft(nextDraft)
              void runBatchEvaluation(nextDraft)
            }}
            onOverrideField={(fieldName, newVal) => {
              const nextOverrides = { ...draft.ocrFieldOverrides, [fieldName]: newVal }
              const nextConfirmed = Array.from(
                new Set([...draft.ocrConfirmedFields, fieldName]),
              )
              const nextDraft = {
                ...draft,
                ocrFieldOverrides: nextOverrides,
                ocrConfirmedFields: nextConfirmed,
              }
              setDraft(nextDraft)
              void runBatchEvaluation(nextDraft)
            }}
            onResolveConflict={(fieldName, resolution) => {
              const nextRes = [
                ...draft.conflictResolutions.filter((c) => c.field !== fieldName),
                { field: fieldName, resolution },
              ]
              const nextDraft = { ...draft, conflictResolutions: nextRes }
              setDraft(nextDraft)
              void runBatchEvaluation(nextDraft)
            }}
            onConfirmAll={() => {
              void runBatchEvaluation().then((batch) => {
                const sel = batch.results.find(
                  (r) => r.scheme_id === draft.selectedSchemeId || r.ui_id === draft.selectedSchemeId,
                )
                const questionsToAsk =
                  batch.pending_follow_up_questions.length > 0
                    ? batch.pending_follow_up_questions
                    : sel?.follow_up_questions ?? []
                if (questionsToAsk.length > 0) {
                  navigate('missing-info')
                } else {
                  navigate('checking')
                }
              })
            }}
          />
        )}

        {screen === 'missing-info' && (
          <MissingInfoScreen
            lang={lang}
            speakingSpeed={draft.speakingSpeed}
            consentGiven={draft.consentGiven}
            questions={
              draft.batchEligibility?.pending_follow_up_questions.length
                ? draft.batchEligibility.pending_follow_up_questions
                : activeFollowUps
            }
            voiceAnswers={draft.voiceAnswersByField}
            onSubmitAnswer={async (fieldName, value, source) => {
              const nextDraft: DraftState = {
                ...draft,
                voiceAnswersByField: { ...draft.voiceAnswersByField, [fieldName]: value },
                voiceAnswerSources: { ...draft.voiceAnswerSources, [fieldName]: source },
              }
              setDraft(nextDraft)
              try {
                const updatedBatch = await runBatchEvaluation(nextDraft)
                return updatedBatch.pending_follow_up_questions.length
              } catch {
                return undefined
              }
            }}
            onFinish={() => navigate('checking')}
          />
        )}

        {screen === 'checking' && (
          <CheckingScreen
            lang={lang}
            error={checkError}
            onRunCheck={handleCheckingScreenRun}
            onRetry={() => void handleCheckingScreenRun()}
            onBack={() => navigate('schemes')}
          />
        )}

        {screen === 'result' && activeSchemeResult && (
          <EligibilityResultScreen
            lang={lang}
            result={activeSchemeResult}
            allResults={draft.batchEligibility?.results}
            onSelectScheme={(schemeId) =>
              setDraft((d) => ({ ...d, selectedSchemeId: schemeId }))
            }
            onSpeak={(txt) => speakText(txt, lang, draft.speakingSpeed)}
            onAnswerMissing={() => navigate('missing-info')}
            onVerifyDetails={() =>
              navigate(draft.ocrRecord ? 'confirm-details' : 'choose-doc')
            }
            onStartForm={() => navigate('form-filling')}
            onOtherSchemes={() => {
              setSchemeFilterIds([])
              navigate('schemes')
            }}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'form-filling' && (
          <FormFillingScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            draft={draft}
            onPrepared={(preparedApplication) =>
              setDraft((d) => ({ ...d, preparedApplication }))
            }
            onUpdatePhone={(phone) => setDraft((d) => ({ ...d, phone }))}
            onProceedToPortal={() => navigate('portal-gate')}
            onBackToDetails={() =>
              navigate(draft.ocrRecord ? 'confirm-details' : 'registration')
            }
          />
        )}

        {screen === 'portal-gate' && draft.preparedApplication && (
          <PortalGateScreen
            lang={lang}
            prepared={draft.preparedApplication}
            defaultMobile={draft.phone}
            onCompleted={(portalStatus) => {
              const appNo = portalStatus.application_reference || 'PENDING-REF'
              const others = draft.applications.filter(
                (a) => a.schemeId !== draft.selectedSchemeId,
              )
              const submitted: ApplicationRecord = {
                id: `app-${draft.selectedSchemeId}`,
                schemeId: draft.selectedSchemeId,
                date: new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN'),
                status: 'submitted',
                stepLabelHi: 'आवेदन जमा किया',
                stepLabelEn: 'Submitted',
                applicationNumber: appNo,
                resumeScreen: 'finished',
                detailsSummaryHi: portalStatus.message_hi,
                detailsSummaryEn: portalStatus.message_en,
              }
              void persistFarmerToSupabase(draft.farmer, {
                lastSchemeId: draft.selectedSchemeId,
                lastAppRef: appNo,
              })
              navigate('finished', {
                portalStatus,
                applications: [submitted, ...others],
              })
            }}
            onRetryPrep={() => navigate('form-filling')}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'finished' && draft.portalStatus && (
          <FinishedScreen
            lang={lang}
            schemeNameHi={
              activeCatalogScheme?.scheme_name_hi ??
              SCHEMES.find((s) => s.id === draft.selectedSchemeId)?.nameHi ??
              draft.selectedSchemeId
            }
            schemeNameEn={
              activeCatalogScheme?.scheme_name ??
              SCHEMES.find((s) => s.id === draft.selectedSchemeId)?.nameEn ??
              draft.selectedSchemeId
            }
            portalStatus={draft.portalStatus}
            profiles={profiles}
            activeProfileId={draft.activeProfileId}
            onSwitchProfile={handleSwitchProfile}
            onNewFarmer={() => handleStartNewFarmer(true)}
            onSave={(appNo) => {
              const others = draft.applications.filter(
                (a) => a.schemeId !== draft.selectedSchemeId,
              )
              const submitted: ApplicationRecord = {
                id: `app-${draft.selectedSchemeId}`,
                schemeId: draft.selectedSchemeId,
                date: new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN'),
                status: 'submitted',
                stepLabelHi: 'आवेदन जमा किया',
                stepLabelEn: 'Submitted',
                applicationNumber: appNo,
                resumeScreen: 'finished',
                detailsSummaryHi: `${draft.portalStatus?.message_hi ?? ''}`,
                detailsSummaryEn: `${draft.portalStatus?.message_en ?? ''}`,
              }
              setDraft((d) => ({ ...d, applications: [submitted, ...others] }))
            }}
            onHome={() => navigate('home')}
          />
        )}

        {screen === 'applications' && (
          <MyApplicationsScreen
            lang={lang}
            applications={draft.applications}
            onContinue={(app) =>
              navigate(app.resumeScreen, { selectedSchemeId: app.schemeId })
            }
            onStartVoice={() => navigate('listening', { spokenQuery: '' })}
          />
        )}

        {screen === 'help' && (
          <HelpCscScreen
            lang={lang}
            hasUnfinished={Boolean(unfinishedApp)}
            selectedSchemeId={draft.selectedSchemeId}
            onResumeUnfinished={() => {
              if (unfinishedApp) {
                navigate(unfinishedApp.resumeScreen, {
                  selectedSchemeId: unfinishedApp.schemeId,
                })
              }
            }}
            onReplayIntro={() => navigate('intro')}
            onOpenSettings={() => navigate('settings')}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            lang={lang}
            speakingSpeed={draft.speakingSpeed}
            textSize={draft.textSize}
            onChangeLang={(nextLang) => setDraft((d) => ({ ...d, lang: nextLang }))}
            onChangeSpeed={(speakingSpeed) =>
              setDraft((d) => ({ ...d, speakingSpeed }))
            }
            onChangeTextSize={(textSize) => setDraft((d) => ({ ...d, textSize }))}
            onDeleteData={() => void handleClearAllAndReset('home')}
            onSignOut={() => void handleClearAllAndReset('home')}
          />
        )}

        <footer className="border-t border-vn-border pt-4 text-center text-[13px] text-vn-muted">
          <p className="font-bold">
            {t('वाणी-न्याय – नागरिक कल्याण सहायक', 'VaniNyaya – Citizen welfare assistant')}
          </p>
          <p>
            {t(
              'प्रोटोटाइप – यह आधिकारिक सरकारी पोर्टल नहीं है।',
              'Prototype – Not an official government portal.',
            )}
          </p>
        </footer>
      </main>

      {showBottomBar && (
        <BottomBar active={screen} onNavigate={navigate} lang={lang} />
      )}
    </div>
  )
}
