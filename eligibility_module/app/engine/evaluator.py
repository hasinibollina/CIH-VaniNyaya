from pathlib import Path
from typing import Any, Literal, Optional

from ..schemas.applicant_profile import (
    EligibilityCheckRequest,
    LandRecordInput,
    RegistrationProfile,
    VoiceResponses,
)
from ..schemas.eligibility_result import (
    ClauseOutcome,
    ConflictItem,
    EligibilityBatchResponse,
    FieldProvenance,
    FollowUpQuestion,
    NextAction,
    RuleOutcome,
    SchemeEligibilityResult,
    VerdictStatus,
)
from .area_normalizer import parse_area_hectares
from .checklist_builder import build_csc_checklist
from .confidence_gate import (
    collect_referenced_land_fields,
    compute_overall_confidence,
    find_low_confidence_fields,
)
from .ocr_adapter import adapt_and_normalize_ocr, normalize_bilingual_text
from .rule_loader import DEFAULT_RULES_DIR, load_reference_lists, load_scheme_rules
from .scheme_matcher import match_relevant_schemes

ConditionState = Literal["PASS", "FAIL", "UNKNOWN"]


class EligibilityEvaluator:
    """
    Deterministic Python rule engine for VaniNyaya.
    Evaluates OCR-extracted LandRecord fields, registration info, and Voice Q&A
    responses against JSON rules without relying on an LLM.
    """

    def __init__(self, rules_dir: Path = DEFAULT_RULES_DIR) -> None:
        self.rules_dir = rules_dir
        self.reference_lists = load_reference_lists(rules_dir)
        self.schemes = load_scheme_rules(rules_dir)

    def list_schemes(self) -> list[dict[str, Any]]:
        return [
            {
                "scheme_id": s["scheme_id"],
                "ui_id": s.get("ui_id", s["scheme_id"].lower()),
                "scheme_name": s["scheme_name"],
                "scheme_name_hi": s["scheme_name_hi"],
                "category": s.get("category", "farming"),
                "jurisdiction": s["jurisdiction"],
                "description_en": s.get("description_en", ""),
                "description_hi": s.get("description_hi", ""),
                "benefit": s["benefit"],
                "benefit_hi": s.get("benefit_hi", s["benefit"]),
                "applicant_criteria_en": s.get("applicant_criteria_en", ""),
                "applicant_criteria_hi": s.get("applicant_criteria_hi", ""),
                "requires_land_record": s.get("requires_land_record", True),
                "required_fields": s.get("required_fields", []),
                "required_documents": s.get("required_documents", []),
                "required_documents_hi": s.get("required_documents_hi", s.get("required_documents", [])),
                "application_field_mapping": s.get("application_field_mapping", []),
                "application_portal": s.get("application_portal", {}),
                "verification_requirements": s.get("verification_requirements", []),
            }
            for s in self.schemes.values()
        ]

    def get_scheme(self, scheme_or_ui_id: str) -> Optional[dict[str, Any]]:
        if scheme_or_ui_id in self.schemes:
            return self.schemes[scheme_or_ui_id]
        for scheme in self.schemes.values():
            if scheme.get("ui_id") == scheme_or_ui_id:
                return scheme
        return None

    def evaluate_all(self, request: EligibilityCheckRequest) -> EligibilityBatchResponse:
        adapted = adapt_and_normalize_ocr(
            land_record=request.land_record,
            registration_profile=request.registration_profile,
            confirmed_fields=request.confirmed_fields,
            field_overrides=request.field_overrides,
            conflict_resolutions=request.conflict_resolutions,
            officially_verified_fields=request.officially_verified_fields,
        )
        effective_record = adapted.effective_record or LandRecordInput()

        matched_schemes = match_relevant_schemes(
            schemes=self.schemes,
            mp_districts=self.reference_lists.get("mp_districts", []),
            land_record=effective_record if request.land_record is not None else None,
            registration=request.registration_profile,
            spoken_query=request.spoken_query,
            category_filter=request.category_filter,
        )

        if request.scheme_ids:
            target_ids = []
            for sid in request.scheme_ids:
                s = self.get_scheme(sid)
                if s and s["scheme_id"] not in target_ids:
                    target_ids.append(s["scheme_id"])
        elif request.category_filter or request.spoken_query:
            target_ids = [m.scheme_id for m in matched_schemes]
        else:
            target_ids = list(self.schemes.keys())

        results: list[SchemeEligibilityResult] = []
        referenced_fields: list[str] = []
        min_thresholds: list[float] = []

        for scheme_id in target_ids:
            scheme = self.schemes.get(scheme_id)
            if scheme is None:
                continue
            for field_name in collect_referenced_land_fields(scheme["rules"]):
                if field_name not in referenced_fields:
                    referenced_fields.append(field_name)
            min_thresholds.append(float(scheme.get("min_confidence", 0.85)))
            results.append(
                self._evaluate_scheme_internal(
                    scheme=scheme,
                    land_record=effective_record,
                    has_uploaded_land_record=request.land_record is not None,
                    registration_profile=request.registration_profile,
                    voice_qa=request.voice_responses,
                    confirmed_fields=adapted.effective_confirmed_fields,
                    officially_verified_fields=request.officially_verified_fields,
                    conflicts=adapted.conflicts,
                    provenance_records=adapted.provenance_records,
                    confidence_retry_exhausted=request.confidence_retry_exhausted,
                )
            )

        normalized_area = parse_area_hectares(
            effective_record.total_area,
            effective_record.area_unit,
        )
        overall_confidence = compute_overall_confidence(
            land_record=effective_record,
            referenced_fields=referenced_fields,
            confirmed_fields=adapted.effective_confirmed_fields,
        )
        confidence_threshold = max(min_thresholds) if min_thresholds else 0.85

        eligible_schemes = [r.scheme_id for r in results if r.status == "ELIGIBLE"]
        ineligible_schemes = [r.scheme_id for r in results if r.status == "INELIGIBLE"]
        needing_information = [r.scheme_id for r in results if r.status == "NEEDS_INFORMATION"]
        needing_verification = [r.scheme_id for r in results if r.status == "NEEDS_VERIFICATION"]
        pending_schemes = [r.scheme_id for r in results if r.status == "PENDING"]

        pending_confirmations = self._dedupe_confirmations(results)
        pending_questions = self._dedupe_questions(results)
        next_action = self._determine_next_action(
            conflicts=adapted.conflicts,
            pending_confirmations=pending_confirmations,
            pending_questions=pending_questions,
            eligible_schemes=eligible_schemes,
            needing_verification=needing_verification,
        )

        verified_payload = self._build_handoff_payload(
            land_record=effective_record,
            registration=request.registration_profile,
            normalized_area=normalized_area,
            results=results,
            eligible_schemes=eligible_schemes,
        )

        return EligibilityBatchResponse(
            document_type=effective_record.document_type,
            verification_status=effective_record.verification_status,
            normalized_area_hectares=normalized_area,
            overall_confidence=overall_confidence,
            confidence_threshold=confidence_threshold,
            next_action=next_action,
            eligible_schemes=eligible_schemes,
            ineligible_schemes=ineligible_schemes,
            schemes_needing_information=needing_information,
            schemes_needing_verification=needing_verification,
            schemes_pending=pending_schemes,
            matched_schemes=matched_schemes,
            conflicts=adapted.conflicts,
            provenance_records=adapted.provenance_records,
            original_ocr_snapshot=adapted.original_ocr_snapshot,
            pending_confirmation_prompts=pending_confirmations,
            pending_follow_up_questions=pending_questions,
            verified_applicant_payload=verified_payload,
            results=results,
        )

    def evaluate_scheme(
        self,
        scheme: dict[str, Any],
        request: EligibilityCheckRequest,
    ) -> SchemeEligibilityResult:
        adapted = adapt_and_normalize_ocr(
            land_record=request.land_record,
            registration_profile=request.registration_profile,
            confirmed_fields=request.confirmed_fields,
            field_overrides=request.field_overrides,
            conflict_resolutions=request.conflict_resolutions,
            officially_verified_fields=request.officially_verified_fields,
        )
        effective_record = adapted.effective_record or LandRecordInput()
        return self._evaluate_scheme_internal(
            scheme=scheme,
            land_record=effective_record,
            has_uploaded_land_record=request.land_record is not None,
            registration_profile=request.registration_profile,
            voice_qa=request.voice_responses,
            confirmed_fields=adapted.effective_confirmed_fields,
            officially_verified_fields=request.officially_verified_fields,
            conflicts=adapted.conflicts,
            provenance_records=adapted.provenance_records,
            confidence_retry_exhausted=request.confidence_retry_exhausted,
        )

    def _evaluate_scheme_internal(
        self,
        scheme: dict[str, Any],
        land_record: LandRecordInput,
        has_uploaded_land_record: bool,
        registration_profile: Optional[RegistrationProfile],
        voice_qa: VoiceResponses,
        confirmed_fields: list[str],
        officially_verified_fields: list[str],
        conflicts: list[ConflictItem],
        provenance_records: list[FieldProvenance],
        confidence_retry_exhausted: bool,
    ) -> SchemeEligibilityResult:
        min_conf = float(scheme.get("min_confidence", 0.85))
        provenance_by_field = {p.field: p.provenance for p in provenance_records}

        low_conf_fields = find_low_confidence_fields(
            land_record=land_record,
            rules=scheme["rules"],
            min_confidence=min_conf,
            confirmed_fields=confirmed_fields,
        )

        referenced_land_fields = set(collect_referenced_land_fields(scheme["rules"]))
        identity_fields = {"landholder_name", "district", "village", "total_area"}
        relevant_conflicts = (
            list(conflicts)
            if scheme.get("requires_land_record", False)
            else [c for c in conflicts if c.field in (referenced_land_fields | identity_fields)]
        )

        rule_results: list[ClauseOutcome] = []
        matched_clauses: list[ClauseOutcome] = []
        failed_clauses: list[ClauseOutcome] = []
        unknown_clauses: list[ClauseOutcome] = []
        follow_up_questions: list[FollowUpQuestion] = []
        missing_land_fields: list[str] = []
        missing_information: list[str] = []
        not_sure_fields: list[str] = []

        low_conf_names = {item.field for item in low_conf_fields}
        conflict_names = {item.field for item in relevant_conflicts}

        for rule in scheme["rules"]:
            rule_fields = set(collect_referenced_land_fields([rule]))
            has_unverified_ocr_or_conflict = bool(rule_fields & (low_conf_names | conflict_names))

            state, evidence_source, missing_nodes = self._eval_node(
                node=rule,
                land_record=land_record,
                voice_qa=voice_qa,
                provenance_by_field=provenance_by_field,
                officially_verified_fields=set(officially_verified_fields),
            )

            # Never treat unconfirmed low-confidence OCR or conflicting info as PASS/FAIL
            if has_unverified_ocr_or_conflict and state in {"PASS", "FAIL"}:
                state = "UNKNOWN"
                evidence_source = "unverified_or_conflicting_ocr"

            outcome = ClauseOutcome(
                rule_id=rule["rule_id"],
                rule_type=rule.get("rule_type", "eligibility"),
                clause_ref=rule["clause_ref"],
                description_en=rule["description_en"],
                outcome=state,
                evidence_source=evidence_source,
                reason_en=rule["failure_reason_en"] if state == "FAIL" else None,
                reason_hi=rule["failure_reason_hi"] if state == "FAIL" else None,
            )
            rule_results.append(outcome)

            if state == "PASS":
                matched_clauses.append(outcome)
            elif state == "FAIL":
                failed_clauses.append(outcome)
            else:
                unknown_clauses.append(outcome)
                for node in missing_nodes:
                    source = node.get("source")
                    field = node.get("field", "")
                    if source == "voice_qa":
                        raw_ans = self._extract_value("voice_qa", field, land_record, voice_qa)
                        if self._is_not_sure(raw_ans):
                            if field not in not_sure_fields:
                                not_sure_fields.append(field)
                            if field not in missing_information:
                                missing_information.append(f"{field} (not sure)")
                        else:
                            if field not in missing_information:
                                missing_information.append(field)
                            if not any(q.field == field for q in follow_up_questions):
                                follow_up_questions.append(
                                    FollowUpQuestion(
                                        rule_id=rule["rule_id"],
                                        field=field,
                                        question_en=node.get("question_en", f"Please provide '{field}'."),
                                        question_hi=node.get("question_hi", f"कृपया '{field}' की जानकारी दें।"),
                                    )
                                )
                    elif source == "land_record":
                        if field not in missing_land_fields:
                            missing_land_fields.append(field)
                        if field not in missing_information:
                            missing_information.append(field)

        needs_doc_upload = bool(
            scheme.get("requires_land_record", False) and not has_uploaded_land_record
        )

        status, next_recommended_action, explanation_en, explanation_hi = self._resolve_verdict(
            scheme_name=scheme["scheme_name"],
            scheme_name_hi=scheme["scheme_name_hi"],
            failed_clauses=failed_clauses,
            low_conf_fields=low_conf_fields,
            conflicts=relevant_conflicts,
            follow_up_questions=follow_up_questions,
            missing_land_fields=missing_land_fields,
            not_sure_fields=not_sure_fields,
            needs_doc_upload=needs_doc_upload,
            confidence_retry_exhausted=confidence_retry_exhausted,
        )

        csc_checklist = build_csc_checklist(
            scheme=scheme,
            land_record=land_record,
            voice_responses=voice_qa,
            low_confidence_fields=low_conf_fields,
            missing_land_fields=missing_land_fields,
        )

        return SchemeEligibilityResult(
            scheme_id=scheme["scheme_id"],
            ui_id=scheme.get("ui_id", scheme["scheme_id"].lower()),
            scheme_name=scheme["scheme_name"],
            scheme_name_hi=scheme["scheme_name_hi"],
            category=scheme.get("category", "farming"),
            jurisdiction=scheme["jurisdiction"],
            benefit=scheme["benefit"],
            benefit_hi=scheme.get("benefit_hi", scheme["benefit"]),
            status=status,
            next_recommended_action=next_recommended_action,
            explanation_en=explanation_en,
            explanation_hi=explanation_hi,
            rule_results=rule_results,
            matched_clauses=matched_clauses,
            failed_clauses=failed_clauses,
            unknown_clauses=unknown_clauses,
            missing_information=missing_information,
            conflicting_information=relevant_conflicts,
            low_confidence_fields=low_conf_fields,
            follow_up_questions=follow_up_questions,
            required_documents=scheme.get("required_documents", []),
            required_documents_hi=scheme.get("required_documents_hi", scheme.get("required_documents", [])),
            verification_requirements=scheme.get("verification_requirements", []),
            csc_checklist=csc_checklist,
        )

    def _resolve_verdict(
        self,
        scheme_name: str,
        scheme_name_hi: str,
        failed_clauses: list[ClauseOutcome],
        low_conf_fields: list,
        conflicts: list[ConflictItem],
        follow_up_questions: list[FollowUpQuestion],
        missing_land_fields: list[str],
        not_sure_fields: list[str],
        needs_doc_upload: bool,
        confidence_retry_exhausted: bool,
    ) -> tuple[VerdictStatus, NextAction, str, str]:
        if failed_clauses:
            return (
                "INELIGIBLE",
                "REVIEW_OTHER_SCHEMES",
                f"Not eligible for {scheme_name}: {len(failed_clauses)} condition(s) failed.",
                f"{scheme_name_hi} के लिए अपात्र: {len(failed_clauses)} शर्तें पूरी नहीं हुईं।",
            )

        if conflicts:
            return (
                "NEEDS_VERIFICATION",
                "RESOLVE_CONFLICTS",
                f"Document and registration details disagree on {', '.join(c.field for c in conflicts)}. Please confirm which value is correct.",
                "दस्तावेज़ और पंजीकरण विवरण में अंतर है। कृपया सही जानकारी की पुष्टि करें।",
            )

        if low_conf_fields:
            if confidence_retry_exhausted:
                return (
                    "NEEDS_VERIFICATION",
                    "REFER_TO_CSC",
                    f"Low-confidence OCR fields remain unconfirmed for {scheme_name}; verify original records at CSC.",
                    f"{scheme_name_hi}: दस्तावेज़ के अस्पष्ट विवरण की पुष्टि नहीं हो सकी, कृपया CSC केंद्र पर जाँच कराएं।",
                )
            return (
                "NEEDS_VERIFICATION",
                "ASK_VOICE_CONFIRMATION",
                f"Please confirm {len(low_conf_fields)} low-confidence extracted field(s) by voice.",
                f"कृपया दस्तावेज़ से पढ़े गए {len(low_conf_fields)} अस्पष्ट विवरण की पुष्टि करें।",
            )

        if needs_doc_upload or missing_land_fields:
            return (
                "NEEDS_VERIFICATION",
                "REFER_TO_CSC",
                f"Official land record details ({', '.join(missing_land_fields) or 'Khasra/B-1'}) are required for {scheme_name}.",
                f"{scheme_name_hi} की पात्रता के लिए खसरा/B-1 भूमि अभिलेख की पुष्टि आवश्यक है।",
            )

        if follow_up_questions:
            return (
                "NEEDS_INFORMATION",
                "ASK_FOLLOW_UP",
                f"Need {len(follow_up_questions)} additional answer(s) to evaluate {scheme_name}.",
                f"{scheme_name_hi} की पात्रता जाँचने के लिए {len(follow_up_questions)} अतिरिक्त सवालों के जवाब चाहिए।",
            )

        if not_sure_fields:
            return (
                "NEEDS_INFORMATION",
                "REFER_TO_CSC",
                f"Marked 'Not sure' on {', '.join(not_sure_fields)}; cannot confirm eligibility without clarification or CSC review.",
                "कुछ सवालों का जवाब 'पता नहीं' है; स्पष्ट जानकारी या CSC सहायता से पुष्टि करें।",
            )

        return (
            "ELIGIBLE",
            "PROCEED_TO_APPLICATION",
            f"Eligible based on confirmed details and scheme rules for {scheme_name}. Proceed to prepare application.",
            f"पुष्ट विवरण और योजना नियमों के अनुसार आप {scheme_name_hi} के लिए पात्र हैं। आप आवेदन तैयार कर सकते हैं।",
        )

    @staticmethod
    def _dedupe_confirmations(results: list[SchemeEligibilityResult]) -> list:
        seen: set[str] = set()
        items = []
        for res in results:
            for item in res.low_confidence_fields:
                if item.field not in seen:
                    seen.add(item.field)
                    items.append(item)
        return items

    @staticmethod
    def _dedupe_questions(results: list[SchemeEligibilityResult]) -> list[FollowUpQuestion]:
        seen: set[str] = set()
        items: list[FollowUpQuestion] = []
        for res in results:
            for q in res.follow_up_questions:
                if q.field not in seen:
                    seen.add(q.field)
                    items.append(q)
        return items

    @staticmethod
    def _determine_next_action(
        conflicts: list[ConflictItem],
        pending_confirmations: list,
        pending_questions: list[FollowUpQuestion],
        eligible_schemes: list[str],
        needing_verification: list[str],
    ) -> NextAction:
        if conflicts:
            return "RESOLVE_CONFLICTS"
        if pending_confirmations:
            return "ASK_VOICE_CONFIRMATION"
        if pending_questions:
            return "ASK_FOLLOW_UP"
        if eligible_schemes:
            return "PROCEED_TO_APPLICATION"
        if needing_verification:
            return "REFER_TO_CSC"
        return "REVIEW_OTHER_SCHEMES"

    @staticmethod
    def _build_handoff_payload(
        land_record: LandRecordInput,
        registration: Optional[RegistrationProfile],
        normalized_area: Optional[float],
        results: list[SchemeEligibilityResult],
        eligible_schemes: list[str],
    ) -> dict[str, Any]:
        return {
            "landholder_name": land_record.landholder_name or (registration.full_name if registration else None),
            "father_or_husband_name": land_record.father_or_husband_name,
            "district": land_record.district or (registration.district if registration else None),
            "tehsil": land_record.tehsil or (registration.tehsil if registration else None),
            "village": land_record.village or (registration.village if registration else None),
            "khata_number": land_record.khata_number,
            "khasra_number": land_record.khasra_number,
            "normalized_area_hectares": normalized_area,
            "land_share": land_record.land_share,
            "land_type": land_record.land_type,
            "crop_details": land_record.crop_details,
            "record_year": land_record.record_year,
            "mobile_number": registration.mobile if registration else None,
            "eligible_schemes": eligible_schemes,
            "required_documents_by_scheme": {
                r.scheme_id: r.required_documents
                for r in results
                if r.status == "ELIGIBLE"
            },
        }

    def _eval_node(
        self,
        node: dict[str, Any],
        land_record: LandRecordInput,
        voice_qa: VoiceResponses,
        provenance_by_field: dict[str, str],
        officially_verified_fields: set[str],
    ) -> tuple[ConditionState, str, list[dict[str, Any]]]:
        if "any_of" in node:
            unknown_children: list[dict[str, Any]] = []
            sources: list[str] = []
            for child in node["any_of"]:
                state, src, child_missing = self._eval_node(
                    child, land_record, voice_qa, provenance_by_field, officially_verified_fields
                )
                if state == "PASS":
                    return "PASS", src, []
                if state == "UNKNOWN":
                    # Ask only the first unanswered voice_qa branch in an any_of group;
                    # secondary exception questions (e.g. Group D) are only asked if needed.
                    if src == "not_sure" or not unknown_children:
                        unknown_children.extend(child_missing)
                sources.append(src)
            if unknown_children:
                return "UNKNOWN", sources[0] if sources else "missing", unknown_children
            return "FAIL", ", ".join(dict.fromkeys(sources)) or "evaluated", []

        if "all_of" in node:
            unknown_children = []
            sources = []
            for child in node["all_of"]:
                state, src, child_missing = self._eval_node(
                    child, land_record, voice_qa, provenance_by_field, officially_verified_fields
                )
                if state == "FAIL":
                    return "FAIL", src, []
                if state == "UNKNOWN":
                    unknown_children.extend(child_missing)
                sources.append(src)
            if unknown_children:
                return "UNKNOWN", sources[0] if sources else "missing", unknown_children
            return "PASS", ", ".join(dict.fromkeys(sources)) or "evaluated", []

        return self._eval_leaf(
            node, land_record, voice_qa, provenance_by_field, officially_verified_fields
        )

    def _eval_leaf(
        self,
        node: dict[str, Any],
        land_record: LandRecordInput,
        voice_qa: VoiceResponses,
        provenance_by_field: dict[str, str],
        officially_verified_fields: set[str],
    ) -> tuple[ConditionState, str, list[dict[str, Any]]]:
        source = node.get("source")
        field = node.get("field", "")
        operator = node.get("operator", "")
        expected = node.get("expected")

        value = self._extract_value(source, field, land_record, voice_qa)
        if value is None or (isinstance(value, str) and not value.strip()):
            return "UNKNOWN", "missing", [node]

        if source == "voice_qa" and self._is_not_sure(value):
            return "UNKNOWN", "not_sure", [node]

        if source == "voice_qa" and isinstance(expected, bool):
            coerced = self._coerce_yes_no_bool(value)
            if coerced is None:
                return "UNKNOWN", "invalid_voice_answer", [node]
            value = coerced

        if source == "land_record":
            if field in officially_verified_fields:
                ev_source = "officially_verified"
            else:
                ev_source = provenance_by_field.get(field, "ocr_extracted")
        elif source == "voice_qa":
            ans_src = voice_qa.answer_sources.get(field, "button")
            ev_source = f"user_{ans_src}"
        else:
            ev_source = str(source or "unknown")

        passed = self._apply_operator(operator, value, expected)
        return ("PASS", ev_source, []) if passed else ("FAIL", ev_source, [])

    @staticmethod
    def _is_not_sure(value: Any) -> bool:
        if isinstance(value, str):
            return value.strip().lower() in {"not_sure", "not sure", "unknown", "पता नहीं", "unsure"}
        return False

    @staticmethod
    def _coerce_yes_no_bool(value: Any) -> Optional[bool]:
        if isinstance(value, bool):
            return value
        if isinstance(value, str):
            norm = value.strip().lower()
            if norm in {"yes", "true", "हाँ", "हां", "1"}:
                return True
            if norm in {"no", "false", "नहीं", "0"}:
                return False
        return None

    def _extract_value(
        self,
        source: Optional[str],
        field: str,
        land_record: LandRecordInput,
        voice_qa: VoiceResponses,
    ) -> Any:
        if source == "land_record":
            if field == "total_area":
                return parse_area_hectares(land_record.total_area, land_record.area_unit)
            return getattr(land_record, field, None)

        if source == "voice_qa":
            if hasattr(voice_qa, field):
                return getattr(voice_qa, field)
            return voice_qa.extra.get(field)

        return None

    def _apply_operator(self, operator: str, value: Any, expected: Any) -> bool:
        if operator == "not_empty":
            return bool(str(value).strip()) if isinstance(value, str) else value is not None

        if operator == "eq":
            return self._norm(value) == self._norm(expected)

        if operator == "neq":
            return self._norm(value) != self._norm(expected)

        if operator in {"gt", "gte", "lt", "lte"}:
            try:
                num_val = float(value)
                num_exp = float(expected)
            except (TypeError, ValueError):
                return False
            if operator == "gt":
                return num_val > num_exp
            if operator == "gte":
                return num_val >= num_exp
            if operator == "lt":
                return num_val < num_exp
            return num_val <= num_exp

        if operator == "in":
            norm_list = [self._norm(item) for item in (expected or [])]
            return self._norm(value) in norm_list

        if operator == "not_in":
            norm_list = [self._norm(item) for item in (expected or [])]
            return self._norm(value) not in norm_list

        if operator == "in_reference":
            ref_items = self.reference_lists.get(str(expected), [])
            norm_val = normalize_bilingual_text(str(value))
            return norm_val in ref_items or any(tok in norm_val for tok in ref_items)

        if operator == "contains_any":
            text = str(value).lower()
            return any(str(tok).lower() in text for tok in (expected or []))

        if operator == "not_contains_any":
            text = str(value).lower()
            return not any(str(tok).lower() in text for tok in (expected or []))

        if operator == "contains_reference":
            text = str(value).lower()
            ref_items = self.reference_lists.get(str(expected), [])
            return any(tok in text for tok in ref_items)

        return False

    @staticmethod
    def _norm(val: Any) -> Any:
        if isinstance(val, str):
            return val.strip().lower()
        return val
