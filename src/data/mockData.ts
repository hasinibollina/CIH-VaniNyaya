import type {
  DocKey,
  DraftState,
  ErrorCode,
  ExtractedDocDetails,
  ExtractionResponsePayload,
} from '../types'

export interface SchemeQuestion {
  key: 'q1' | 'q2' | 'q3'
  textHi: string
  textEn: string
}

export interface SchemeInfo {
  id: string
  category: 'farming' | 'business'
  nameHi: string
  nameEn: string
  benefitHi: string
  benefitEn: string
  whoHi: string
  whoEn: string
  requiredDocs: DocKey[]
  docsSummaryHi: string
  docsSummaryEn: string
  missingDefaultHi: string
  missingDefaultEn: string
  nextStepHi: string
  nextStepEn: string
  dateChecked: string
  portalUrl: string
  terms: RegExp
  ruleClause: string
  ruleTextHi: string
  ruleTextEn: string
  ruleSource: string
  questions: SchemeQuestion[]
  demoFields: Array<{ labelHi: string; labelEn: string; valueFrom: 'name' | 'village' | 'khasra' | 'area' | 'phone' }>
}

export const SCHEMES: SchemeInfo[] = [
  {
    id: 'pm-kisan',
    category: 'farming',
    nameHi: 'प्रधानमंत्री किसान सम्मान निधि',
    nameEn: 'PM-KISAN Samman Nidhi',
    benefitHi: 'आर्थिक सहायता — हर साल ₹6,000 तीन किस्तों में',
    benefitEn: 'Income support — ₹6,000 per year in three instalments',
    whoHi: 'जिन किसान परिवारों के नाम खेती की ज़मीन है',
    whoEn: 'Landholding farmer families with cultivable land',
    requiredDocs: ['khasra', 'b1'],
    docsSummaryHi: 'खसरा, B-1 (खतौनी)',
    docsSummaryEn: 'Khasra, B-1 (Khatauni)',
    missingDefaultHi: 'ज़मीन के कागज़ और जानकारी की पुष्टि',
    missingDefaultEn: 'Land record check and confirmation',
    nextStepHi: 'कागज़ डालें',
    nextStepEn: 'Add land document',
    dateChecked: '15 Dec 2026',
    portalUrl: 'https://pmkisan.gov.in/',
    terms: /kisan|kheti|farm|income|land|zameen|किसान|खेती|ज़मीन|आर्थिक|मदद|पैसा/i,
    ruleClause: 'PM-KISAN Guidelines § 2 & § 4 (Landholding & Exclusions)',
    ruleTextHi:
      'पात्र भूमिधारक किसान परिवार, जिनके नाम पर खेती योग्य ज़मीन दर्ज है और जो उच्च-आय या सरकारी सेवा अपवर्जन श्रेणी में नहीं आते, इस सहायता के लिए आवेदन कर सकते हैं।',
    ruleTextEn:
      'Landholding farmer families with cultivable land in their name who do not fall under institutional, higher-income, or government-service exclusions may apply.',
    ruleSource: 'pmkisan.gov.in — Official Operational Guidelines',
    questions: [
      {
        key: 'q1',
        textHi: 'क्या आपके नाम या परिवार के नाम खेती की ज़मीन दर्ज है?',
        textEn: 'Is cultivable land recorded in your name or your family’s name?',
      },
      {
        key: 'q2',
        textHi: 'क्या घर में कोई व्यक्ति पक्की सरकारी नौकरी या आयकर भरने वालों में नहीं है?',
        textEn: 'Are all family members outside regular government service and income-tax payers?',
      },
      {
        key: 'q3',
        textHi: 'क्या आपके बैंक खाते से मोबाइल और आधार जुड़ा है?',
        textEn: 'Is your bank account linked with your mobile number and Aadhaar?',
      },
    ],
    demoFields: [
      { labelHi: 'किसान का नाम', labelEn: 'Farmer name', valueFrom: 'name' },
      { labelHi: 'गाँव / पता', labelEn: 'Village / Address', valueFrom: 'village' },
      { labelHi: 'खसरा नंबर', labelEn: 'Khasra number', valueFrom: 'khasra' },
      { labelHi: 'ज़मीन का रकबा', labelEn: 'Land area', valueFrom: 'area' },
      { labelHi: 'मोबाइल नंबर', labelEn: 'Mobile number', valueFrom: 'phone' },
    ],
  },
  {
    id: 'pmfby',
    category: 'farming',
    nameHi: 'प्रधानमंत्री फसल बीमा योजना',
    nameEn: 'Pradhan Mantri Fasal Bima Yojana',
    benefitHi: 'फसल खराब होने पर बीमा की भरपाई',
    benefitEn: 'Insurance cover against crop loss from weather or pests',
    whoHi: 'अधिसूचित इलाके में फसल बोने वाले किसान (बटाईदार भी)',
    whoEn: 'Farmers growing notified crops in notified areas, including sharecroppers',
    requiredDocs: ['khasra'],
    docsSummaryHi: 'खसरा',
    docsSummaryEn: 'Khasra',
    missingDefaultHi: 'खसरा और बोई गई फसल की जानकारी',
    missingDefaultEn: 'Khasra and sown crop details',
    nextStepHi: 'खसरा डालें',
    nextStepEn: 'Add Khasra',
    dateChecked: '15 Dec 2026',
    portalUrl: 'https://pmfby.gov.in/',
    terms: /fasal|bima|crop|insurance|rain|weather|फसल|बीमा|बारिश|नुकसान/i,
    ruleClause: 'PMFBY Revised Guidelines § 3.1 (Coverage of Farmers)',
    ruleTextHi:
      'अधिसूचित क्षेत्र में अधिसूचित फसल उगाने वाले सभी किसान, जिनमें किराये या बटाई पर खेती करने वाले किसान भी शामिल हैं, फसल बीमा के पात्र हो सकते हैं।',
    ruleTextEn:
      'All farmers including sharecroppers and tenant farmers growing notified crops in notified areas are eligible for crop insurance coverage.',
    ruleSource: 'pmfby.gov.in — Operational Guidelines',
    questions: [
      {
        key: 'q1',
        textHi: 'क्या आपने इस मौसम में फसल बोई है?',
        textEn: 'Have you sown a crop in the current season?',
      },
      {
        key: 'q2',
        textHi: 'क्या आपकी फसल आपके जिले की बीमा सूची में शामिल है?',
        textEn: 'Is your crop included in your district’s notified crop list?',
      },
      {
        key: 'q3',
        textHi: 'क्या अभी बीमा कराने की आखिरी तारीख बाकी है?',
        textEn: 'Is the enrolment window still open for this season?',
      },
    ],
    demoFields: [
      { labelHi: 'किसान का नाम', labelEn: 'Farmer name', valueFrom: 'name' },
      { labelHi: 'गाँव / पता', labelEn: 'Village / Address', valueFrom: 'village' },
      { labelHi: 'खसरा नंबर', labelEn: 'Khasra number', valueFrom: 'khasra' },
      { labelHi: 'ज़मीन का रकबा', labelEn: 'Land area', valueFrom: 'area' },
    ],
  },
  {
    id: 'pmmy',
    category: 'business',
    nameHi: 'प्रधानमंत्री मुद्रा योजना',
    nameEn: 'Pradhan Mantri MUDRA Yojana',
    benefitHi: 'छोटे काम-धंधे के लिए बिना गारंटी कर्ज़',
    benefitEn: 'Collateral-free loan for small businesses and micro-enterprises',
    whoHi: 'दुकान, कारीगरी, पशुपालन या छोटा कारोबार करने वाले लोग',
    whoEn: 'Small shopkeepers, artisans, dairy/livestock or rural micro-business owners',
    requiredDocs: ['b1'],
    docsSummaryHi: 'B-1 (या काम का पता प्रमाण)',
    docsSummaryEn: 'B-1 (or address proof)',
    missingDefaultHi: 'कारोबार और पते की जानकारी',
    missingDefaultEn: 'Business activity and address details',
    nextStepHi: 'कागज़ डालें',
    nextStepEn: 'Add document',
    dateChecked: '15 Dec 2026',
    portalUrl: 'https://www.mudra.org.in/',
    terms: /mudra|business|shop|loan|karobar|dukan|मुद्रा|कारोबार|व्यवसाय|दुकान|कर्ज़|लोन/i,
    ruleClause: 'PMMY Scheme Circular — Micro & Small Non-Farm Enterprises',
    ruleTextHi:
      'आय कमाने वाले छोटे गैर-कृषि या कृषि-सहायक कारोबार (जैसे दुकान, सिलाई, डेयरी, मरम्मत) के लिए शिशु, किशोर और तरुण श्रेणी में ऋण मिल सकता है।',
    ruleTextEn:
      'Income-generating micro-enterprises in manufacturing, trading, services, or allied farm activities may apply under Shishu, Kishore, or Tarun categories.',
    ruleSource: 'mudra.org.in — PMMY Scheme Guidelines',
    questions: [
      {
        key: 'q1',
        textHi: 'क्या यह कर्ज़ किसी छोटे कारोबार या काम-धंधे के लिए है?',
        textEn: 'Is this loan for an income-generating small business or trade?',
      },
      {
        key: 'q2',
        textHi: 'क्या आपके नाम पर पहले कोई बकाया बैंक कर्ज़ बाकी नहीं है?',
        textEn: 'Are you free of any overdue default with a bank or lender?',
      },
      {
        key: 'q3',
        textHi: 'क्या आपके पास पहचान और काम के पते का कागज़ है?',
        textEn: 'Do you have identity and business address documents ready?',
      },
    ],
    demoFields: [
      { labelHi: 'आवेदक का नाम', labelEn: 'Applicant name', valueFrom: 'name' },
      { labelHi: 'गाँव / पता', labelEn: 'Village / Address', valueFrom: 'village' },
      { labelHi: 'मोबाइल नंबर', labelEn: 'Mobile number', valueFrom: 'phone' },
    ],
  },
]

