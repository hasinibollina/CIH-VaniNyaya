from pathlib import Path
from typing import Any, Literal, Optional

from ..schemas.applicant_profile import EligibilityCheckRequest, LandRecordInput, VoiceResponses
from ..schemas.eligibility_result import (
    ClauseOutcome,
    EligibilityBatchResponse,
    FollowUpQuestion,
    LowConfidenceField,
    NextAction,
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
from .rule_loader import DEFAULT_RULES_DIR, load_reference_lists, load_scheme_rules

ConditionState = Literal["PASS", "FAIL", "MISSING"]

_OVERRIDABLE_LAND_FIELDS = {
    "document_type",
    "district",
    "tehsil",
    "village",
    "landholder_name",
    "father_or_husband_name",
    "khata_number",
    "khasra_number",
    "total_area",
    "area_unit",
    "land_share",
    "land_type",
    "crop_details",
    "record_year",
}


class EligibilityEvaluator:
    """
    Deterministic Python rule engine for VaniNyaya.
    Evaluates verified LandRecord fields and Voice Q&A responses against JSON rules
    without invoking any LLM.
    """

    def __init__(self, rules_dir: Path = DEFAULT_RULES_DIR) -> None:
        self.rules_dir = rules_dir
        self.reference_lists = load_reference_lists(rules_dir)
        self.schemes = load_scheme_rules(rules_dir)

    def list_schemes(self) -> list[dict[str, Any]]:
        return [
            {
                "scheme_id": s["scheme_id"],
                "scheme_name": s["scheme_name"],
                "scheme_name_hi": s["scheme_name_hi"],
                "jurisdiction": s["jurisdiction"],
                "benefit": s["benefit"],
                "required_documents": s.get("required_documents", []),
            }
            for s in self.schemes.values()
        ]

    def evaluate_all(self, request: EligibilityCheckRequest) -> EligibilityBatchResponse:
        effective_request = self._apply_overrides(request)
        target_ids = effective_request.scheme_ids or list(self.schemes.keys())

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
            results.append(self._evaluate_scheme_internal(scheme, effective_request))

        normalized_area = parse_area_hectares(
            effective_request.land_record.total_area,
            effective_request.land_record.area_unit,
        )
        overall_confidence = compute_overall_confidence(
            land_record=effective_request.land_record,
            referenced_fields=referenced_fields,
            confirmed_fields=effective_request.confirmed_fields,
        )
        confidence_threshold = max(min_thresholds) if min_thresholds else 0.85

        eligible_schemes = [r.scheme_id for r in results if r.status == "ELIGIBLE"]
        ineligible_schemes = [r.scheme_id for r in results if r.status == "INELIGIBLE"]
        needing_confirmation = [r.scheme_id for r in results if r.status == "NEEDS_VOICE_CONFIRMATION"]
        needing_more_info = [r.scheme_id for r in results if r.status == "NEEDS_MORE_INFO"]
        needing_human_review = [r.scheme_id for r in results if r.status == "NEEDS_HUMAN_REVIEW"]

        pending_confirmations = self._dedupe_confirmations(results)
        pending_questions = self._dedupe_questions(results)
        next_action = self._determine_next_action(
            needing_confirmation=needing_confirmation,
            needing_more_info=needing_more_info,
            eligible_schemes=eligible_schemes,
            ineligible_schemes=ineligible_schemes,
            needing_human_review=needing_human_review,
        )

        verified_payload = self._build_handoff_payload(
            land_record=effective_request.land_record,
            normalized_area=normalized_area,
            results=results,
            eligible_schemes=eligible_schemes,
        )

        return EligibilityBatchResponse(
            document_type=effective_request.land_record.document_type,
            verification_status=effective_request.land_record.verification_status,
            normalized_area_hectares=normalized_area,
            overall_confidence=overall_confidence,
            confidence_threshold=confidence_threshold,
            next_action=next_action,
            eligible_schemes=eligible_schemes,
            ineligible_schemes=ineligible_schemes,
            schemes_needing_confirmation=needing_confirmation,
            schemes_needing_more_info=needing_more_info,
            schemes_needing_human_review=needing_human_review,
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
        effective_request = self._apply_overrides(request)
        return self._evaluate_scheme_internal(scheme, effective_request)

    def _apply_overrides(self, request: EligibilityCheckRequest) -> EligibilityCheckRequest:
        if not request.field_overrides:
            return request
        valid_updates = {
            k: v
            for k, v in request.field_overrides.items()
            if k in _OVERRIDABLE_LAND_FIELDS and v is not None
        }
        if not valid_updates:
            return request
        updated_record = request.land_record.model_copy(update=valid_updates)
        merged_confirmed = list(
            dict.fromkeys([*request.confirmed_fields, *valid_updates.keys()])
        )
        return request.model_copy(
            update={
                "land_record": updated_record,
                "confirmed_fields": merged_confirmed,
            }
        )

    def _evaluate_scheme_internal(
        self,
        scheme: dict[str, Any],
        request: EligibilityCheckRequest,
    ) -> SchemeEligibilityResult:
        land_record = request.land_record
        voice_qa = request.voice_responses
        min_conf = float(scheme.get("min_confidence", 0.85))

        low_conf_fields = find_low_confidence_fields(
            land_record=land_record,
            rules=scheme["rules"],
            min_confidence=min_conf,
            confirmed_fields=request.confirmed_fields,
        )

        matched_clauses: list[ClauseOutcome] = []
        failed_clauses: list[ClauseOutcome] = []
        follow_up_questions: list[FollowUpQuestion] = []
        missing_land_fields: list[str] = []

        for rule in scheme["rules"]:
            state, missing_nodes = self._eval_node(rule, land_record, voice_qa)
            if state == "PASS":
                matched_clauses.append(
                    ClauseOutcome(
                        rule_id=rule["rule_id"],
                        clause_ref=rule["clause_ref"],
                        description_en=rule["description_en"],
                        status="PASS",
                    )
                )
            elif state == "FAIL":
                failed_clauses.append(
                    ClauseOutcome(
                        rule_id=rule["rule_id"],
                        clause_ref=rule["clause_ref"],
                        description_en=rule["description_en"],
                        status="FAIL",
                        reason_en=rule["failure_reason_en"],
                        reason_hi=rule["failure_reason_hi"],
                    )
                )
            else:
                for node in missing_nodes:
                    source = node.get("source")
                    field = node.get("field", "")
                    if source == "voice_qa":
                        if not any(q.field == field for q in follow_up_questions):
                            follow_up_questions.append(
                                FollowUpQuestion(
                                    rule_id=rule["rule_id"],
                                    field=field,
                                    question_en=node.get(
                                        "question_en",
                                        f"Please provide '{field}'.",
                                    ),
                                    question_hi=node.get(
                                        "question_hi",
                                        f"कृपया '{field}' की जानकारी दें।",
                                    ),
                                )
                            )
                    elif source == "land_record" and field not in missing_land_fields:
                        missing_land_fields.append(field)

        low_conf_names = {item.field for item in low_conf_fields}
        rule_by_id = {r["rule_id"]: r for r in scheme["rules"]}
        hard_failures = [
            fc for fc in failed_clauses
            if not (set(collect_referenced_land_fields([rule_by_id[fc.rule_id]])) & low_conf_names)
        ]

        status, summary_en, summary_hi = self._resolve_verdict(
            scheme_name=scheme["scheme_name"],
            scheme_name_hi=scheme["scheme_name_hi"],
            failed_clauses=hard_failures,
            low_conf_fields=low_conf_fields,
            follow_up_questions=follow_up_questions,
            missing_land_fields=missing_land_fields,
            confidence_retry_exhausted=request.confidence_retry_exhausted,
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
            scheme_name=scheme["scheme_name"],
            scheme_name_hi=scheme["scheme_name_hi"],
            jurisdiction=scheme["jurisdiction"],
            benefit=scheme["benefit"],
            status=status,
            summary_en=summary_en,
            summary_hi=summary_hi,
            matched_clauses=matched_clauses,
            failed_clauses=failed_clauses,
            low_confidence_fields=low_conf_fields,
            follow_up_questions=follow_up_questions,
            required_documents=scheme.get("required_documents", []),
            csc_checklist=csc_checklist,
        )

    @staticmethod
    def _dedupe_confirmations(results: list[SchemeEligibilityResult]) -> list[LowConfidenceField]:
        seen: set[str] = set()
        items: list[LowConfidenceField] = []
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
        needing_confirmation: list[str],
        needing_more_info: list[str],
        eligible_schemes: list[str],
        ineligible_schemes: list[str],
        needing_human_review: list[str],
    ) -> NextAction:
        if needing_confirmation:
            return "ASK_VOICE_CONFIRMATION"
        if needing_more_info:
            return "ASK_FOLLOW_UP"
        if needing_human_review and not eligible_schemes and not ineligible_schemes:
            return "REFER_TO_CSC"
        return "DELIVER_VERDICT"

    @staticmethod
    def _build_handoff_payload(
        land_record: LandRecordInput,
        normalized_area: Optional[float],
        results: list[SchemeEligibilityResult],
        eligible_schemes: list[str],
    ) -> dict[str, Any]:
        return {
            "landholder_name": land_record.landholder_name,
            "father_or_husband_name": land_record.father_or_husband_name,
            "district": land_record.district,
            "tehsil": land_record.tehsil,
            "village": land_record.village,
            "khata_number": land_record.khata_number,
            "khasra_number": land_record.khasra_number,
            "normalized_area_hectares": normalized_area,
            "land_share": land_record.land_share,
            "land_type": land_record.land_type,
            "crop_details": land_record.crop_details,
            "record_year": land_record.record_year,
            "eligible_schemes": eligible_schemes,
            "required_documents_by_scheme": {
                r.scheme_id: r.required_documents
                for r in results
                if r.status == "ELIGIBLE"
            },
        }

    def _resolve_verdict(
        self,
        scheme_name: str,
        scheme_name_hi: str,
        failed_clauses: list[ClauseOutcome],
        low_conf_fields: list,
        follow_up_questions: list[FollowUpQuestion],
        missing_land_fields: list[str],
        confidence_retry_exhausted: bool,
    ) -> tuple[VerdictStatus, str, str]:
        if failed_clauses:
            return (
                "INELIGIBLE",
                f"Not eligible for {scheme_name}: {len(failed_clauses)} rule(s) failed.",
                f"{scheme_name_hi} के लिए अपात्र: {len(failed_clauses)} शर्तें पूरी नहीं हुईं।",
            )

        if low_conf_fields:
            if confidence_retry_exhausted:
                return (
                    "NEEDS_HUMAN_REVIEW",
                    f"Refer to CSC/human review: low-confidence land record fields remain unconfirmed for {scheme_name}.",
                    f"{scheme_name_hi}: दस्तावेज़ के अस्पष्ट विवरण की पुष्टि नहीं हो सकी, कृपया CSC केंद्र से जांच कराएं।",
                )
            return (
                "NEEDS_VOICE_CONFIRMATION",
                f"Please confirm {len(low_conf_fields)} low-confidence land record field(s) by voice.",
                f"कृपया भूमि अभिलेख के {len(low_conf_fields)} अस्पष्ट विवरण की बोलकर पुष्टि करें।",
            )

        if missing_land_fields:
            return (
                "NEEDS_HUMAN_REVIEW",
                f"Required land record fields ({', '.join(missing_land_fields)}) are missing or unreadable; refer to CSC checklist or retake photo.",
                "भूमि अभिलेख के आवश्यक विवरण स्पष्ट नहीं हैं; कृपया स्पष्ट फोटो लें या CSC केंद्र से सहायता लें।",
            )

        if follow_up_questions:
            return (
                "NEEDS_MORE_INFO",
                f"Need {len(follow_up_questions)} additional voice answer(s) to finalize {scheme_name}.",
                f"{scheme_name_hi} की पात्रता जांचने के लिए {len(follow_up_questions)} अतिरिक्त प्रश्नों के उत्तर आवश्यक हैं।",
            )

        return (
            "ELIGIBLE",
            f"Provisionally eligible for {scheme_name} based on verified rules and official clauses.",
            f"आप {scheme_name_hi} के लिए प्रारंभिक रूप से पात्र हैं।",
        )

    def _eval_node(
        self,
        node: dict[str, Any],
        land_record: LandRecordInput,
        voice_qa: VoiceResponses,
    ) -> tuple[ConditionState, list[dict[str, Any]]]:
        if "any_of" in node:
            missing_children: list[dict[str, Any]] = []
            for child in node["any_of"]:
                state, child_missing = self._eval_node(child, land_record, voice_qa)
                if state == "PASS":
                    return "PASS", []
                if state == "MISSING":
                    missing_children.extend(child_missing)
            if missing_children:
                return "MISSING", missing_children
            return "FAIL", []

        if "all_of" in node:
            missing_children = []
            for child in node["all_of"]:
                state, child_missing = self._eval_node(child, land_record, voice_qa)
                if state == "FAIL":
                    return "FAIL", []
                if state == "MISSING":
                    missing_children.extend(child_missing)
            if missing_children:
                return "MISSING", missing_children
            return "PASS", []

        return self._eval_leaf(node, land_record, voice_qa)

    def _eval_leaf(
        self,
        node: dict[str, Any],
        land_record: LandRecordInput,
        voice_qa: VoiceResponses,
    ) -> tuple[ConditionState, list[dict[str, Any]]]:
        source = node.get("source")
        field = node.get("field", "")
        operator = node.get("operator", "")
        expected = node.get("expected")

        value = self._extract_value(source, field, land_record, voice_qa)
        if value is None or (isinstance(value, str) and not value.strip()):
            return "MISSING", [node]

        passed = self._apply_operator(operator, value, expected)
        return ("PASS", []) if passed else ("FAIL", [])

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
            return str(value).strip().lower() in ref_items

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
