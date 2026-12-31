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

export type EligibilityVerdict =
  | 'eligible'
  | 'not_eligible'
  | 'unclear'
  | 'ELIGIBLE'
  | 'INELIGIBLE'
  | 'NEEDS_INFORMATION'
  | 'NEEDS_VERIFICATION'
  | 'PENDING'

export interface OcrLandRecordPayload {
  document_type: 'Khasra' | 'B-1' | 'Unknown'
  district?: string | null
  tehsil?: string | null
  village?: string | null
  landholder_name?: string | null
  father_or_husband_name?: string | null
  khata_number?: string | null
  khasra_number?: string | null
  total_area?: string | null
  area_unit?: string | null
  land_share?: string | null
  land_type?: string | null
  crop_details?: string | null
  record_year?: string | null
  source_document?: string | null
  extraction_confidence?: number | null
  field_confidence: Record<string, number>
  raw_ocr_text?: string | null
  verification_status: 'not_verified' | 'pending_official_verification'
}

export interface ExtractionResponsePayload {
  success: boolean
  filename: string
  document_type: string
  records: OcrLandRecordPayload[]
  message: string
}

export interface ApiClauseOutcome {
  rule_id: string
  rule_type: 'eligibility' | 'exclusion'
  clause_ref: string
  description_en: string
  outcome: 'PASS' | 'FAIL' | 'UNKNOWN'
  evidence_source: string
  reason_en?: string | null
  reason_hi?: string | null
}

export interface ApiConflictItem {
  field: string
  ocr_value: string
  registration_value: string
  prompt_en: string
  prompt_hi: string
}

export interface ApiFollowUpQuestion {
  rule_id: string
  field: string
  question_en: string
  question_hi: string
}

export interface ApiLowConfidenceField {
  field: string
  extracted_value?: string | null
  confidence: number
  prompt_en: string
  prompt_hi: string
}

export interface ApiSchemeResult {
  scheme_id: string
  ui_id: string
  scheme_name: string
  scheme_name_hi: string
  category: string
  jurisdiction: string
  benefit: string
  benefit_hi: string
  status: 'ELIGIBLE' | 'INELIGIBLE' | 'NEEDS_INFORMATION' | 'NEEDS_VERIFICATION' | 'PENDING'
  next_recommended_action: string
  explanation_en: string
  explanation_hi: string
  rule_results: ApiClauseOutcome[]
  matched_clauses: ApiClauseOutcome[]
  failed_clauses: ApiClauseOutcome[]
  unknown_clauses: ApiClauseOutcome[]
  missing_information: string[]
  conflicting_information: ApiConflictItem[]
  low_confidence_fields: ApiLowConfidenceField[]
  follow_up_questions: ApiFollowUpQuestion[]
  required_documents: string[]
  required_documents_hi: string[]
  verification_requirements: string[]
  csc_checklist: string[]
}

export interface ApiEligibilityBatchResponse {
  document_type: string
  verification_status: string
  normalized_area_hectares?: number | null
  overall_confidence?: number | null
  confidence_threshold: number
  next_action: string
  eligible_schemes: string[]
  ineligible_schemes: string[]
  schemes_needing_information: string[]
  schemes_needing_verification: string[]
  schemes_pending: string[]
  conflicts: ApiConflictItem[]
  provenance_records?: Array<{ field: string; effective_value?: string | null }>
  pending_confirmation_prompts: ApiLowConfidenceField[]
  pending_follow_up_questions: ApiFollowUpQuestion[]
  verified_applicant_payload: Record<string, unknown>
  results: ApiSchemeResult[]
}

export interface ApiPreparedField {
  field_key: string
  label_en: string
  label_hi: string
  value?: string | null
  source: string
  verification_level: 'user_provided' | 'ocr_confirmed' | 'officially_verified'
  required: boolean
  format: string
  valid: boolean
  error_en?: string | null
  error_hi?: string | null
}

export interface ApiApplicationPrepareResponse {
  draft_id: string
  scheme_id: string
  ui_id: string
  scheme_name: string
  scheme_name_hi: string
  eligibility_status: string
  ready_to_proceed: boolean
  fields: ApiPreparedField[]
  missing_mandatory_fields: string[]
  format_errors: string[]
  portal_info: {
    portal_name?: string
    portal_url?: string
    submission_mode?: string
    otp_required?: boolean
    official_api_available?: boolean
    notes_en?: string
    notes_hi?: string
  }
  verification_requirements: string[]
  message_en: string
  message_hi: string
}