export const LOCATION_TREE: Record<
  string,
  Record<string, Record<string, string[]>>
> = {
  'मध्य प्रदेश (Madhya Pradesh)': {
    'सीहोर (Sehore)': {
      'आष्टा (Ashta)': ['अमलाहा (Amlaha)', 'कोठरी (Kothri)', 'मैना (Maina)', 'खजूरिया (Khajuriya)', 'बमूलिया (Bamuliya)'],
      'बुदनी (Budni)': ['रेहटी (Rehti)', 'शाहगंज (Shahganj)', 'बकतरा (Baktra)', 'दोबी (Dobi)'],
      'इछावर (Ichhawar)': ['भाऊखेड़ी (Bhaukhedi)', 'दिवड़िया (Diwadiya)', 'रामपुरा (Rampura)', 'बलोंड (Balond)'],
    },
    'रायसेन (Raisen)': {
      'गौहरगंज (Goharganj)': ['ओबेदुल्लागंज (Obedullaganj)', 'मंडीदीप (Mandideep)', 'सुल्तानपुर (Sultanpur)'],
      'बरेली (Bareli)': ['उदयपुरा (Udaipura)', 'खरगोन (Khargon)', 'बाड़ी (Badi)'],
    },
    'विदिशा (Vidisha)': {
      'बासौदा (Basoda)': ['ग्यारसपुर (Gyaraspur)', 'सिरोंज (Sironj)', 'पठारी (Pathari)'],
      'कुरवाई (Kurwai)': ['मंडी बामोरा (Mandi Bamora)', 'मेहलुआ (Mehlua)', 'लायरा (Layra)'],
    },
  },
  'उत्तर प्रदेश (Uttar Pradesh)': {
    'ललितपुर (Lalitpur)': {
      'तालबेहट (Talbehat)': ['बानपुर (Banpur)', 'पूराकलां (Purakalan)', 'तेरई (Terai)'],
      'महरौनी (Mehroni)': ['सौजना (Saujana)', 'मड़ावरा (Madawara)', 'बिरधा (Birdha)'],
    },
  },
}

