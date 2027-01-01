# Khasra / B-1 Field Mapping & Verification Matrix

This document maps Member 1's `LandRecord` schema (`land_record_module/app/schemas/land_record.py`) to the deterministic eligibility checks in Member 2's `eligibility_module`, separating what can be verified from land records vs. what requires Voice Q&A or external documents/CSC review.

---

## 1. `LandRecord` Fields (From Member 1 / PaddleOCR Pipeline)

| `LandRecord` Field | Type | Meaning in MP Khasra / B-1 | Used By Schemes |
|---|---|---|---|
| `document_type` | `"Khasra" \| "B-1" \| "Unknown"` | Identifies whether plot-level Khasra or account-level B-1 was scanned | All (audit & confidence check) |
| `district` | `Optional[str]` | District name (`जिला`) | MMKKY, e-Uparjan, PMFBY |
| `tehsil` | `Optional[str]` | Tehsil name (`तहसील`) | PMFBY (notified area), CSC checklist |
| `village` | `Optional[str]` | Village/Halka name (`ग्राम`) | PMFBY, CSC checklist |
| `landholder_name` | `Optional[str]` | Recorded owner (`भूमिस्वामी का नाम`) | All (identity cross-check) |
| `father_or_husband_name` | `Optional[str]` | Father's/husband's name (`पिता/पति का नाम`) | Disambiguation in CSC review |
| `khata_number` | `Optional[str]` | B-1 Khata number (`खाता संख्या`) | PM-KISAN, MMKKY, KCC |
| `khasra_number` | `Optional[str]` | Plot/Survey number (`खसरा क्रमांक`) | All schemes |
| `total_area` | `Optional[str]` | Land area string (e.g., `"1.2500"`, `"2.5 हेक्टेयर"`) | PM-KISAN, MMKKY, e-Uparjan |
| `area_unit` | `Optional[str]` | Unit (e.g., `"hectare"`, `"acre"`, `"हेक्टेयर"`) | Area normalizer |
| `land_share` | `Optional[str]` | Ownership share in joint Khata (e.g., `"1/2"`, `"पूर्ण"`) | Joint-holding area calculation & review |
| `land_type` | `Optional[str]` | Land classification (`कृषि`, `सिंचित`, `असिंचित`, `अकृषि`, `आबादी`, `बंजर`) | PM-KISAN, MMKKY, e-Uparjan |
| `crop_details` | `Optional[str]` | Sown crop entry (`गेहूँ`, `धान`, `सोयाबीन`, `चना`, etc.) | PMFBY, e-Uparjan |
| `record_year` | `Optional[str]` | Agricultural/revenue year (e.g., `"2025-26"`) | PMFBY, e-Uparjan freshness check |
| `field_confidence` | `dict[str, float]` | Per-field OCR/VLM confidence score (`0.0–1.0`) | Confidence Gate (`< 0.85` triggers voice confirmation) |
| `verification_status` | `"not_verified" \| "pending_official_verification"` | OCR processing status (NOT legal ownership proof) | CSC checklist & portal disclaimer |

---

## 2. Classification of Eligibility Conditions

### A. Directly Checkable via Khasra / B-1 (`source: "land_record"`)
1. **MP Jurisdiction Check:** `district` matches a recognized Madhya Pradesh district.
2. **Landholding Existence:** `khasra_number` or `khata_number` is non-empty and normalized `total_area > 0`.
3. **Cultivable / Agricultural Land Classification:** `land_type` contains agricultural/irrigated/unirrigated terms and does not match non-agricultural terms (`abadi`, `non-agricultural`, `banjar`, `आबादी`, `अकृषि`, `बंजर`).
4. **Crop Eligibility:** `crop_details` matches a notified crop (PMFBY) or MSP-procured crop (e-Uparjan).

### B. Requires Voice Follow-Up Questions (`source: "voice_qa"`)
Cannot be inferred from Khasra/B-1 records:
- **PM-KISAN / MMKKY Exclusions:**
  - Institutional landholder status
  - Income tax payment in last assessment year
  - Serving/retired government or PSE employee (and Group D / MTS exemption)
  - Monthly pension >= ₹10,000 (and Group D / MTS exemption)
  - Constitutional post / MLA / MP / Mayor / District Panchayat Chairperson
  - Registered practicing professional (Doctor, Engineer, Lawyer, CA, Architect)
  - NRI status
- **Scheme-Specific Voice Questions:**
  - Existing PM-KISAN registration & e-KYC completion (required for MMKKY)
  - Farmer tenure category (`owner`, `tenant`, `sharecropper`) for PMFBY & KCC
  - Active KCC crop loan status (determines compulsory vs. voluntary PMFBY)
  - Timely loan repayment compliance / cooperative eligibility (for 0% KCC interest)

### C. Requires Additional Documents / Official Verification (`source: "external_doc"`)
Flagged in `required_documents` and `csc_checklist`:
- **Aadhaar Card** (with e-KYC & NPCI/DBT bank seeding)
- **Samagra ID** (mandatory in MP for MMKKY and e-Uparjan)
- **Bank Passbook** (for DBT account verification)
- **PM-KISAN Registration ID** (for MMKKY)
- **Patwari / MP SAARA Portal Verification** (because `LandRecord.verification_status` is not legal proof)
- **Notarized Landowner Consent / Lease Agreement** (when `farmer_category` is `tenant` or `sharecropper`)
- **Sowing Certificate** (if `crop_details` is blank or low-confidence on Khasra for PMFBY/e-Uparjan)
