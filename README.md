# VaniNyaya
### Voice-First AI-Powered Welfare Eligibility & Application Assistance

**Team:** Love devs  
**Event:** Central India Hackathon 4.0 – DeepTech  
**Domain:** AI and Cognitive Systems

**Team Members:** Mahathi, Hasini, Shiva, Susmita

---

## 1. Overview

VaniNyaya is a Hindi-first, voice-enabled AI assistant designed to help farmers and rural citizens access government welfare schemes without struggling with complex documentation, formal language, or complicated online portals.

The platform enables users to interact through natural voice conversations, understand scheme eligibility, verify land-record information, and receive guided assistance with application procedures.

By combining Vernacular Speech Recognition, Document AI, Neuro-Symbolic Reasoning, and Safe Browser Automation, VaniNyaya aims to make government welfare services more accessible, transparent, and user-friendly.

**Our vision:** Technology should not expect farmers to adapt to it. Technology should adapt to farmers.

---

## 2. Problem Statement

Eligible farmers and rural micro-entrepreneurs frequently miss government welfare benefits because of:

- Complex government terminology and formal documentation.
- Difficulty understanding land records and eligibility requirements.
- Language barriers and limited digital literacy.
- Multi-step government application portals.
- Dependence on intermediaries for basic application assistance.

Traditional chatbots often provide generic responses without examining actual documents, verifying eligibility against official government rules, or assisting with application completion.

VaniNyaya addresses these limitations through document-aware, explainable, voice-first assistance.

---

## 3. Proposed Solution

VaniNyaya provides an end-to-end welfare assistance pipeline through six major stages:

1. **Voice Input & Intent Recognition:** Captures user consent, transcribes regional-language speech, and identifies the relevant welfare scheme.
2. **Document Processing & Vision:** Performs blur and glare checks, extracts structured information from uploaded land records, and normalizes extracted fields.
3. **Voice-Assisted Confirmation:** Reads extracted information aloud and asks users to verify uncertain fields.
4. **Deterministic Eligibility Verification:** Evaluates verified information against official scheme rules using a Python-based rule engine.
5. **Explainable Verdict:** Provides an understandable spoken explanation with references to the applicable official government clauses.
6. **Application Assistance:** Automatically fills supported portal fields using verified information and pauses before OTP/CAPTCHA for manual user action.

### Additional Assistance Mechanisms

- Voice-based questions collect missing non-document information.
- Blurry or unclear document images trigger a spoken retake request.
- Unsupported queries receive an appropriate scope explanation.
- Uncertain cases are referred to human review or a CSC helpdesk checklist.

---

## 4. Technical Architecture

### Technology Stack

| Component | Technology |
|---|---|
| Frontend | React PWA |
| Speech-to-Text | Sarvam STT |
| Text-to-Speech | Sarvam TTS |
| Backend | Python FastAPI |
| Document Understanding | Vision Language Model (VLM) |
| Eligibility Engine | Python |
| Scheme Rules | JSON-based rule definitions |
| Database | SQLite |
| Language Understanding | Large Language Model (LLM) |
| Browser Automation | Playwright |

### Neuro-Symbolic Architecture

A key innovation in VaniNyaya is the separation of language understanding from eligibility decision-making.

- The LLM interprets user intent and explains the results in simple language.
- The Python rule engine independently evaluates verified user information against deterministic government policy rules.
- Every eligibility verdict is backed by the applicable official scheme clauses.

This separation prevents the language model from independently inventing or deciding government eligibility conditions.

### Generalizability

New welfare schemes can be onboarded by adding their corresponding JSON rule definitions, allowing the core architecture to support additional schemes without rebuilding the entire system.

---

## 5. Privacy & Safety

VaniNyaya incorporates safeguards to protect user information and maintain transparency.