export interface CscCenter {
  id: string
  district: string
  tehsil: string
  nameHi: string
  nameEn: string
  addressHi: string
  addressEn: string
  phone: string
  hoursHi: string
  hoursEn: string
  isPlaceholder: boolean
}

export const CSC_CENTERS: CscCenter[] = [
  {
    id: 'csc-ashta',
    district: 'सीहोर (Sehore)',
    tehsil: 'आष्टा (Ashta)',
    nameHi: 'आष्टा जन सेवा केंद्र (CSC)',
    nameEn: 'Ashta Common Service Centre (CSC)',
    addressHi: 'बस स्टैंड के पास, कन्नौद रोड, आष्टा, जिला सीहोर',
    addressEn: 'Near Bus Stand, Kannod Road, Ashta, Sehore',
    phone: '+91 98000 00001 (नमूना नंबर / Placeholder)',
    hoursHi: 'सोमवार–शनिवार: सुबह 10 से शाम 5 बजे (नमूना समय)',
    hoursEn: 'Mon–Sat: 10:00 AM – 5:00 PM (Placeholder hours)',
    isPlaceholder: true,
  },
  {
    id: 'csc-sehore',
    district: 'सीहोर (Sehore)',
    tehsil: 'इछावर (Ichhawar)',
    nameHi: 'इछावर लोक सेवा / CSC केंद्र',
    nameEn: 'Ichhawar Lok Seva / CSC Centre',
    addressHi: 'तहसील परिसर के सामने, इछावर, जिला सीहोर',
    addressEn: 'Opposite Tehsil Campus, Ichhawar, Sehore',
    phone: '+91 98000 00002 (नमूना नंबर / Placeholder)',
    hoursHi: 'सोमवार–शुक्रवार: सुबह 10:30 से शाम 5 बजे (नमूना समय)',
    hoursEn: 'Mon–Fri: 10:30 AM – 5:00 PM (Placeholder hours)',
    isPlaceholder: true,
  },
  {
    id: 'csc-raisen',
    district: 'रायसेन (Raisen)',
    tehsil: 'गौहरगंज (Goharganj)',
    nameHi: 'गौहरगंज MP ऑनलाइन / CSC केंद्र',
    nameEn: 'Goharganj MP Online / CSC Centre',
    addressHi: 'मुख्य बाज़ार, ओबेदुल्लागंज रोड, रायसेन',
    addressEn: 'Main Market, Obedullaganj Road, Raisen',
    phone: '+91 98000 00003 (नमूना नंबर / Placeholder)',
    hoursHi: 'सोमवार–शनिवार: सुबह 10 से शाम 5:30 बजे (नमूना समय)',
    hoursEn: 'Mon–Sat: 10:00 AM – 5:30 PM (Placeholder hours)',
    isPlaceholder: true,
  },
]

