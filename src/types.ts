export type Lang = 'hi' | 'en'

export type TextSize = 'normal' | 'large' | 'xlarge'
export type SpeakingSpeed = 'slow' | 'normal'

export type ScreenId =
  | 'language'
  | 'intro'
  | 'mobile'
  | 'otp'
  | 'consent'
  | 'registration'
  | 'home'
  | 'listening'
  | 'schemes'
  | 'not-supported'
  | 'choose-doc'
  | 'add-doc'
  | 'preview-doc'
  | 'upload-doc'
  | 'confirm-details'
  | 'missing-info'
  | 'checking'
  | 'result'
  | 'form-filling'
  | 'portal-gate'
  | 'finished'
  | 'applications'
  | 'help'
  | 'settings'

export type ErrorCode =
  | 'offline'
  | 'offline_upload'
  | 'upload_failed'
  | 'blurry_image'
  | 'wrong_document'
  | 'unsupported_format'
  | 'file_too_large'
  | 'processing_failed'
  | 'otp_invalid'
  | 'mic_denied'
  | 'speech_not_understood'
  | 'service_unavailable'
  | 'no_eligible_scheme'

export type LandOwnership =
  | 'own'
  | 'joint'
  | 'family'
  | 'lease'
  | 'none'
  | 'unknown'

export interface FarmerProfile {
  fullName: string
  state: string
  district: string
  tehsil: string
  village: string
  villageNotListed: boolean
  pincode: string
  ownership: LandOwnership | ''
  area: string
  unit: 'hectare' | 'acre' | 'bigha'
  isNonFarmer: boolean
  completed: boolean
}

export interface ExtractedDocDetails {
  name: string
  village: string
  khasraNumber: string
  landArea: string
  landUnit: 'hectare' | 'acre' | 'bigha'
  uncertainFields: Array<'name' | 'village' | 'khasraNumber' | 'landArea'>
  confirmedFields: Array<'name' | 'village' | 'khasraNumber' | 'landArea'>
}

export type DocKey = 'khasra' | 'b1'

export interface UploadedDocMeta {
  docKey: DocKey
  fileName: string
  fileType: string
  fileSize: number
  isPdf: boolean
  pageCount: number
  clarityFailures: number
}

export interface MissingAnswers {
  q1: 'yes' | 'no' | 'unknown' | ''
  q2: 'yes' | 'no' | 'unknown' | ''
  q3: 'yes' | 'no' | 'unknown' | ''
}

export type EligibilityVerdict = 'eligible' | 'not_eligible' | 'unclear'

export interface ApplicationRecord {
  id: string
  schemeId: string
  date: string
  status: 'incomplete' | 'submitted' | 'needs_help'
  stepLabelHi: string
  stepLabelEn: string
  applicationNumber?: string
  resumeScreen: ScreenId
  detailsSummaryHi: string
  detailsSummaryEn: string
}

export interface DraftState {
  lang: Lang
  hasSeenIntro: boolean
  phone: string
  isSignedIn: boolean
  consentGiven: boolean
  currentScreen: ScreenId
  helpReturnScreen: ScreenId
  regStep: 1 | 2 | 3 | 4
  farmer: FarmerProfile
  selectedSchemeId: string
  spokenQuery: string
  uploadedDocs: Record<DocKey, boolean>
  activeDocKey: DocKey
  extracted: ExtractedDocDetails
  missingAnswers: MissingAnswers
  verdict: EligibilityVerdict | ''
  applications: ApplicationRecord[]
  speakingSpeed: SpeakingSpeed
  textSize: TextSize
  updatedAt: number
}
