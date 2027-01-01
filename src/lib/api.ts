import type {
  ApiApplicationPrepareResponse,
  ApiEligibilityBatchResponse,
  ApiPortalWorkflowResponse,
  ApiSchemeCatalogItem,
  ApiSchemeResult,
  DraftState,
  ExtractionResponsePayload,
} from '../types'

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '')

const OCR_API_URL = (
  import.meta.env.VITE_OCR_API_URL || `${API_BASE}/ocr/extract`
).trim()

export async function extractDocumentViaOcrApi(
  file: File,
): Promise<ExtractionResponsePayload | null> {
  if (!OCR_API_URL) return null
  const form = new FormData()
  form.append('file', file)
  let res: Response
  try {
    res = await fetch(OCR_API_URL, { method: 'POST', body: form })
  } catch {
    throw new Error(
      `Could not connect to the OCR backend (${API_BASE}). Please make sure the FastAPI server is running.`,
    )
  }
  if (!res.ok) {
    let detail = `OCR service returned HTTP ${res.status}`
    try {
      const errBody = (await res.json()) as { detail?: unknown }
      if (typeof errBody.detail === 'string') {
        detail = errBody.detail
      } else if (errBody.detail && typeof errBody.detail === 'object') {
        detail = JSON.stringify(errBody.detail)
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(detail)
  }
  return (await res.json()) as ExtractionResponsePayload
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    })
  } catch {
    throw new Error(
      `Could not connect to the backend API (${API_BASE}). Please make sure the FastAPI server is running.`,
    )
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const errBody = (await res.json()) as { detail?: unknown }
      if (typeof errBody.detail === 'string') {
        detail = errBody.detail
      } else if (errBody.detail && typeof errBody.detail === 'object') {
        detail = JSON.stringify(errBody.detail)
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(detail)
  }
  return (await res.json()) as T
}

export function buildEligibilityRequestPayload(draft: DraftState, schemeIds?: string[]) {
  const voiceEntries: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(draft.voiceAnswersByField)) {
    if (val === 'yes') voiceEntries[k] = true
    else if (val === 'no') voiceEntries[k] = false
    else if (val === 'not_sure') voiceEntries[k] = 'not_sure'
    else voiceEntries[k] = val
  }

  return {
    land_record: draft.ocrRecord,
    registration_profile: {
      full_name: draft.farmer.fullName || null,
      mobile: draft.phone || null,
      state: draft.farmer.state || null,
      district: draft.farmer.district || null,
      tehsil: draft.farmer.tehsil || null,
      village: draft.farmer.village || null,
      pincode: draft.farmer.pincode || null,
      ownership: draft.farmer.ownership || null,
      area: draft.farmer.area || null,
      unit: draft.farmer.unit || null,
      is_non_farmer: draft.farmer.isNonFarmer,
    },
    voice_responses: {
      ...voiceEntries,
      answer_sources: draft.voiceAnswerSources,
      extra: voiceEntries,
    },
    confirmed_fields: draft.ocrConfirmedFields,
    field_overrides: draft.ocrFieldOverrides,
    conflict_resolutions: draft.conflictResolutions,
    officially_verified_fields: [],
    confidence_retry_exhausted: false,
    scheme_ids: schemeIds ?? null,
    spoken_query: draft.spokenQuery || null,
  }
}

export async function fetchSchemeCatalog(): Promise<ApiSchemeCatalogItem[]> {
  const data = await apiJson<{ count: number; schemes: ApiSchemeCatalogItem[] }>(
    '/eligibility/schemes',
  )
  return data.schemes
}

export async function evaluateAllSchemes(
  draft: DraftState,
  schemeIds?: string[],
): Promise<ApiEligibilityBatchResponse> {
  return apiJson<ApiEligibilityBatchResponse>('/eligibility/check', {
    method: 'POST',
    body: JSON.stringify(buildEligibilityRequestPayload(draft, schemeIds)),
  })
}

export async function evaluateSingleScheme(
  draft: DraftState,
  schemeId: string,
): Promise<ApiSchemeResult> {
  return apiJson<ApiSchemeResult>(`/eligibility/check/${encodeURIComponent(schemeId)}`, {
    method: 'POST',
    body: JSON.stringify(buildEligibilityRequestPayload(draft, [schemeId])),
  })
}