export const ERROR_CATALOG: Record<
  ErrorCode,
  { hi: string; en: string; actionHi: string; actionEn: string }
> = {
  offline: {
    hi: 'इंटरनेट नहीं है। आपकी भरी जानकारी इस फ़ोन पर रुकी है।',
    en: 'You are offline. Your filled details are saved on this phone.',
    actionHi: 'फिर कोशिश करें',
    actionEn: 'Retry',
  },
  offline_upload: {
    hi: 'इंटरनेट जाँचें और फिर कोशिश करें।',
    en: 'Check your internet and try again.',
    actionHi: 'फिर कोशिश करें',
    actionEn: 'Retry',
  },
  upload_failed: {
    hi: 'आपका कागज़ नहीं पहुँचा। फिर कोशिश करें।',
    en: 'Your document did not upload. Please try again.',
    actionHi: 'फिर कोशिश करें',
    actionEn: 'Retry',
  },
  blurry_image: {
    hi: 'कृपया साफ़ फ़ोटो लें।',
    en: 'Please take a clearer photo.',
    actionHi: 'फिर लें',
    actionEn: 'Retake',
  },
  wrong_document: {
    hi: 'कृपया माँगा गया कागज़ डालें।',
    en: 'Please add the requested document.',
    actionHi: 'नमूना देखें और बदलें',
    actionEn: 'See sample & replace',
  },
  unsupported_format: {
    hi: 'कृपया सही तरह की फ़ाइल चुनें। (JPG, PNG या PDF)',
    en: 'Please choose a supported file. (JPG, PNG or PDF)',
    actionHi: 'दूसरी फ़ाइल चुनें',
    actionEn: 'Choose another file',
  },
  file_too_large: {
    hi: 'फ़ाइल बहुत बड़ी है। 5 MB से छोटी फ़ाइल चुनें।',
    en: 'File is too large. Choose a file under 5 MB.',
    actionHi: 'छोटी फ़ाइल चुनें',
    actionEn: 'Choose smaller file',
  },
  processing_failed: {
    hi: 'कागज़ पढ़ नहीं पाए। साफ़ फ़ोटो से फिर कोशिश करें।',
    en: 'Could not read the document. Try again with a clear photo.',
    actionHi: 'फिर लें',
    actionEn: 'Retake',
  },
  otp_invalid: {
    hi: 'OTP सही नहीं है। फिर डालें या नया मँगाएँ।',
    en: 'OTP is incorrect or expired. Enter again or request a new one.',
    actionHi: 'फिर डालें',
    actionEn: 'Try again',
  },
  mic_denied: {
    hi: 'माइक बंद है। आप बटन दबाकर आगे बढ़ सकते हैं।',
    en: 'Microphone is off. You can tap the options below to continue.',
    actionHi: 'विकल्प चुनें',
    actionEn: 'Use buttons',
  },
  speech_not_understood: {
    hi: 'आवाज़ समझ नहीं आई। फिर बोलें या चुनें।',
    en: 'Could not understand speech. Speak again or choose an option.',
    actionHi: 'फिर बोलें',
    actionEn: 'Speak again',
  },
  service_unavailable: {
    hi: 'सेवा अभी बंद है। थोड़ी देर बाद कोशिश करें।',
    en: 'Service is unavailable right now. Please try again shortly.',
    actionHi: 'फिर कोशिश करें',
    actionEn: 'Retry',
  },
  no_eligible_scheme: {
    hi: 'अभी कोई योजना नहीं मिली।',
    en: 'No matching scheme found right now.',
    actionHi: 'जानकारी जाँचें या मदद केंद्र देखें',
    actionEn: 'Check details or CSC desk',
  },
}