- **Explicit Consent:** Records user consent before processing personal information.
- **Temporary Document Processing:** Uploaded document images are processed in RAM and automatically purged after extraction.
- **Confidence-Based Verification:** Fields with extraction confidence below 85% are highlighted and read aloud for user confirmation.
- **Human Oversight:** Unclear or failed cases are directed to human review rather than producing guessed results.
- **Safe Automation:** Automated form filling stops before OTP and CAPTCHA entry, leaving final submission under the citizen's control.
- **Explainable Decisions:** Eligibility outcomes are generated by deterministic rules and accompanied by official clause references.

---

## 6. Expected Impact

VaniNyaya aims to create meaningful social, technical, and economic impact.

### Social Impact
- Improves access to government welfare schemes.
- Reduces language and digital-literacy barriers.
- Supports independent access for rural citizens.
- Reduces dependence on intermediaries.

### Technical Impact
- Combines voice AI, document OCR/Vision, and deterministic reasoning.
- Provides explainable eligibility decisions.
- Supports modular expansion across schemes and states.

### Economic Impact
- Can reduce time spent understanding and completing applications.
- Can reduce reliance on paid intermediaries.
- Supports more efficient access to existing government services.

### Sustainable Development Goals

- **SDG 1 – No Poverty:** Improves awareness of welfare entitlements.
- **SDG 2 – Zero Hunger:** Supports access to agricultural assistance.
- **SDG 10 – Reduced Inequalities:** Improves inclusion for underserved communities.
- **SDG 16 – Peace, Justice and Strong Institutions:** Promotes transparent, rule-backed guidance.

### Pilot Evaluation Metrics

The proposed pilot will measure:

- Document extraction accuracy.
- Eligibility decision accuracy against human-verified cases.
- Application completion time.
- Successful task-completion rate.

---

## 7. Revenue Model

VaniNyaya follows an institution-funded model to keep citizen-facing assistance accessible.

### B2G – Government Licensing
Government departments can pay for:
- Annual platform licensing.
- Deployment and integration.
- Maintenance and scheme-rule updates.

### B2B – Institutional Subscriptions
Potential institutional customers include:
- Common Service Centres (CSCs).
- Non-Governmental Organisations (NGOs).
- Farmer Producer Organisations (FPOs).

Revenue can be generated through monthly or annual subscriptions and multi-user access.

### Deployment & Integration Services
Additional revenue opportunities include:
- Custom scheme and language configuration.
- Authorised government portal integrations.
- Institutional training and technical support.

### Supplementary Funding
CSR initiatives and government grants can support pilot deployments, rural outreach, and expansion into underserved regions.

---

## 8. Future Scope

VaniNyaya is designed for expansion beyond its initial implementation.

- **Multilingual Expansion:** Add Marathi, Gondi, Nimadi, and other regional languages.
- **Document Expansion:** Support additional land records, income certificates, caste certificates, and other relevant documents.
- **Scheme Expansion:** Extend eligibility assistance to PM-KISAN, additional agricultural subsidies, and MSME schemes.
- **Advanced Verification:** Improve cross-document validation and integrate authorised government portals.

---

## 9. Proposed 12-Month Roadmap

| Timeline | Milestone |
|---|---|
| Months 1–2 | Build and validate Hindi voice interaction, scheme rules, and document extraction. |
| Months 3–4 | Pilot deployment and evaluation of usability, extraction accuracy, decision accuracy, and completion time. |
| Months 5–6 | Optimize the system based on pilot feedback and add selected schemes and documents. |
| Months 7–12 | Scale responsibly through additional languages, institutional partnerships, and authorised integrations. |

---

## 10. Target Beneficiaries

- Smallholder farmers.
- Rural citizens with limited digital literacy.
- Rural micro-entrepreneurs and MSMEs.
- Citizens who face language barriers while accessing government services.

---

## 11. Conclusion

VaniNyaya aims to bridge the gap between rural citizens and government welfare services through accessible, transparent, and explainable AI.

By combining vernacular voice interaction, document understanding, deterministic eligibility verification, and safe application assistance, the platform transforms complicated administrative procedures into simple conversations.

**VaniNyaya — Making government welfare accessible, one conversation at a time.**

---

*Developed by Team Love devs for Central India Hackathon 4.0 – DeepTech.*
