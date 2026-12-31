# Eligibility Module Handoff & Integration Guide (Member 2)

This guide documents how **Member 2 (`eligibility_module`)** connects **upstream** with the OCR Land Record module (`feat/LandRecord`) and **downstream** with the Voice/LLM Explanation, Frontend, and Form-Automation teammates.

---

## 1. Supported Schemes (6 JSON Rule Sets)

| `scheme_id` | Scheme | Jurisdiction |
|---|---|---|
| `PM_KISAN` | Pradhan Mantri Kisan Samman Nidhi | Central |
| `MP_KISAN_KALYAN` | Mukhyamantri Kisan Kalyan Yojana | Madhya Pradesh |
| `PMFBY` | Pradhan Mantri Fasal Bima Yojana | Central |
| `MP_E_UPARJAN` | Madhya Pradesh e-Uparjan (MSP Procurement) | Madhya Pradesh |
| `MP_KCC_CROP_LOAN` | Kisan Credit Card (KCC) & MP 0% Interest Crop Loan | Madhya Pradesh |
| `PM_KUSUM_MP` | PM-KUSUM Solar Pump (MP Krishak Mitra Surya Yojana) | Madhya Pradesh |

---

## 2. Upstream Input (From OCR Teammate)

Send Member 1's `ExtractionResponse` JSON directly to:
- `POST /eligibility/check-from-ocr`

Or send a single `LandRecord` directly to:
- `POST /eligibility/check`

### Sample Multi-Turn Request Payload
```json
{
  "extraction": {
    "success": true,
    "filename": "khasra_sample.pdf",
    "document_type": "Khasra",
    "records": [
      {
        "document_type": "Khasra",
        "district": "इदौर",
        "tehsil": "सांवेर",
        "village": "पालिया",
        "landholder_name": "रामलाल पटेल",
        "khasra_number": "45/2",
        "total_area": "1.5000",
        "area_unit": "हेक्टेयर",
        "land_type": "कृषि सिंचित",
        "crop_details": "गेहूँ, चना",
        "extraction_confidence": 0.89,
        "field_confidence": {
          "district": 0.72,
          "khasra_number": 0.94,
          "total_area": 0.91,
          "land_type": 0.90,
          "crop_details": 0.88
        },
        "verification_status": "not_verified"
      }
    ],
    "message": "Extracted successfully"
  },
  "voice_responses": {},
  "confirmed_fields": [],
  "field_overrides": {}
}
```

---

## 3. Confidence Score & Follow-Up Flow (For Next Teammate)

The response returns `next_action` so the Voice/Frontend layer always knows the exact next step:

1. **`next_action: "ASK_VOICE_CONFIRMATION"`**
   - Triggered when any referenced `LandRecord` field has `field_confidence < 0.85` (falling back to `extraction_confidence`).
   - Read `pending_confirmation_prompts` (`prompt_hi` / `prompt_en`) aloud to the farmer.
   - Re-call the endpoint with:
     - `confirmed_fields: ["district"]` if the farmer confirms the OCR text is right, **OR**
     - `field_overrides: {"district": "इंदौर"}` if the farmer corrects a misread OCR value.
     - `confidence_retry_exhausted: true` if confirmation fails/remains unclear (routes to `NEEDS_HUMAN_REVIEW` + CSC checklist).

2. **`next_action: "ASK_FOLLOW_UP"`**
   - Triggered when non-document conditions (`voice_qa`) are missing.
   - Read `pending_follow_up_questions` (`question_hi` / `question_en`, already deduplicated across all schemes) aloud to the farmer and populate `voice_responses`.

3. **`next_action: "DELIVER_VERDICT"`**
   - `eligible_schemes` lists every scheme ID where the farmer passed all deterministic rules.
   - `ineligible_schemes` lists failed schemes along with `failed_clauses` (`clause_ref`, `reason_hi`, `reason_en`).
   - `verified_applicant_payload` provides normalized, voice-verified fields (`normalized_area_hectares`, `eligible_schemes`, `required_documents_by_scheme`, etc.) ready for spoken explanation and Playwright portal auto-fill.

4. **`next_recommended_action: "REFER_TO_CSC"`**
   - Triggered when critical land fields are missing/unreadable or confidence confirmation failed. Present `csc_checklist` to the user.

---

## 4. Deployment & Environment Variables

- **Frontend (`.env`):**
  - `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (for Real Email OTP / Auth)
  - `VITE_API_BASE_URL` (URL of the deployed FastAPI backend, e.g. `https://api.yourdomain.com`)
  - `VITE_OCR_API_URL` *(optional)* — URL of Teammate 1's OCR extraction endpoint (`POST` multipart `file` → `ExtractionResponse` JSON)
- **Backend (`backend/.env`):**
  - `SUPABASE_URL`, `SUPABASE_JWT_SECRET` *(optional for ES256/RS256)*
  - `FRONTEND_ORIGIN` / `FRONTEND_ORIGINS` (comma-separated deployed frontend URLs for CORS)
  - `TEXTBEE_API_KEY` & `TEXTBEE_DEVICE_ID` *(optional, if using TextBee Android SMS OTP)*