export const CONSENT_QA = [
  {
    qHi: 'क्या जानकारी ली जाती है?',
    qEn: 'What is collected?',
    aHi: 'मोबाइल नंबर, नाम, गाँव/पता, ज़मीन की जानकारी, भाषा, कागज़ की जानकारी और बोले गए सवाल।',
    aEn: 'Mobile number, name, address area, land details, language, document details, and spoken requests.',
  },
  {
    qHi: 'क्यों ली जाती है?',
    qEn: 'Why is it collected?',
    aHi: 'आपके लिए सही योजना खोजने, पात्रता जाँचने और आवेदन भरने में मदद के लिए।',
    aEn: 'To find schemes for you, check eligibility, and help fill applications.',
  },
  {
    qHi: 'आवाज़ की रिकॉर्डिंग का क्या होता है?',
    qEn: 'What happens to voice recordings?',
    aHi: 'आवाज़ कहीं सहेजी नहीं जाती। इसे सिर्फ़ शब्दों में बदलने के लिए इस्तेमाल किया जाता है।',
    aEn: 'Voice audio is not stored; it is only used to turn speech into text.',
  },
  {
    qHi: 'कागज़ की फ़ोटो का क्या होता है?',
    qEn: 'What happens to document photos?',
    aHi: 'कागज़ पढ़ने के बाद फ़ोटो हटा दी जाती है। सिर्फ़ आपकी जाँची हुई जानकारी रखी जाती है।',
    aEn: 'Photos are not saved permanently after reading; only confirmed details are kept in your draft.',
  },
  {
    qHi: 'यह जानकारी कौन देख सकता है?',
    qEn: 'Who can see it?',
    aHi: 'सिर्फ़ आप, और जब आप मदद केंद्र (CSC) पर दिखाना चाहें तब वहां के ऑपरेटर।',
    aEn: 'Only you on this device, and a CSC operator only when you choose to show them.',
  },
  {
    qHi: 'जानकारी कब तक रखी जाती है?',
    qEn: 'How long is it kept?',
    aHi: 'जब तक आप काम पूरा न करें या सेटिंग में जाकर इसे मिटा न दें।',
    aEn: 'Until you complete your application or delete your data from Settings.',
  },
  {
    qHi: 'जानकारी कैसे मिटाएँ?',
    qEn: 'How to delete my data?',
    aHi: 'सेटिंग → "मेरा डेटा मिटाएँ" दबाकर आप कभी भी सारी जानकारी हटा सकते हैं।',
    aEn: 'Go to Settings → "Delete my data" anytime to clear everything from this phone.',
  },
  {
    qHi: 'अगर आप "नहीं" चुनें तो?',
    qEn: 'What if you say no?',
    aHi: 'कोई व्यक्तिगत जानकारी या कागज़ नहीं लिया जाएगा। आप फिर भी सामान्य मदद और CSC केंद्र की जानकारी देख सकते हैं।',
    aEn: 'No personal details or documents are collected. General help and CSC information remain available.',
  },
]