export interface ApiPortalWorkflowResponse {
  draft_id: string
  scheme_id: string
  status:
    | 'DRAFT_PREPARED'
    | 'PORTAL_OTP_PENDING'
    | 'OTP_VERIFIED'
    | 'SUBMITTED'
    | 'PENDING'
    | 'MANUAL_PORTAL_REQUIRED'
    | 'FAILED'
  otp_verified: boolean
  is_simulated_portal: boolean
  portal_url: string
  application_reference?: string | null
  expires_in_seconds?: number | null
  sandbox_otp_hint?: string | null
  message_en: string
  message_hi: string
}

export interface ApiSchemeCatalogItem {
  scheme_id: string
  ui_id: string
  scheme_name: string
  scheme_name_hi: string
  category: 'farming' | 'business'
  jurisdiction: string
  description_en: string
  description_hi: string
  benefit: string
  benefit_hi: string
  applicant_criteria_en: string
  applicant_criteria_hi: string
  requires_land_record: boolean
  required_fields: string[]
  required_documents: string[]
  required_documents_hi: string[]
  application_portal: {
    portal_name?: string
    portal_url?: string
  }
  verification_requirements: string[]
}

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

export interface RegisteredProfile {
  id: string
  full_name: string
  mobile?: string | null
  email?: string | null
  state?: string | null
  district?: string | null
  tehsil?: string | null
  village?: string | null
  pincode?: string | null
  ownership?: string | null
  area?: string | null
  unit?: string | null
  is_non_farmer: boolean
  preferred_lang?: Lang | string
  last_scheme_id?: string | null
  last_application_ref?: string | null
  updated_at?: string
  synced_to_supabase?: boolean
}

export interface ApiProfileListResponse {
  count: number
  profiles: RegisteredProfile[]
  supabase_synced: boolean
  supabase_setup_required: boolean
  message: string
}

export interface ApiProfileSaveResponse {
  profile: RegisteredProfile
  supabase_synced: boolean
  supabase_setup_required: boolean
  message: string
}

export interface ProfileSessionSnapshot {
  phone: string
  email: string
  farmer: FarmerProfile
  selectedSchemeId: string
  spokenQuery: string
  uploadedDocs: Record<DocKey, boolean>
  activeDocKey: DocKey
  extracted: ExtractedDocDetails
  missingAnswers: MissingAnswers
  verdict: EligibilityVerdict | ''
  ocrRecord: OcrLandRecordPayload | null
  ocrConfirmedFields: string[]
  ocrFieldOverrides: Record<string, string>
  conflictResolutions: DraftState['conflictResolutions']
  voiceAnswersByField: DraftState['voiceAnswersByField']
  voiceAnswerSources: DraftState['voiceAnswerSources']
  batchEligibility: ApiEligibilityBatchResponse | null
  preparedApplication: ApiApplicationPrepareResponse | null
  portalStatus: ApiPortalWorkflowResponse | null
}

export interface DraftState {
  activeProfileId: string | null
  profileSessions: Record<string, ProfileSessionSnapshot>
  lang: Lang
  hasSeenIntro: boolean
  phone: string
  email: string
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
  ocrRecord: OcrLandRecordPayload | null
  ocrConfirmedFields: string[]
  ocrFieldOverrides: Record<string, string>
  conflictResolutions: Array<{
    field: string
    resolution: 'use_ocr' | 'use_registration' | 'custom'
    custom_value?: string
  }>
  voiceAnswersByField: Record<string, 'yes' | 'no' | 'not_sure' | string>
  voiceAnswerSources: Record<string, 'voice' | 'button' | 'text'>
  batchEligibility: ApiEligibilityBatchResponse | null
  preparedApplication: ApiApplicationPrepareResponse | null
  portalStatus: ApiPortalWorkflowResponse | null
  applications: ApplicationRecord[]
  speakingSpeed: SpeakingSpeed
  textSize: TextSize
  updatedAt: number
}
