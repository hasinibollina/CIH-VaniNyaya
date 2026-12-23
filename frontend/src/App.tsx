import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

const paths: Record<string, string> = {
  home:'M3 10l9-7 9 7v10H3z M9 20v-6h6v6', grid:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z', file:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6', clipboard:'M9 5H5v16h14V5h-4 M9 3h6v5H9z M9 13h6m-6 4h6', help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M9 9a3 3 0 1 1 4 3c-1 .6-1 1-1 2m0 3h.01', mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4m-3 0h6', shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4', arrow:'M4 12h15m-6-6 6 6-6 6', diagonal:'M6 18 18 6M8 6h10v10', globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M2 12h20 M12 2c5 5 5 15 0 20-5-5-5-15 0-20z', user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2', chevron:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6', leaf:'M20 4C8 3 4 8 5 15c1 6 15 8 15-11z M4 21 15 10', rain:'M5 15a4 4 0 1 1 1-8 6 6 0 0 1 11 1 4 4 0 1 1 1 8 M8 17l-2 4m7-4-2 4m7-4-2 4', brief:'M3 7h18v14H3z M8 7V4h8v3 M3 12c6 3 12 3 18 0', speaker:'M3 9h4l5-4v14l-5-4H3z M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12', headset:'M3 13v-1a9 9 0 0 1 18 0v1 M3 13h4v6H3z M17 13h4v6h-4z M21 19c0 2-3 3-6 3', landmark:'M2 9l10-6 10 6z M5 11v7m5-7v7m4-7v7m5-7v7M3 21h18', check:'m4 12 5 5L20 6', upload:'M12 16V4m-5 5 5-5 5 5 M4 16v4h16v-4', search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0z m-1 5 5 5', menu:'M4 6h16M4 12h16M4 18h16', lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

const schemes = [
  { name:'PM-KISAN', hindi:'पीएम-किसान', type:'Income support', typeHi:'आय सहायता', icon:'leaf', color:'bg-[#e9f2df] text-[#356133]', desc:'Income support for eligible landholding farmer families.', descHi:'पात्र भूमिधारक किसान परिवारों के लिए आय सहायता।', url:'https://pmkisan.gov.in/', ref:'PM-KISAN portal → Guidelines → Eligibility and Exclusion Categories', terms:/kisan|income|farmer|किसान|आय/i, question:'Does your family fall under an exclusion listed in the official guidelines?', questionHi:'क्या आपका परिवार आधिकारिक दिशा-निर्देशों में बताए गए किसी अपवर्जन में आता है?' },
  { name:'Pradhan Mantri Fasal Bima Yojana', hindi:'प्रधानमंत्री फसल बीमा योजना', type:'Crop insurance', typeHi:'फसल बीमा', icon:'rain', color:'bg-[#e4eef4] text-[#28586c]', desc:'Insurance cover against crop losses from notified risks.', descHi:'अधिसूचित जोखिमों से फसल के नुकसान पर बीमा सुरक्षा।', url:'https://pmfby.gov.in/', ref:'PMFBY portal → Operational Guidelines → Coverage of Farmers and Crops', terms:/bima|crop|insurance|फसल|बीमा/i, question:'Is your crop and area notified for the current season?', questionHi:'क्या इस मौसम में आपकी फसल और क्षेत्र अधिसूचित हैं?' },
  { name:'Pradhan Mantri MUDRA Yojana', hindi:'प्रधानमंत्री मुद्रा योजना', type:'Small business', typeHi:'छोटा व्यवसाय', icon:'brief', color:'bg-[#f7ebda] text-[#7c4b1e]', desc:'Loans for eligible small businesses and micro-enterprises.', descHi:'पात्र छोटे व्यवसायों और सूक्ष्म उद्यमों के लिए ऋण।', url:'https://www.mudra.org.in/', ref:'MUDRA website → PMMY → Eligible activities', terms:/mudra|business|loan|मुद्रा|व्यवसाय|ऋण/i, question:'Is the loan for an income-generating micro-business?', questionHi:'क्या ऋण आय कमाने वाले छोटे व्यवसाय के लिए है?' },
]

const nav = [
  ['home','home','Dashboard','डैशबोर्ड'], ['schemes','grid','Find schemes','योजनाएँ खोजें'],
  ['documents','file','Check documents','दस्तावेज़ जाँचें'], ['applications','clipboard','My applications','मेरे आवेदन'],
  ['help','help','Help & support','सहायता'],
]
type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> }
type Recognizer = { lang: string; onresult: ((event: SpeechResult) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start(): void; abort(): void }
const panel = 'rounded-2xl border border-civic-line bg-white'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-civic-action px-4 py-2.5 text-sm font-bold text-white hover:bg-civic-navy'
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-civic-control bg-white px-4 py-2.5 text-sm font-bold text-civic-navy hover:bg-civic-wash'
const accessField = 'min-h-11 w-full rounded-lg border border-civic-control bg-white px-3 py-2 text-civic-ink placeholder:text-civic-muted'
const field = `mt-2 ${accessField}`
type Translate = (en:string, hi:string) => string

function AboutUs({ t, onNavigate }: { t:Translate; onNavigate:(page:string)=>void }) {
  const team = [['Mahathi','महती'], ['Hasini','हासिनी'], ['Shiva','शिवा'], ['Susmita','सुस्मिता']]
  const principles = [
    ['mic', 'Use your own language', 'अपनी भाषा में बात करें', 'Ask about schemes by speaking or typing in Hindi or English.', 'हिंदी या अंग्रेज़ी में बोलकर या लिखकर योजनाओं के बारे में पूछें।'],
    ['file', 'Know what to check', 'जानें कि क्या जाँचना है', 'Review sample land records and see which scheme requirements matter.', 'नमूना भूमि रिकॉर्ड देखें और जानें कि योजना की किन शर्तों पर ध्यान देना है।'],
    ['headset', 'Get help from a person', 'किसी व्यक्ति से मदद लें', 'If you’re unsure, a Common Service Centre can help you with the next step.', 'अगर कोई बात स्पष्ट न हो, तो कॉमन सर्विस सेंटर अगले कदम में मदद कर सकता है।'],
  ]
  return <div className="space-y-6">
    <section className="rounded-2xl bg-civic-navy px-6 py-9 text-white sm:px-10 sm:py-12">
      <div className="flex items-center gap-2 text-sm font-bold text-civic-gold"><Icon name="landmark"/>{t('About us','हमारे बारे में')}</div>
      <h1 className="mt-4 max-w-2xl text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{t('Making government schemes easier to understand','सरकारी योजनाओं को समझना आसान बनाना')}</h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-white">{t('VaniNyaya helps smallholder farmers and rural business owners in Central India find schemes, understand who can apply, and prepare for the next step.','VaniNyaya मध्य भारत के छोटे किसानों और ग्रामीण कारोबारियों को योजनाएँ खोजने, पात्रता समझने और अगले कदम की तैयारी करने में मदद करता है।')}</p>
    </section>
    <section aria-labelledby="about-services">
      <h2 id="about-services" className="mb-4 text-2xl font-extrabold tracking-tight">{t('How VaniNyaya helps','VaniNyaya कैसे मदद करता है')}</h2>
      <ul className="grid gap-4 md:grid-cols-3">{principles.map(([icon,title,hi,description,hiDescription])=><li key={icon} className={`${panel} p-5`}>
        <span className="grid size-10 place-items-center rounded-lg bg-civic-wash text-civic-action"><Icon name={icon}/></span>
        <h3 className="mt-3 font-extrabold">{t(title,hi)}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-civic-muted">{t(description,hiDescription)}</p>
      </li>)}</ul>
    </section>
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${panel} p-6`}>
        <h2 className="text-xl font-extrabold">{t('Meet the team','टीम से मिलें')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-civic-muted">{t('Team Love devs created VaniNyaya for Central India Hackathon 4.0.','टीम Love devs ने मध्य भारत हैकाथॉन 4.0 के लिए VaniNyaya बनाया।')}</p>
        <ul className="mt-4 grid grid-cols-2 gap-2">{team.map(([name,hi])=><li key={name} className="rounded-lg bg-civic-canvas px-3 py-2 text-sm font-bold text-civic-navy">{t(name,hi)}</li>)}</ul>
      </section>
      <section className="rounded-2xl border border-civic-line bg-civic-wash p-6">
        <h2 className="text-xl font-extrabold">{t('What this prototype can do','यह प्रोटोटाइप क्या कर सकता है')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-civic-muted">{t('You can try the steps with sample details. VaniNyaya is not an official government portal and does not decide eligibility or submit applications.','आप नमूना विवरण से इन चरणों को आज़मा सकते हैं। VaniNyaya आधिकारिक सरकारी पोर्टल नहीं है। यह पात्रता का फैसला नहीं करता और न ही आवेदन जमा करता है।')}</p>
        <button className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-civic-action hover:underline" onClick={()=>onNavigate('help')}>{t('Get help and support','मदद पाएँ')}<Icon name="arrow" size={17}/></button>
      </section>
    </div>
  </div>
}

function getDisplayName(session: Session | null) {
  if (!session?.user) return ''
  const fullName = session.user.user_metadata?.full_name
  if (typeof fullName === 'string' && fullName.trim()) return fullName.trim()
  return session.user.email ?? ''
}

function CitizenAccess({ signup,t,onNavigate,onAccess }: {
  signup:boolean; t:Translate; onNavigate:(page:string)=>void; onAccess:(session:Session)=>void
}) {
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [visible,setVisible] = useState(false)
  const [issue,setIssue] = useState('')
  const [info,setInfo] = useState('')
  const [busy,setBusy] = useState(false)
  const feedback = useRef<HTMLParagraphElement>(null)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  useEffect(() => { if (issue) feedback.current?.focus() }, [issue])

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const address = email.trim().toLowerCase()
    setIssue('')
    setInfo('')
    setBusy(true)
    try {
      if (signup) {
        const name = String(form.get('name') || '').trim()
        if (!name) { setIssue(t('Enter your full name to create an account.','खाता बनाने के लिए अपना पूरा नाम दर्ज करें।')); return }
        if (password !== form.get('confirmation')) { setIssue(t('The passwords do not match.','दोनों पासवर्ड एक जैसे नहीं हैं।')); return }
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          options: { data: { full_name: name } },
        })
        if (!active.current) return
        if (error) { setIssue(error.message); return }
        if (data.session) {
          onAccess(data.session)
        } else {
          setInfo(t('Account created. Check your email to confirm your address, then sign in.','खाता बन गया। साइन इन करने से पहले अपना ईमेल जाँचें और पते की पुष्टि करें।'))
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: address,
          password,
        })
        if (!active.current) return
        if (error) { setIssue(error.message); return }
        if (data.session) onAccess(data.session)
      }
    } catch {
      if (active.current) setIssue(t('Could not reach the authentication service. Please try again.','प्रमाणीकरण सेवा से संपर्क नहीं हो सका। कृपया फिर कोशिश करें।'))
    } finally {
      if (active.current) setBusy(false)
    }
  }

  return <div className="mx-auto max-w-[1100px]">
    <button className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-civic-action hover:underline" onClick={()=>onNavigate('home')}><span className="rotate-180"><Icon name="arrow" size={17}/></span>{t('Back to dashboard','डैशबोर्ड पर वापस जाएँ')}</button>
    <div className={`${panel} grid overflow-hidden shadow-[0_16px_40px_rgba(20,44,76,.08)] md:grid-cols-[.88fr_1.12fr]`}>
      <div className="relative isolate flex min-h-[240px] flex-col overflow-hidden bg-civic-deep p-6 text-white sm:p-9 md:p-10">
        <img src="/farmer.jpg" alt="" onError={e=>{e.currentTarget.hidden=true}} className="absolute inset-0 -z-20 h-full w-full object-cover object-[72%_center]"/>
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(16,35,62,.98),rgba(16,35,62,.80))] md:bg-[linear-gradient(180deg,rgba(16,35,62,.99)_5%,rgba(16,35,62,.92)_35%,rgba(16,35,62,.28)_100%)]"/>
        <span className="flex items-center gap-2.5 text-sm font-bold text-civic-gold"><Icon name="landmark" size={22}/>{t('VaniNyaya citizen portal','VaniNyaya नागरिक पोर्टल')}</span>
        <p className="mt-6 max-w-[340px] text-3xl leading-tight font-extrabold tracking-tight sm:text-[36px]">{t('Government schemes, made simpler.','सरकारी योजनाएँ, अब आसान।')}</p>
        <p className="mt-3 max-w-[295px] text-sm leading-relaxed text-white">{t('Find benefits, review land records, and see how to apply in your own language.','अपनी भाषा में योजनाएँ खोजें, भूमि रिकॉर्ड जाँचें और आवेदन का तरीका जानें।')}</p>
      </div>
      <div className="px-5 py-7 sm:p-9 lg:px-12">
        <div className="mb-5">
          <div className="mb-3 grid size-11 place-items-center rounded-xl bg-civic-wash text-civic-action"><Icon name={signup?'user':'lock'}/></div>
          <h1 className="text-3xl font-extrabold tracking-tight text-civic-ink">{signup?t('Create an account','खाता बनाएँ'):t('Sign in to VaniNyaya','VaniNyaya में साइन इन करें')}</h1>
          <p className="mt-2 text-sm text-civic-muted">{signup?t('Create your citizen account to save your session.','अपना सत्र सुरक्षित रखने के लिए नागरिक खाता बनाएँ।'):t('Enter your email and password to continue.','आगे बढ़ने के लिए अपना ईमेल और पासवर्ड दर्ज करें।')}</p>
        </div>
        <div id="account-security-notice" className="mb-5 flex gap-2 rounded-lg border border-civic-line bg-civic-wash px-3 py-2.5 text-sm leading-relaxed text-civic-navy"><span className="mt-0.5 shrink-0"><Icon name="shield" size={17}/></span><span><strong>{t('Secure sign-in.','सुरक्षित साइन-इन।')}</strong> {t('Your account is managed with Supabase Authentication and stays signed in across reloads.','आपका खाता Supabase Authentication से सुरक्षित है और रीफ़्रेश करने पर भी लॉग-इन रहता है।')}</span></div>
        <form onSubmit={submit} aria-describedby="account-security-notice" className="space-y-3.5">
          {signup && <label className="grid gap-1.5 text-sm font-bold">{t('Full name','पूरा नाम')}<input className={accessField} name="name" autoComplete="name" maxLength={60} placeholder={t('e.g. Asha Patel','जैसे: आशा पटेल')} required/></label>}
          <label className="grid gap-1.5 text-sm font-bold">{t('Email address','ईमेल पता')}<input className={accessField} type="email" name="email" autoComplete="username" spellCheck={false} maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setIssue('');setInfo('')}} placeholder="you@example.com" required/></label>
          <div>
            <label className="block text-sm font-bold" htmlFor="access-password">{t('Password','पासवर्ड')}</label>
            <div className="relative mt-1.5">
              <input id="access-password" className={`${accessField} pr-16`} name="password" type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?8:undefined} maxLength={128} aria-describedby={signup?'password-hint':undefined} value={password} onChange={e=>{setPassword(e.target.value);setIssue('');setInfo('')}} required/>
              <button className="absolute inset-y-0 right-0 min-w-11 rounded-lg px-3 text-sm font-bold text-civic-action hover:underline" type="button" onClick={()=>setVisible(!visible)} aria-controls="access-password" aria-label={visible?t('Hide password','पासवर्ड छिपाएँ'):t('Show password','पासवर्ड दिखाएँ')}>{visible?t('Hide','छिपाएँ'):t('Show','दिखाएँ')}</button>
            </div>
            {signup && <p id="password-hint" className="mt-1.5 text-sm text-civic-muted">{t('Use at least 8 characters.','कम से कम 8 अक्षर इस्तेमाल करें।')}</p>}
          </div>
          {signup && <label className="grid gap-1.5 text-sm font-bold">{t('Confirm password','पासवर्ड की पुष्टि करें')}<input className={accessField} name="confirmation" autoComplete="new-password" type="password" maxLength={128} required onChange={()=>{setIssue('');setInfo('')}}/></label>}
          {issue && <p ref={feedback} tabIndex={-1} className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800" role="alert">{issue}</p>}
          {info && <p className="rounded-md bg-[#eef4eb] p-3 text-sm font-semibold text-[#214c38]" role="status">{info}</p>}
          <button className={`${primary} min-h-12 w-full disabled:cursor-wait`} disabled={busy}>{busy?t('Please wait…','कृपया प्रतीक्षा करें…'):signup?t('Create account','खाता बनाएँ'):t('Sign in','साइन इन करें')}<Icon name="arrow" size={17}/></button>
        </form>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 border-t border-civic-line pt-2 text-center text-sm text-civic-muted">
          {signup?t('Already have an account?','पहले से खाता है?'):t('New to VaniNyaya?','VaniNyaya पर नए हैं?')}
          <button className="min-h-11 font-extrabold text-civic-action hover:underline" onClick={()=>onNavigate(signup?'login':'signup')}>{signup?t('Sign in','साइन इन करें'):t('Create an account','खाता बनाएँ')}</button>
        </div>
      </div>
    </div>
  </div>
}

export default function App() {
  const [lang,setLang] = useState('en')
  const t = (en:string, hi:string) => lang === 'hi' ? hi : en
  const [page,setPage] = useState('home')
  const [menu,setMenu] = useState(false)
  const [session,setSession] = useState<Session | null>(null)
  const profile = getDisplayName(session)
  const accessPage = page === 'login' || page === 'signup'
  const [imageFailed,setImageFailed] = useState(false)
  const [query,setQuery] = useState('')
  const [intent,setIntent] = useState('')
  const [consent,setConsent] = useState(false)
  const [listening,setListening] = useState(false)
  const [notice,setNotice] = useState('')
  const recognitionRef = useRef<Recognizer | null>(null)
  const heading = useRef<HTMLElement>(null)
  const [selected,setSelected] = useState(0)
  const scheme = schemes[selected]
  const [docStatus,setDocStatus] = useState('')
  const [owner,setOwner] = useState('')
  const [area,setArea] = useState('')
  const [unit,setUnit] = useState('ha')
  const [verified,setVerified] = useState(false)
  const [sample,setSample] = useState(false)
  const [answer,setAnswer] = useState('')
  const [verdict,setVerdict] = useState('')
  const [drafts,setDrafts] = useState<{index:number; owner:string; area:string}[]>([])
  const [gate,setGate] = useState(false)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => {
      listener.subscription.unsubscribe()
      recognitionRef.current?.abort()
    }
  }, [])
  function go(next:string) {
    recognitionRef.current?.abort()
    window.speechSynthesis?.cancel()
    setListening(false); setMenu(false); setNotice(''); setPage(next)
    requestAnimationFrame(() => { window.scrollTo(0,0); heading.current?.focus({preventScroll:true}) })
  }
  async function endSession() {
    await supabase.auth.signOut()
    setSession(null); setDrafts([]); setOwner(''); setArea(''); setVerified(false); setSample(false)
    setDocStatus(''); setIntent(''); setConsent(false); setAnswer(''); setVerdict(''); setGate(false)
    go('login')
  }
  function speak(text:string) {
    if (!window.speechSynthesis) { setNotice(t('Audio is not available in this browser.','इस ब्राउज़र में ऑडियो उपलब्ध नहीं है।')); return }
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(speech)
  }
  function listen(callback:(value:string)=>void) {
    if (!consent) { setNotice(t('Please give permission before using the microphone.','माइक्रोफ़ोन इस्तेमाल करने से पहले अनुमति दें।')); return }
    const browser = window as unknown as { SpeechRecognition?: new()=>Recognizer; webkitSpeechRecognition?: new()=>Recognizer }
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Speech) { setNotice(t('Voice input is not available in this browser. You can type or select an answer instead.','इस ब्राउज़र में बोलकर उत्तर देना उपलब्ध नहीं है। आप लिख सकते हैं या विकल्प चुन सकते हैं।')); return }
    if (listening) { recognitionRef.current?.abort(); setListening(false); return }
    try {
      const recognition = new Speech(); recognitionRef.current = recognition
      recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
      recognition.onresult = e => callback(e.results[0][0].transcript)
      recognition.onerror = () => setNotice(t('Could not hear you. Try again or type your answer.','आवाज़ सुनाई नहीं दी। फिर कोशिश करें या लिखें।'))
      recognition.onend = () => setListening(false)
      recognition.start(); setNotice(''); setListening(true)
    } catch { setNotice(t('Could not start the microphone.','माइक्रोफ़ोन शुरू नहीं हो सका।')) }
  }
  function openScheme(index:number) {
    setSelected(index); setAnswer(''); setVerdict(''); setGate(false); go('eligibility')
  }
  function matchIntent(e:FormEvent) {
    e.preventDefault()
    const index = schemes.findIndex(s => s.terms.test(intent))
    if (index >= 0) openScheme(index)
    else {
      const message = t('This preview covers farm income, crop insurance and small business loans. Choose a scheme below. No document is needed yet.','इस पूर्वावलोकन में कृषि आय, फसल बीमा और छोटे व्यवसाय के ऋण शामिल हैं। नीचे योजना चुनें। अभी दस्तावेज़ की ज़रूरत नहीं है।')
      setNotice(message); if (consent) speak(message)
    }
  }
  const hectares = Number(area) * (unit === 'acre' ? .404686 : 1)
  const docSummary = t(`Recorded name: ${owner || 'not entered'}. Land area: ${hectares.toFixed(2)} hectares.`,`दर्ज नाम: ${owner || 'दर्ज नहीं' }। भूमि क्षेत्र: ${hectares.toFixed(2)} हेक्टेयर।`)
  async function checkPhoto(file?:File) {
    if (!file) return
    setVerified(false); setSample(false); setOwner(''); setArea('')
    const retry = t('Try again with a clear, well-lit photo. Keep the entire document in view and avoid reflections.','साफ़ और अच्छी रोशनी वाली फ़ोटो लें। पूरा दस्तावेज़ दिखाएँ और चमक से बचें।')
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas'); canvas.width = 100; canvas.height = 100
      const ctx = canvas.getContext('2d')
      if (!ctx) { bitmap.close(); throw new Error() }
      ctx.drawImage(bitmap,0,0,100,100)
      const {data} = ctx.getImageData(0,0,100,100)
      const gray = Array.from({length:10000}, (_, i) => .2126 * data[i*4] + .7152 * data[i*4+1] + .0722 * data[i*4+2])
      const bright = gray.filter(v => v > 250).length
      const contrast = gray.reduce((sum,v,i) => sum + (i % 100 ? Math.abs(v-gray[i-1]) : 0),0) / gray.length
      const retake = Math.min(bitmap.width,bitmap.height) < 350 || bright > 9100 || contrast < 2.3
      bitmap.close(); canvas.width = 0; canvas.height = 0
      if (retake) { setDocStatus(retry); if (consent) speak(retry) }
      else setDocStatus(t('Photo passed a basic clarity check. Live text extraction is not connected; enter sample details below.','फ़ोटो ने बुनियादी स्पष्टता जाँच पास की। लाइव टेक्स्ट पहचान जुड़ी नहीं है; नीचे नमूना विवरण भरें।'))
    } catch { setDocStatus(retry); if (consent) speak(retry) }
  }
  function evaluate() {
    setGate(false)
    if (!answer || answer === 'unsure' || (selected === 0 && !verified)) setVerdict('review')
    else setVerdict((selected === 0 ? answer === 'no' : answer === 'yes') ? 'match' : 'no')
  }
  function saveDraft() {
    setDrafts(d => [...d.filter(x => x.index !== selected),{ index:selected, owner: selected === 0 ? owner : '', area: selected === 0 ? `${hectares.toFixed(2)} ha` : '' }])
    setGate(true)
  }
  const verdictText = verdict === 'match'
    ? t('Possible match in this demo','इस डेमो में संभावित पात्रता')
    : verdict === 'no' ? t('This example does not match the criteria','यह उदाहरण मानदंडों से मेल नहीं खाता')
    : t('More information is needed','अधिक जानकारी चाहिए')
  const verdictReason = verdict === 'review' ? t('Confirm the required details or ask a Common Service Centre (CSC) for help.','ज़रूरी जानकारी की पुष्टि करें या कॉमन सर्विस सेंटर (CSC) से मदद लें।') : t('This is a preview of a rule check, not an official decision. Read the official guidelines before applying.','यह नियम जाँच का पूर्वावलोकन है, आधिकारिक निर्णय नहीं। आवेदन से पहले आधिकारिक दिशा-निर्देश पढ़ें।')

  function schemeCards(items = schemes) {
    return <div className="grid gap-4 md:grid-cols-3">{items.map(s => <article key={s.name} className={`${panel} flex flex-col p-5`}>
      <div className="flex flex-wrap items-center gap-3"><span className={`grid size-10 place-items-center rounded-lg ${s.color}`}><Icon name={s.icon} /></span><span className="rounded-full bg-civic-canvas px-3 py-1 text-xs font-bold text-civic-muted">{t(s.type,s.typeHi)}</span></div>
      <h3 className="mt-4 text-[17px] font-extrabold leading-snug text-civic-ink">{t(s.name,s.hindi)}</h3><p className="mt-2 grow text-sm leading-relaxed text-civic-muted">{t(s.desc,s.descHi)}</p>
      <button className="mt-3 inline-flex min-h-11 items-center gap-2 self-start text-sm font-bold text-civic-action hover:underline" onClick={() => openScheme(schemes.indexOf(s))}>{t('View scheme','योजना देखें')}<Icon name="arrow" size={16}/></button>
    </article>)}</div>
  }
  function pageIntro(icon:string,title:string,description:string) {
    return <div className="mb-6"><div className="mb-3 grid size-12 place-items-center rounded-xl bg-civic-wash text-civic-action"><Icon name={icon}/></div><h1 className="text-3xl font-extrabold tracking-tight text-civic-ink">{title}</h1><p className="mt-2 text-civic-muted">{description}</p></div>
  }
  function consentBox() {
    return <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-[#214c38]" checked={consent} onChange={e=>{setConsent(e.target.checked); if (!e.target.checked) recognitionRef.current?.abort()}}/>{t('Allow browser voice input. Your browser may process audio online.','ब्राउज़र में आवाज़ की अनुमति दें। ब्राउज़र ऑडियो को ऑनलाइन प्रोसेस कर सकता है।')}</label>
  }

  let content:ReactNode
  if (accessPage) content = <CitizenAccess key={page} signup={page==='signup'} t={t} onNavigate={go} onAccess={nextSession=>{setSession(nextSession);go('home')}}/>
  else if (page === 'home') content = <>
    <section className="relative isolate min-h-[348px] overflow-hidden rounded-[20px] bg-civic-deep text-white">
      {!imageFailed && <img src="/farmer.jpg" alt="" onError={()=>setImageFailed(true)} className="absolute inset-y-0 right-0 -z-20 hidden h-full w-[65%] object-cover object-[center_43%] sm:block"/>}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#10233e_30%,rgba(16,35,62,.98)_43%,rgba(16,35,62,.83)_58%,transparent_86%)]"/>
      <div className="relative px-6 py-9 sm:max-w-[63%] sm:px-9 lg:px-10 lg:py-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#768da8] bg-civic-navy px-3 py-1.5 text-xs font-bold tracking-[.12em] text-civic-gold"><Icon name="speaker" size={15}/>{t('VOICE-FIRST WELFARE ASSISTANCE','आवाज़ से सरकारी योजना सहायता')}</span>
        <h1 className="mt-4 max-w-[520px] text-[35px] font-extrabold leading-[1.11] tracking-[-.035em] lg:text-[46px]">{t('Government schemes,','सरकारी योजनाएँ,')}<br/><span className="text-civic-gold">{t('made simple.','अब आसान।')}</span></h1>
        <p className="mt-4 max-w-[390px] text-[15px] leading-6 text-white">{t('Find schemes, check if you qualify, and get help applying — in your own language.','योजनाएँ खोजें, अपनी पात्रता जाँचें और आवेदन में मदद पाएँ — अपनी भाषा में।')}</p>
        <div className="mt-6 flex flex-wrap gap-3"><button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-civic-gold px-4 text-sm font-extrabold text-civic-deep hover:bg-civic-cream" onClick={()=>go('voice')}><Icon name="mic" size={18}/>{t('Start voice assistant','आवाज़ से शुरू करें')}</button><button className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-civic-control bg-civic-navy px-4 text-sm font-bold hover:bg-civic-action" onClick={()=>go('schemes')}>{t('Browse schemes','योजनाएँ देखें')}<Icon name="arrow" size={17}/></button></div>
      </div>
    </section>
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-civic-line bg-civic-wash px-4 py-3 text-sm text-civic-muted"><span className="flex items-center gap-2 font-bold text-civic-navy"><Icon name="shield" size={18}/>{t('You stay in control','नियंत्रण आपके हाथ में')}</span><span className="hidden sm:inline" aria-hidden="true">·</span><span>{t('Review your details first. We never ask for your OTP.','पहले अपना विवरण देखें। हम कभी आपका OTP नहीं पूछते।')}</span></div>
    <section className="mt-8"><h2 className="text-2xl font-extrabold tracking-tight text-civic-ink">{t('What would you like to do?','आप क्या करना चाहते हैं?')}</h2><p className="mt-1.5 text-sm text-civic-muted">{t('Choose a service to get started.','शुरू करने के लिए एक सेवा चुनें।')}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">{[
        ['schemes','grid','Find schemes','योजनाएँ खोजें','Explore benefits for farmers and small businesses.','किसानों और छोटे व्यवसायों के लिए लाभ देखें।','bg-civic-wash text-civic-action'],
        ['documents','file','Check documents','दस्तावेज़ जाँचें','Review land record details before you apply.','आवेदन से पहले भूमि रिकॉर्ड का विवरण देखें।','bg-[#eeeafa] text-[#51447b]'],
        ['applications','clipboard','My applications','मेरे आवेदन','View your application drafts and next steps.','आवेदन के मसौदे और अगले चरण देखें।','bg-civic-cream text-[#795124]'],
      ].map(([key,icon,title,hi,description,descHi,color])=><button key={key} onClick={()=>go(key)} className={`${panel} group flex min-h-[142px] flex-col p-5 text-left hover:border-civic-control hover:bg-civic-canvas`}><span className="flex w-full items-center justify-between"><span className={`grid size-[42px] place-items-center rounded-[10px] ${color}`}><Icon name={icon}/></span><span className="text-civic-action group-hover:text-civic-deep"><Icon name="arrow" size={19}/></span></span><span className="mt-3 text-[17px] font-extrabold text-civic-ink">{t(title,hi)}</span><span className="mt-1 text-sm leading-relaxed text-civic-muted">{t(description,descHi)}</span></button>)}</div>
    </section>
    <section className="mt-8"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-2xl font-extrabold tracking-tight text-civic-ink">{t('Popular schemes','लोकप्रिय योजनाएँ')}</h2><p className="mt-1.5 text-sm text-civic-muted">{t('Explore support for your farm or business.','अपने खेत या व्यवसाय के लिए सहायता देखें।')}</p></div><button className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-civic-action hover:underline" onClick={()=>go('schemes')}>{t('View all schemes','सभी योजनाएँ देखें')}<Icon name="arrow" size={16}/></button></div>{schemeCards()}</section>
  </>
  else if (page === 'about') content = <AboutUs t={t} onNavigate={go}/>
  else if (page === 'schemes') {
    const results = schemes.filter(s => [s.name,s.hindi,s.type,s.typeHi,s.desc,s.descHi].some(text=>text.toLowerCase().includes(query.trim().toLowerCase())))
    content = <>{pageIntro('grid',t('Find schemes','योजनाएँ खोजें'),t('Find public benefits for your farm or small business.','अपने खेत या छोटे व्यवसाय के लिए सरकारी लाभ खोजें।'))}<label className="mb-5 block max-w-xl text-sm font-bold">{t('Search by name or benefit','नाम या लाभ से खोजें')}<span className="relative block"><span className="absolute bottom-3 left-3 text-[#435e50]"><Icon name="search" size={17}/></span><input className={`${field} pl-9`} type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Try crop insurance','फ़सल बीमा खोजें')}/></span></label><p className="mb-3 text-sm text-[#526359]" aria-live="polite">{t(`${results.length} schemes found`,`${results.length} योजनाएँ मिलीं`)}</p>{results.length ? schemeCards(results) : <div className={`${panel} p-5`}>{t('No matching schemes. Try a different search.','कोई योजना नहीं मिली। कोई दूसरा शब्द खोजें।')}</div>}</>
  } else if (page === 'voice') content = <>{pageIntro('mic',t('Voice assistant','आवाज़ सहायक'),t('Ask about farm income, crop insurance or small business loans.','कृषि आय, फसल बीमा या छोटे व्यवसाय के ऋण के बारे में पूछें।'))}<form className={`${panel} max-w-2xl space-y-4 p-5 sm:p-7`} onSubmit={matchIntent}>{consentBox()}<button type="button" className={primary} onClick={()=>listen(setIntent)}><Icon name="mic"/>{listening ? t('Stop listening','सुनना बंद करें') : t('Use microphone','माइक्रोफ़ोन इस्तेमाल करें')}</button><label className="block text-sm font-bold">{t('Or type what you need','या अपनी ज़रूरत लिखें')}<input className={field} value={intent} onChange={e=>setIntent(e.target.value)} required placeholder={t('e.g. I need crop insurance','जैसे: मुझे फसल बीमा चाहिए')}/></label><button className={secondary}>{t('Find a matching scheme','संबंधित योजना खोजें')}<Icon name="arrow" size={16}/></button></form>{notice && <div className={`${panel} mt-4 p-5`} role="status"><p>{notice}</p><button className={`${secondary} mt-3`} onClick={()=>go('schemes')}>{t('Browse supported schemes','उपलब्ध योजनाएँ देखें')}</button></div>}</>
  else if (page === 'documents') content = <>{pageIntro('file',t('Check land records','भूमि रिकॉर्ड जाँचें'),t('Try the document review steps with a sample. Do not upload sensitive records in this preview.','नमूने के साथ दस्तावेज़ जाँच के चरण आज़माएँ। इस पूर्वावलोकन में संवेदनशील रिकॉर्ड अपलोड न करें।'))}<div className="grid gap-4 lg:grid-cols-2">
    <section className={`${panel} p-5`}><h2 className="text-lg font-extrabold">{t('1. Check photo quality','1. फ़ोटो की गुणवत्ता जाँचें')}</h2><p className="my-3 text-sm text-[#526359]">{t('An image is checked on this device and not saved. Live document extraction is not connected.','फ़ोटो इसी डिवाइस पर जाँची जाती है और सहेजी नहीं जाती। लाइव दस्तावेज़ पहचान जुड़ी नहीं है।')}</p><label className="block text-sm font-bold">{t('Choose a test image','टेस्ट फ़ोटो चुनें')}<input className={`${field} file:mr-3 file:rounded-sm file:border-none file:bg-[#e8f0e8] file:px-2 file:py-1 file:font-bold file:text-[#214c38]`} type="file" accept="image/*" onChange={e=>{void checkPhoto(e.target.files?.[0]); e.currentTarget.value=''}}/></label><button className={`${secondary} mt-4`} type="button" onClick={()=>{setOwner('Asha Patel');setArea('2.5');setUnit('acre');setSample(true);setVerified(false);setDocStatus(t('Sample fields loaded. Please review them before confirming.','नमूना फ़ील्ड भर दिए गए हैं। पुष्टि करने से पहले उन्हें जाँचें।'))}}>{t('Use a sample record','नमूना रिकॉर्ड इस्तेमाल करें')}</button>{docStatus && <p className="mt-4 rounded-lg bg-[#eef4eb] p-3 text-sm" role="status">{docStatus}</p>}{consentBox()}</section>
    <form className={`${panel} space-y-3 p-5`} onSubmit={e=>{e.preventDefault();setVerified(true);setVerdict('')}}><h2 className="text-lg font-extrabold">{t('2. Confirm the details','2. विवरण की पुष्टि करें')}</h2><label className="block text-sm font-bold">{t('Name listed on the record','रिकॉर्ड में दर्ज नाम')}<input required className={field} value={owner} onChange={e=>{setOwner(e.target.value);setVerified(false)}}/></label><div className="grid grid-cols-2 gap-3"><label className="text-sm font-bold">{t('Land area','भूमि क्षेत्र')}<input required className={field} type="number" min="0.01" step="any" value={area} onChange={e=>{setArea(e.target.value);setVerified(false)}}/></label><label className="text-sm font-bold">{t('Unit','इकाई')}<select className={field} value={unit} onChange={e=>{setUnit(e.target.value);setVerified(false)}}><option value="ha">{t('Hectares','हेक्टेयर')}</option><option value="acre">{t('Acres','एकड़')}</option></select></label></div>{sample && !verified && <p className="text-sm font-semibold text-[#79511d]">{t('Sample review flag: land area confidence is below 85%. Check this field.','नमूना जाँच: भूमि क्षेत्र की पहचान 85% से कम है। इस फ़ील्ड को जाँचें।')}</p>}{area && <p className="text-sm">{t('Land area in hectares','हेक्टेयर में भूमि क्षेत्र')}: {hectares.toFixed(2)}</p>}<div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={()=>speak(docSummary)}><Icon name="speaker" size={17}/>{t('Listen to details','विवरण सुनें')}</button><button className={primary}>{t('Confirm details','विवरण की पुष्टि करें')}</button></div>{verified && <p role="status" className="text-sm font-bold text-[#28593f]">{t('Details confirmed for this session.','इस सत्र के लिए विवरण की पुष्टि हो गई।')}</p>}</form>
  </div><button className={`${secondary} mt-5`} onClick={()=>openScheme(selected)}>{t('Continue to eligibility','पात्रता जाँच पर जाएँ')}<Icon name="arrow" size={17}/></button></>
  else if (page === 'eligibility') content = <>{pageIntro(scheme.icon,t(scheme.name,scheme.hindi),t(scheme.desc,scheme.descHi))}<div className="grid gap-4 lg:grid-cols-[1fr_.75fr]"><section className={`${panel} space-y-4 p-5 sm:p-7`}><h2 className="text-xl font-extrabold">{t('Check if you may qualify','अपनी संभावित पात्रता जाँचें')}</h2>
    {selected === 0 && <div className="rounded-lg bg-[#eff4ed] p-3 text-sm"><p>{verified ? docSummary : t('First confirm the details from your land record.','पहले अपने भूमि रिकॉर्ड का विवरण जाँचें।')}</p><button className="min-h-11 font-bold text-[#214c38] underline" onClick={()=>go('documents')}>{t('Review land record','भूमि रिकॉर्ड जाँचें')}</button></div>}
    <fieldset><legend className="mb-2 text-sm font-bold">{t(scheme.question,scheme.questionHi)}</legend><div className="flex flex-wrap gap-2">{[['yes','Yes','हाँ'],['no','No','नहीं'],['unsure','Not sure','पता नहीं']].map(([value,en,hi])=><label key={value} className={`${answer===value ? 'border-[#37634b] bg-[#edf4ed]' : 'border-[#d5e0d5]'} flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm`}><input type="radio" name="answer" value={value} className="accent-[#214c38]" checked={answer===value} onChange={()=>{setAnswer(value);setVerdict('')}}/>{t(en,hi)}</label>)}</div></fieldset>
    {consentBox()}<div className="flex flex-wrap gap-2"><button className={secondary} onClick={()=>speak(t(scheme.question,scheme.questionHi))}><Icon name="speaker" size={17}/>{t('Hear question','सवाल सुनें')}</button><button className={secondary} onClick={()=>listen(value=>{setAnswer(/^(yes|हाँ|हां)\b|^(हाँ|हां)/i.test(value)?'yes':/^(no\b|नहीं)/i.test(value)?'no':'unsure');setVerdict('')})}><Icon name="mic" size={17}/>{listening ? t('Stop listening','सुनना बंद करें') : t('Say answer','बोलकर जवाब दें')}</button><button className={primary} onClick={evaluate}>{t('Check eligibility','पात्रता जाँचें')}</button></div>
    {verdict && <div className="space-y-3 rounded-xl border border-[#d4e2d4] bg-[#f1f6ee] p-4" role="status"><h3 className="font-extrabold">{verdictText}</h3><p className="text-sm">{verdictReason}</p><button className={secondary} onClick={()=>speak(`${verdictText}. ${verdictReason} ${scheme.ref}`)}><Icon name="speaker" size={17}/>{t('Hear result and source','नतीजा और स्रोत सुनें')}</button> <button className={primary} onClick={verdict==='match' ? saveDraft : ()=>go('help')}>{verdict==='match' ? t('Prepare a draft','मसौदा तैयार करें') : t('Get human help','किसी व्यक्ति से मदद लें')}</button>{gate && verdict==='match' && <div className="border-t border-[#cbdccc] pt-3"><p className="flex items-center gap-2 text-sm font-bold"><Icon name="lock" size={17}/>{t('Draft ready. You complete OTP or CAPTCHA yourself.','मसौदा तैयार है। OTP या CAPTCHA आप खुद पूरा करें।')}</p><p className="mt-2 text-sm">{t('Nothing has been submitted or filled on the government portal.','सरकारी पोर्टल पर कुछ भी भरा या जमा नहीं किया गया है।')}</p><button className="min-h-11 text-sm font-bold underline" onClick={()=>go('applications')}>{t('View draft','मसौदा देखें')}</button></div>}</div>}
  </section><aside className={`${panel} h-fit p-5`}><h2 className="text-lg font-extrabold">{t('Official source','आधिकारिक स्रोत')}</h2><p className="mt-2 text-sm leading-relaxed text-[#526359]">{scheme.ref}</p><a className="mt-2 flex min-h-11 items-center gap-2 text-sm font-bold text-[#255740] underline" href={scheme.url} target="_blank" rel="noreferrer">{t('Open official scheme website','आधिकारिक योजना वेबसाइट खोलें')}<Icon name="diagonal" size={16}/></a><p className="text-sm leading-relaxed text-[#526359]">{t('Demo rules only. Exact clause-level verification is not connected.','केवल डेमो नियम। सटीक धारा की जाँच अभी जुड़ी नहीं है।')}</p></aside></div></>
  else if (page==='applications') content = <>{pageIntro('clipboard',t('My applications','मेरे आवेदन'),t('Review drafts prepared in this session. No applications have been submitted.','इस सत्र में बने मसौदे देखें। कोई आवेदन जमा नहीं किया गया है।'))}{drafts.length ? <div className="grid gap-4 md:grid-cols-2">{drafts.map(d=><article key={d.index} className={`${panel} space-y-2 p-5`}><span className="rounded-full bg-[#e8f1e6] px-3 py-1 text-xs font-bold">{t('Session draft','सत्र का मसौदा')}</span><h2 className="text-lg font-extrabold">{t(schemes[d.index].name,schemes[d.index].hindi)}</h2>{d.owner && <p className="text-sm">{t('Landholder','भूमिधारक')}: {d.owner} · {d.area}</p>}<p className="text-sm">{t('Continue on the official site and complete any identity checks yourself.','आधिकारिक वेबसाइट पर आगे बढ़ें और पहचान जाँच खुद पूरी करें।')}</p><a className={secondary} href={schemes[d.index].url} target="_blank" rel="noreferrer">{t('Open official site','आधिकारिक वेबसाइट खोलें')}<Icon name="diagonal" size={16}/></a></article>)}</div> : <div className={`${panel} p-7`}><h2 className="text-xl font-extrabold">{t('No drafts yet','अभी कोई मसौदा नहीं')}</h2><p className="my-3 text-sm">{t('Pick a scheme and try its eligibility check to prepare a draft.','मसौदा बनाने के लिए योजना चुनें और पात्रता जाँच करें।')}</p><button className={primary} onClick={()=>go('schemes')}>{t('Find schemes','योजनाएँ खोजें')}</button></div>}</>
  else if (page==='profile') content = <div className="max-w-lg">{pageIntro('user',t('Your citizen profile','आपकी नागरिक प्रोफ़ाइल'),t('Signed in with Supabase Authentication.','Supabase Authentication से साइन इन।'))}<div className={`${panel} p-6`}><h2 className="text-xl font-extrabold break-words">{profile || t('Guest','अतिथि')}</h2>{session?.user.email && <p className="mt-1 text-sm text-civic-muted">{session.user.email}</p>}<button className={`${primary} mt-4`} onClick={()=>{void endSession()}}>{t('Sign out','साइन आउट करें')}</button></div></div>
  else content = <>{pageIntro('headset',t('Help & support','सहायता'),t('Get help from a person when information is unclear.','जानकारी स्पष्ट न हो तो किसी व्यक्ति से मदद लें।'))}<div className="grid gap-4 lg:grid-cols-2"><section className={`${panel} p-6`}><h2 className="text-xl font-extrabold">{t('Visit a Common Service Centre','कॉमन सर्विस सेंटर जाएँ')}</h2><p className="my-3 text-sm">{t('Ask the CSC desk which documents your scheme needs. Useful items to bring:','CSC डेस्क से पूछें कि आपकी योजना के लिए कौन से दस्तावेज़ चाहिए। ये चीज़ें साथ रखें:')}</p><ul className="list-disc space-y-2 pl-5 text-sm">{[[ 'Scheme name and any application reference','योजना का नाम और आवेदन संख्या (यदि हो)'],['A clear copy of your land record, if applicable','भूमि रिकॉर्ड की साफ़ कॉपी, यदि लागू हो'],['Whatever proof the official scheme lists','आधिकारिक योजना में बताए गए प्रमाण']].map(([en,hi])=><li key={en}>{t(en,hi)}</li>)}</ul><a className={`${secondary} mt-4`} href="https://locator.csccloud.in/" target="_blank" rel="noreferrer">{t('Find a CSC','CSC खोजें')}<Icon name="diagonal" size={16}/></a></section><section className={`${panel} p-6`}><h2 className="text-xl font-extrabold">{t('About this preview','इस पूर्वावलोकन के बारे में')}</h2>{[[ 'Are my details saved?', 'क्या मेरा विवरण सहेजा जाता है?', 'Drafts and demo details stay in this open page and reset on reload. Browser voice recognition may use a network service.','मसौदे और डेमो विवरण इसी पेज पर रहते हैं। पेज रीफ़्रेश करने पर हट जाते हैं। आवाज़ पहचान ब्राउज़र की ऑनलाइन सेवा इस्तेमाल कर सकती है।'],['Is this an official decision?','क्या यह आधिकारिक निर्णय है?','No. The official scheme website or a CSC can confirm the current criteria and application process.','नहीं। मौजूदा नियम और आवेदन प्रक्रिया की पुष्टि आधिकारिक वेबसाइट या CSC से करें।'],['What is planned for the pilot?','पायलट में क्या योजना है?','The pilot will measure extraction accuracy, decision accuracy, time to complete an application, and task completion. More languages and document types are planned.','पायलट में जानकारी निकालने और पात्रता निर्णय की सटीकता, आवेदन में लगा समय और काम पूरा होने की दर मापी जाएगी। आगे और भाषाएँ व दस्तावेज़ जोड़े जाएँगे।']].map(([en,hi,a,b])=><details key={en} className="mt-2 border-b border-[#dce4d9]"><summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">{t(en,hi)}</summary><p className="pb-3 text-sm leading-relaxed text-[#526359]">{t(a,b)}</p></details>)}</section></div></>

  return <div lang={lang} className="min-h-screen bg-civic-canvas text-civic-ink">
    <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:p-3">{t('Skip to content','मुख्य सामग्री पर जाएँ')}</a>
    <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-1 border-b border-civic-line bg-white px-2 sm:gap-3 sm:px-7">
      <div className="flex items-center gap-1 sm:gap-3">{!accessPage && <button className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-civic-wash lg:hidden" aria-label={t('Toggle navigation','नेविगेशन खोलें या बंद करें')} aria-expanded={menu} aria-controls="navigation" onClick={()=>setMenu(!menu)}><Icon name="menu"/></button>}<button className="flex min-h-11 items-center gap-2.5 text-left" onClick={()=>go('home')}><span className={`${accessPage?'grid':'hidden min-[440px]:grid'} size-10 shrink-0 place-items-center rounded-[10px] bg-civic-navy text-civic-gold`}><Icon name="landmark" size={23}/></span><span><span className="block text-lg leading-tight font-extrabold tracking-tight text-civic-ink sm:text-xl">VaniNyaya</span><span className="hidden text-sm text-civic-muted sm:block">{t('Citizen welfare assistant','नागरिक कल्याण सहायक')}</span></span></button></div>
      <div className="flex items-center gap-2 sm:gap-3"><label className="flex min-h-11 items-center gap-1 rounded-lg border border-civic-line px-2 text-sm font-bold text-civic-navy sm:gap-2 sm:px-3"><span className="hidden sm:inline"><Icon name="globe" size={17}/></span><select aria-label={t('Language','भाषा')} className="min-h-11 cursor-pointer bg-white" value={lang} onChange={e=>setLang(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option></select></label>
        {!accessPage && <>{!profile && <button className={`${secondary} hidden sm:inline-flex`} onClick={()=>go('signup')}>{t('Sign up','खाता बनाएँ')}</button>}<button className={`${primary} max-w-[115px] !px-2 sm:max-w-48 sm:!px-4`} onClick={()=>go(profile?'profile':'login')}><span className="hidden min-[360px]:inline"><Icon name="user" size={17}/></span><span className="truncate">{profile || t('Sign in','साइन इन')}</span></button></>}
      </div>
    </header>
    <div className="mx-auto flex max-w-[1760px]">
      {!accessPage && <aside id="navigation" className={`${menu ? 'fixed inset-x-0 top-[76px] z-10 block border-b shadow-lg' : 'hidden'} border-civic-line bg-white lg:sticky lg:top-[76px] lg:flex lg:h-[calc(100dvh-76px)] lg:w-[244px] lg:shrink-0 lg:flex-col lg:border-r`}>
        <nav aria-label={t('Main navigation','मुख्य नेविगेशन')} className="p-4 lg:px-4 lg:pt-7"><div className="mb-3 px-3 text-xs font-extrabold tracking-[.16em] text-civic-muted">{t('CITIZEN SERVICES','नागरिक सेवाएँ')}</div>{nav.map(([key,icon,en,hi])=><button aria-current={page===key?'page':undefined} key={key} onClick={()=>go(key)} className={`${page===key ? 'bg-civic-wash font-extrabold text-civic-navy' : 'font-semibold text-civic-muted hover:bg-civic-canvas'} mb-1.5 flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-sm`}><Icon name={icon} size={18}/><span className="grow">{t(en,hi)}</span>{page===key&&<Icon name="chevron" size={14}/>}</button>)}</nav>
        <div className="mx-4 mt-auto mb-5 hidden rounded-xl border border-civic-line bg-civic-canvas p-3.5 lg:block"><span className="grid size-9 place-items-center rounded-lg bg-civic-wash text-civic-action"><Icon name="headset" size={18}/></span><p className="mt-2 text-sm font-extrabold">{t('Need a helping hand?','मदद चाहिए?')}</p><p className="mt-1 text-sm leading-snug text-civic-muted">{t('Get help at a Common Service Centre near you.','अपने नज़दीकी कॉमन सर्विस सेंटर से मदद पाएँ।')}</p><button className="mt-1 flex min-h-11 items-center gap-2 text-sm font-bold text-civic-action hover:underline" onClick={()=>go('help')}>{t('Get support','सहायता पाएँ')}<Icon name="arrow" size={15}/></button></div>
      </aside>}
      <main id="content" ref={heading} tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-8 outline-none sm:px-7 lg:px-8">
        <div className="mx-auto max-w-[1180px]">
          {!accessPage && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-civic-muted"><div className="flex items-center gap-2"><Icon name="home" size={16}/><Icon name="chevron" size={13}/><span>{nav.find(n=>n[0]===page)?.[lang==='hi'?3:2] || (page==='about'?t('About us','हमारे बारे में'):page==='profile'?t('Citizen profile','नागरिक प्रोफ़ाइल'):page==='eligibility'?t('Scheme details','योजना विवरण'):t('Voice assistant','आवाज़ सहायक'))}</span></div></div>}
          {content}
          {notice && page !== 'voice' && <p className="mt-3 text-sm" role="status">{notice}</p>}
          <footer className={`${accessPage?'mx-auto max-w-[1100px]':''} mt-8 flex flex-wrap items-center justify-between gap-x-4 border-t border-civic-line pt-3 text-sm text-civic-muted`}>
            <div className="py-2"><p className="font-bold text-civic-ink">{t('VaniNyaya · Citizen welfare assistant','VaniNyaya · नागरिक कल्याण सहायक')}</p></div>
            <nav aria-label={t('Footer navigation','फ़ुटर नेविगेशन')}><button aria-current={page==='about'?'page':undefined} className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 font-bold text-civic-action hover:bg-civic-wash hover:underline" onClick={()=>go('about')}>{t('About us','हमारे बारे में')}<Icon name="arrow" size={16}/></button></nav>
          </footer>
        </div>
      </main>
    </div>
  </div>
}
