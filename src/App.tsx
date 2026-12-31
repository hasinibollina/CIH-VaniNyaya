import { useCallback, useEffect, useState } from 'react'
import { createInitialDraft, SAMPLE_EXTRACTED, SCHEMES } from './data/mockData'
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
import {
  ConsentScreen,
  IntroScreen,
  LanguageScreen,
  MobileScreen,
  OtpScreen,
} from './screens/OnboardingScreens'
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
  ApplicationRecord,
  DocKey,
  DraftState,
  EligibilityVerdict,
  Lang,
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
  'portal-gate': 'result',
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
  const [otpDemoMode, setOtpDemoMode] = useState(true)
  const [schemeFilterIds, setSchemeFilterIds] = useState<string[]>(
    SCHEMES.map((s) => s.id),
  )

  // In-memory only: never persisted to IndexedDB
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
  const [tempIssueHint, setTempIssueHint] = useState<'blurry' | 'glare' | null>(null)
  const [clarityFailures, setClarityFailures] = useState(0)

  const lang = draft.lang
  const t = useCallback(
    (hi: string, en: string) => (lang === 'hi' ? hi : en),
    [lang],
  )

  useEffect(() => {
    let active = true
    void loadDraft().then((saved) => {
      if (!active) return
      if (saved) {
        setDraft(saved)
      }
      setHydrated(true)
    })
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session && active) {
        setDraft((d) => ({ ...d, isSignedIn: true }))
      }
    })
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session) {
          setDraft((d) => ({ ...d, isSignedIn: true }))
        }
      },
    )
    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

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

  function upsertIncompleteApp(
    d: DraftState,
    schemeId: string,
    resumeScreen: ScreenId,
    stepLabelHi: string,
    stepLabelEn: string,
    status: ApplicationRecord['status'] = 'incomplete',
  ): ApplicationRecord[] {
    const scheme = SCHEMES.find((s) => s.id === schemeId) ?? SCHEMES[0]
    const existing = d.applications.filter((a) => a.schemeId !== schemeId)
    const record: ApplicationRecord = {
      id: `app-${schemeId}`,
      schemeId,
      date: new Date().toLocaleDateString(d.lang === 'hi' ? 'hi-IN' : 'en-IN'),
      status,
      stepLabelHi,
      stepLabelEn,
      resumeScreen,
      detailsSummaryHi: `${scheme.docsSummaryHi} · ${stepLabelHi}`,
      detailsSummaryEn: `${scheme.docsSummaryEn} · ${stepLabelEn}`,
    }
    return [record, ...existing]
  }

  function handleSpeakScreen() {
    const titles: Record<ScreenId, [string, string]> = {
      language: ['अपनी भाषा चुनें। हिंदी या अंग्रेज़ी दबाएँ।', 'Choose your language. Tap Hindi or English.'],
      intro: ['ऐप कैसे इस्तेमाल करें। माइक दबाकर बोलें या विकल्प चुनें।', 'How to use this app. Tap the mic to speak or tap options.'],
      mobile: ['अपना 10 अंकों का मोबाइल नंबर डालें और OTP भेजें।', 'Enter your 10 digit mobile number and send OTP.'],
      otp: ['आपके नंबर पर आया 6 अंकों का OTP डालें और पुष्टि करें।', 'Enter the 6 digit OTP sent to your number and verify.'],
      consent: ['आपकी अनुमति और गोपनीयता। आगे बढ़ने के लिए हाँ, मैं सहमत हूँ दबाएँ।', 'Your consent and privacy. Tap Yes I agree to continue.'],
      registration: ['किसान पंजीकरण। अपनी जानकारी भरें या मैं किसान नहीं हूँ दबाएँ।', 'Farmer registration. Fill your details or tap I am not a farmer.'],
      home: ['नमस्ते। बोलकर पूछें या नीचे खेती, छोटा कारोबार या मदद चुनें।', 'Hello. Ask by speaking or choose Farming, Small business, or Help below.'],
      listening: ['बोलकर अपनी ज़रूरत बताएँ या नीचे से चुनें।', 'Speak your need or choose an option below.'],
      schemes: ['आपके लिए योजनाएँ। पात्रता जाँचने के लिए बटन दबाएँ।', 'Schemes for you. Tap Check eligibility to continue.'],
      'not-supported': ['इस काम में हम अभी मदद नहीं कर सकते। उपलब्ध योजनाएँ देखें।', 'We cannot help with this request yet. View supported schemes below.'],
      'choose-doc': ['अपना खसरा या B-1 कागज़ चुनें।', 'Choose your Khasra or B-1 document.'],
      'add-doc': ['कागज़ की साफ़ फ़ोटो लें या फ़ोन से चुनें।', 'Take a clear photo or choose a file from your phone.'],
      'preview-doc': ['अपना कागज़ जाँचें। साफ़ हो तो यही भेजें दबाएँ।', 'Check your document. If clear, tap Send this.'],
      'upload-doc': ['आपका कागज़ भेजा और पढ़ा जा रहा है।', 'Your document is being sent and read.'],
      'confirm-details': ['कागज़ से मिली जानकारी जाँचें। पीले हिस्से पर विशेष ध्यान दें।', 'Check the details read from your paper. Pay attention to yellow boxes.'],
      'missing-info': ['योजना की जाँच के लिए सवाल का जवाब दें।', 'Answer the question to check eligibility.'],
      checking: ['नियमों से आपकी जानकारी की जाँच हो रही है।', 'Checking your details against scheme rules.'],
      result: ['आपकी पात्रता का नतीजा स्क्रीन पर है।', 'Your eligibility result is on screen.'],
      'form-filling': ['आपकी जानकारी से नमूना फ़ॉर्म भरा जा रहा है।', 'Filling the demo form with your details.'],
      'portal-gate': ['अब सरकारी पोर्टल खोलें और OTP या CAPTCHA खुद डालें।', 'Now open the portal and enter OTP or CAPTCHA yourself.'],
      finished: ['आपने बताया कि आवेदन जमा हो गया। आप इसे सेव कर सकते हैं।', 'You confirmed the application was submitted. You can save it now.'],
      applications: ['यहाँ आपके अधूरे और जमा किए गए आवेदन दिखते हैं।', 'Here are your incomplete and submitted applications.'],
      help: ['मदद और पास का CSC केंद्र। यहाँ से कॉल या रास्ता देख सकते हैं।', 'Help and nearby CSC centre. Call or find a centre here.'],
      settings: ['सेटिंग। भाषा, आवाज़ की गति और अक्षरों का आकार बदलें।', 'Settings. Change language, speaking speed, and text size.'],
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
      'form-filling': ['फ़ॉर्म भरना', 'Form filling'],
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
    const target = BACK_MAP[draft.currentScreen] ?? 'home'
    navigate(target)
  }

  function computeVerdict(): EligibilityVerdict {
    const a = draft.missingAnswers
    if (a.q1 === 'unknown' || a.q2 === 'unknown' || a.q3 === 'unknown') {
      return 'unclear'
    }
    if (a.q1 === 'no' || a.q2 === 'no') {
      return 'not_eligible'
    }
    return 'eligible'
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

  return (
    <div className="min-h-screen bg-vn-bg text-vn-text">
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
        <OfflineBanner
          lang={lang}
          onRetry={() => setIsOffline(!navigator.onLine)}
        />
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
              navigate(draft.hasSeenIntro ? 'mobile' : 'intro', {
                lang: chosen,
              })
            }}
          />
        )}

        {screen === 'intro' && (
          <IntroScreen
            lang={lang}
            onSpeak={(txt) => speakText(txt, lang, draft.speakingSpeed)}
            onDone={() =>
              navigate(draft.isSignedIn ? 'home' : 'mobile', {
                hasSeenIntro: true,
              })
            }
          />
        )}

        {screen === 'mobile' && (
          <MobileScreen
            lang={lang}
            initialPhone={draft.phone}
            isOffline={isOffline}
            onSendOtp={(phone, demoMode) => {
              setOtpDemoMode(demoMode)
              navigate('otp', { phone })
            }}
          />
        )}

        {screen === 'otp' && (
          <OtpScreen
            lang={lang}
            phone={draft.phone}
            demoMode={otpDemoMode}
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
            onDecline={() =>
              navigate('help', {
                consentGiven: false,
              })
            }
          />
        )}

        {screen === 'registration' && (
          <RegistrationScreen
            lang={lang}
            step={draft.regStep}
            farmer={draft.farmer}
            onChangeFarmer={(farmer) => setDraft((d) => ({ ...d, farmer }))}
            onStepChange={(regStep) => setDraft((d) => ({ ...d, regStep }))}
            onComplete={() =>
              navigate('home', {
                farmer: { ...draft.farmer, completed: true, isNonFarmer: false },
              })
            }
            onNonFarmer={() =>
              navigate('home', {
                farmer: { ...draft.farmer, completed: true, isNonFarmer: true },
              })
            }
          />
        )}

        {screen === 'home' && (
          <HomeScreen
            lang={lang}
            userName={draft.farmer.fullName}
            unfinishedApp={unfinishedApp}
            onToggleLang={() =>
              setDraft((d) => ({ ...d, lang: d.lang === 'hi' ? 'en' : 'hi' }))
            }
            onStartVoice={() => navigate('listening', { spokenQuery: '' })}
            onOpenCategory={(cat) => {
              if (cat === 'help') {
                navigate('help')
                return
              }
              const ids = SCHEMES.filter((s) => s.category === cat).map((s) => s.id)
              setSchemeFilterIds(ids)
              navigate('schemes')
            }}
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
              const matched = SCHEMES.filter((s) => s.terms.test(text)).map(
                (s) => s.id,
              )
              if (matched.length > 0) {
                setSchemeFilterIds(matched)
                navigate('schemes', { spokenQuery: text })
              } else {
                navigate('not-supported', { spokenQuery: text })
              }
            }}
            onChooseTile={(cat) => {
              if (cat === 'help') {
                navigate('help')
                return
              }
              setSchemeFilterIds(
                SCHEMES.filter((s) => s.category === cat).map((s) => s.id),
              )
              navigate('schemes')
            }}
          />
        )}

        {screen === 'schemes' && (
          <SchemesScreen
            lang={lang}
            schemeIds={schemeFilterIds}
            checkedVerdict={draft.verdict}
            selectedSchemeId={draft.selectedSchemeId}
            onCheckDetailsOrCsc={(target) => navigate(target)}
            onSelectScheme={(schemeId) => {
              const nextApps = upsertIncompleteApp(
                draft,
                schemeId,
                'choose-doc',
                'कागज़ चुनना बाकी',
                'Choose document',
              )
              navigate('choose-doc', {
                selectedSchemeId: schemeId,
                applications: nextApps,
              })
            }}
          />
        )}

        {screen === 'not-supported' && (
          <NotSupportedScreen
            lang={lang}
            onSelectScheme={(schemeId) => {
              setSchemeFilterIds([schemeId])
              navigate('schemes', { selectedSchemeId: schemeId })
            }}
            onHelp={() => navigate('help')}
            onHome={() => navigate('home')}
          />
        )}

        {screen === 'choose-doc' && (
          <ChooseDocumentScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            uploadedDocs={draft.uploadedDocs}
            onSelectDoc={(docKey: DocKey) =>
              navigate('add-doc', { activeDocKey: docKey })
            }
            onContinue={() => navigate('confirm-details')}
          />
        )}

        {screen === 'add-doc' && (
          <AddDocumentScreen
            lang={lang}
            docKey={draft.activeDocKey}
            onFileReady={(meta, previewUrl, issueHint) => {
              setTempDocMeta(meta)
              setTempPreviewUrl(previewUrl)
              setTempIssueHint(issueHint ?? null)
              if (issueHint) {
                setClarityFailures((c) => c + 1)
              }
              navigate('preview-doc')
            }}
            onUseSample={() => {
              setTempDocMeta({
                docKey: draft.activeDocKey,
                fileName: 'sample-khasra.jpg',
                fileType: 'image/jpeg',
                fileSize: 95000,
                isPdf: false,
                pageCount: 1,
                clarityFailures: 0,
              })
              setTempPreviewUrl('')
              setTempIssueHint(null)
              navigate('preview-doc')
            }}
          />
        )}

        {screen === 'preview-doc' && (
          <PreviewScreen
            lang={lang}
            meta={tempDocMeta}
            previewUrl={tempPreviewUrl}
            issueHint={tempIssueHint}
            failures={clarityFailures}
            onSend={() => navigate('upload-doc')}
            onRetake={() => navigate('add-doc')}
            onChangeFile={() => navigate('add-doc')}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'upload-doc' && (
          <UploadReadingScreen
            lang={lang}
            isOffline={isOffline}
            onDone={() => {
              // Discard document photo from memory after reading
              if (tempPreviewUrl) URL.revokeObjectURL(tempPreviewUrl)
              setTempPreviewUrl('')
              const updatedDocs = {
                ...draft.uploadedDocs,
                [draft.activeDocKey]: true,
              }
              const nextApps = upsertIncompleteApp(
                draft,
                draft.selectedSchemeId,
                'confirm-details',
                'कागज़ की जानकारी जाँचें',
                'Confirm document details',
              )
              navigate('confirm-details', {
                uploadedDocs: updatedDocs,
                extracted: {
                  ...SAMPLE_EXTRACTED,
                  uncertainFields: ['landArea'],
                  confirmedFields: [],
                },
                applications: nextApps,
              })
            }}
            onCancel={() => navigate('preview-doc')}
          />
        )}

        {screen === 'confirm-details' && (
          <ConfirmDetailsScreen
            lang={lang}
            extracted={draft.extracted}
            farmer={draft.farmer}
            onChangeExtracted={(extracted) =>
              setDraft((d) => ({ ...d, extracted }))
            }
            onConfirmAll={() => {
              const nextApps = upsertIncompleteApp(
                draft,
                draft.selectedSchemeId,
                'missing-info',
                'सवालों के जवाब बाकी',
                'Answer questions',
              )
              navigate('missing-info', { applications: nextApps })
            }}
          />
        )}

        {screen === 'missing-info' && (
          <MissingInfoScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            answers={draft.missingAnswers}
            onAnswer={(missingAnswers) =>
              setDraft((d) => ({ ...d, missingAnswers }))
            }
            onFinish={() => navigate('checking')}
          />
        )}

        {screen === 'checking' && (
          <CheckingScreen
            lang={lang}
            onDone={() => {
              const verdict = computeVerdict()
              const nextApps = upsertIncompleteApp(
                draft,
                draft.selectedSchemeId,
                'result',
                verdict === 'unclear' ? 'मदद केंद्र से जाँच' : 'नतीजा देखें',
                verdict === 'unclear' ? 'Needs CSC review' : 'View result',
                verdict === 'unclear' ? 'needs_help' : 'incomplete',
              )
              navigate('result', { verdict, applications: nextApps })
            }}
          />
        )}

        {screen === 'result' && (
          <EligibilityResultScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            verdict={draft.verdict || 'eligible'}
            missingAnswers={draft.missingAnswers}
            onSpeak={(txt) => speakText(txt, lang, draft.speakingSpeed)}
            onStartForm={() => navigate('form-filling')}
            onOtherSchemes={() => {
              setSchemeFilterIds(SCHEMES.map((s) => s.id))
              navigate('schemes')
            }}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'form-filling' && (
          <FormFillingScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            farmer={draft.farmer}
            extracted={draft.extracted}
            phone={draft.phone}
            onDone={() => navigate('portal-gate')}
            onStop={() => navigate('result')}
          />
        )}

        {screen === 'portal-gate' && (
          <PortalGateScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            onSubmittedYes={() => navigate('finished')}
            onRetry={() => navigate('form-filling')}
            onHelp={() => navigate('help')}
          />
        )}

        {screen === 'finished' && (
          <FinishedScreen
            lang={lang}
            schemeId={draft.selectedSchemeId}
            onSave={(appNo) => {
              const scheme =
                SCHEMES.find((s) => s.id === draft.selectedSchemeId) ?? SCHEMES[0]
              const others = draft.applications.filter(
                (a) => a.schemeId !== draft.selectedSchemeId,
              )
              const submitted: ApplicationRecord = {
                id: `app-${draft.selectedSchemeId}`,
                schemeId: draft.selectedSchemeId,
                date: new Date().toLocaleDateString(
                  lang === 'hi' ? 'hi-IN' : 'en-IN',
                ),
                status: 'submitted',
                stepLabelHi: 'आवेदन जमा किया',
                stepLabelEn: 'Submitted',
                applicationNumber: appNo,
                resumeScreen: 'finished',
                detailsSummaryHi: `${scheme.docsSummaryHi} · जमा किया`,
                detailsSummaryEn: `${scheme.docsSummaryEn} · Submitted`,
              }
              setDraft((d) => ({
                ...d,
                applications: [submitted, ...others],
              }))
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
            onChangeLang={(nextLang) =>
              setDraft((d) => ({ ...d, lang: nextLang }))
            }
            onChangeSpeed={(speakingSpeed) =>
              setDraft((d) => ({ ...d, speakingSpeed }))
            }
            onChangeTextSize={(textSize) =>
              setDraft((d) => ({ ...d, textSize }))
            }
            onDeleteData={() => void handleClearAllAndReset('language')}
            onSignOut={() => void handleClearAllAndReset('mobile')}
          />
        )}
      </main>

      {showBottomBar && (
        <BottomBar active={screen} onNavigate={navigate} lang={lang} />
      )}
    </div>
  )
}