export const SAMPLE_EXTRACTED: ExtractedDocDetails = {
  name: 'आशा पटेल (Asha Patel)',
  village: 'अमलाहा (Amlaha)',
  khasraNumber: '142 / 2',
  landArea: '1.25',
  landUnit: 'hectare',
  uncertainFields: ['landArea'],
  confirmedFields: [],
}

export const SAMPLE_OCR_EXTRACTION: ExtractionResponsePayload = {
  success: true,
  filename: 'khasra_sample_mp.pdf',
  document_type: 'Khasra',
  records: [
    {
      document_type: 'Khasra',
      district: 'सीहोर (Sehore)',
      tehsil: 'आष्टा (Ashta)',
      village: 'अमलाहा (Amlaha)',
      landholder_name: 'आशा पटेल (Asha Patel)',
      father_or_husband_name: 'रामप्रसाद पटेल',
      khata_number: '104',
      khasra_number: '142/2',
      total_area: '1.25',
      area_unit: 'hectare',
      land_share: '1',
      land_type: 'कृषि सिंचित (Agricultural)',
      crop_details: 'गेहूँ, सोयाबीन (Wheat, Soybean)',
      record_year: '2025-26',
      source_document: 'khasra_sample_mp.pdf',
      extraction_confidence: 0.89,
      field_confidence: {
        district: 0.94,
        village: 0.91,
        landholder_name: 0.93,
        khasra_number: 0.92,
        total_area: 0.78,
        land_type: 0.90,
        crop_details: 0.88,
      },
      verification_status: 'not_verified',
    },
  ],
  message: 'Sample OCR extraction matching Teammate 1 ExtractionResponse schema.',
}

export function createInitialDraft(): DraftState {
  return {
    activeProfileId: null,
    profileSessions: {},
    lang: 'en',
    hasSeenIntro: true,
    phone: '',
    email: '',
    isSignedIn: false,
    consentGiven: true,
    currentScreen: 'home',
    helpReturnScreen: 'home',
    regStep: 1,
    farmer: {
      fullName: '',
      state: 'मध्य प्रदेश (Madhya Pradesh)',
      district: '',
      tehsil: '',
      village: '',
      villageNotListed: false,
      pincode: '',
      ownership: '',
      area: '',
      unit: 'hectare',
      isNonFarmer: false,
      completed: false,
    },
    selectedSchemeId: 'pm-kisan',
    spokenQuery: '',
    uploadedDocs: { khasra: false, b1: false },
    activeDocKey: 'khasra',
    extracted: { ...SAMPLE_EXTRACTED, uncertainFields: ['landArea'], confirmedFields: [] },
    missingAnswers: { q1: '', q2: '', q3: '' },
    verdict: '',
    ocrRecord: null,
    ocrConfirmedFields: [],
    ocrFieldOverrides: {},
    conflictResolutions: [],
    voiceAnswersByField: {},
    voiceAnswerSources: {},
    batchEligibility: null,
    preparedApplication: null,
    portalStatus: null,
    applications: [],
    speakingSpeed: 'normal',
    textSize: 'normal',
    updatedAt: Date.now(),
  }
}