export async function checkFromOcrResponse(
  extraction: ExtractionResponsePayload,
  draft: DraftState,
): Promise<ApiEligibilityBatchResponse> {
  const base = buildEligibilityRequestPayload(draft)
  return apiJson<ApiEligibilityBatchResponse>('/eligibility/check-from-ocr', {
    method: 'POST',
    body: JSON.stringify({
      extraction,
      record_index: 0,
      registration_profile: base.registration_profile,
      voice_responses: base.voice_responses,
      confirmed_fields: base.confirmed_fields,
      field_overrides: base.field_overrides,
      conflict_resolutions: base.conflict_resolutions,
      scheme_ids: base.scheme_ids,
      spoken_query: base.spoken_query,
    }),
  })
}

export async function prepareSchemeApplication(
  schemeId: string,
  draft: DraftState,
): Promise<ApiApplicationPrepareResponse> {
  return apiJson<ApiApplicationPrepareResponse>('/applications/prepare', {
    method: 'POST',
    body: JSON.stringify({
      scheme_id: schemeId,
      eligibility_request: buildEligibilityRequestPayload(draft, [schemeId]),
    }),
  })
}

export async function sendPlatformLoginOtp(mobileNumber: string): Promise<{
  ok: boolean
  configured: boolean
  message: string
}> {
  const res = await fetch(`${API_BASE}/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile_number: mobileNumber }),
  })
  if (res.status === 503) {
    return { ok: false, configured: false, message: 'TextBee SMS not configured.' }
  }
  if (!res.ok) {
    let detail = `Failed to send OTP (${res.status})`
    try {
      const err = (await res.json()) as { detail?: string }
      if (err.detail) detail = err.detail
    } catch {
      // Ignore parse failure
    }
    return { ok: false, configured: true, message: detail }
  }
  const data = (await res.json()) as { message: string }
  return { ok: true, configured: true, message: data.message }
}

export async function verifyPlatformLoginOtp(
  mobileNumber: string,
  otpCode: string,
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile_number: mobileNumber, otp_code: otpCode }),
  })
  if (!res.ok) {
    let detail = 'Invalid or expired OTP.'
    try {
      const err = (await res.json()) as { detail?: string }
      if (err.detail) detail = err.detail
    } catch {
      // Ignore parse failure
    }
    return { ok: false, message: detail }
  }
  const data = (await res.json()) as { message: string }
  return { ok: true, message: data.message }
}

export async function requestGovernmentPortalOtp(
  draftId: string,
  mobileNumber: string,
  simulatePortalUnavailable = false,
): Promise<ApiPortalWorkflowResponse> {
  return apiJson<ApiPortalWorkflowResponse>('/portal/otp/request', {
    method: 'POST',
    body: JSON.stringify({
      draft_id: draftId,
      mobile_number: mobileNumber,
      demo_mode: false,
      simulate_portal_unavailable: simulatePortalUnavailable,
    }),
  })
}

export async function verifyGovernmentPortalOtp(
  draftId: string,
  otpCode: string,
): Promise<ApiPortalWorkflowResponse> {
  return apiJson<ApiPortalWorkflowResponse>('/portal/otp/verify', {
    method: 'POST',
    body: JSON.stringify({
      draft_id: draftId,
      otp_code: otpCode,
    }),
  })
}

export async function verifyGovernmentPortalEmailOtp(
  draftId: string,
  accessToken: string,
): Promise<ApiPortalWorkflowResponse> {
  return apiJson<ApiPortalWorkflowResponse>('/portal/otp/verify-email', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      draft_id: draftId,
    }),
  })
}

export async function submitGovernmentApplication(params: {
  draftId: string
  applicantConfirmed: boolean
  submissionChannel: 'assisted_manual_confirm' | 'sandbox_simulation'
  manualPortalReference?: string
}): Promise<ApiPortalWorkflowResponse> {
  return apiJson<ApiPortalWorkflowResponse>('/portal/submit', {
    method: 'POST',
    body: JSON.stringify({
      draft_id: params.draftId,
      applicant_confirmed: params.applicantConfirmed,
      submission_channel: params.submissionChannel,
      manual_portal_reference: params.manualPortalReference || null,
    }),
  })
}
