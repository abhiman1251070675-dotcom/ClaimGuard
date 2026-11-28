from typing import Optional

from backend.models import Budget
from backend.schemas import ClaimExtraction, PolicyGateDecision, RoutingDecision


def route_claim(
    extraction: ClaimExtraction,
    policy: PolicyGateDecision,
    budget: Optional[Budget],
) -> RoutingDecision:
    extraction_score = round(max(0.0, min(1.0, extraction.extraction_confidence)), 2)

    if extraction.amount is not None and budget is not None and budget.historical_std > 0:
        anomaly_z_score = round(
            max(0.0, (extraction.amount - budget.historical_avg) / budget.historical_std),
            2,
        )
    else:
        anomaly_z_score = 0.0

    if anomaly_z_score <= 1.5:
        anomaly_penalty = 0.0
    elif anomaly_z_score <= 2.5:
        anomaly_penalty = 0.15
    else:
        anomaly_penalty = 0.30

    missing_penalty = round(min(0.45, 0.15 * len(extraction.missing_fields)), 2)
    policy_penalty = 0.20 if not policy.within_role_limit else 0.0

    final_confidence = round(
        max(
            0.0,
            min(
                1.0,
                extraction_score - anomaly_penalty - missing_penalty - policy_penalty,
            ),
        ),
        2,
    )

    # Exact precedence order
    if extraction.llm_status == "FALLBACK_ERROR":
        return RoutingDecision(
            extraction_score=extraction_score,
            anomaly_z_score=anomaly_z_score,
            anomaly_penalty=anomaly_penalty,
            missing_penalty=missing_penalty,
            policy_penalty=policy_penalty,
            final_confidence=0.0,
            action="ESCALATE_HUMAN",
            reason_codes=["LLM_UNAVAILABLE"],
            explanation="LLM extraction failed or was unavailable; escalated for human treasurer review.",
        )

    if policy.hard_block:
        return RoutingDecision(
            extraction_score=extraction_score,
            anomaly_z_score=anomaly_z_score,
            anomaly_penalty=anomaly_penalty,
            missing_penalty=missing_penalty,
            policy_penalty=policy_penalty,
            final_confidence=final_confidence,
            action="HARD_REJECT",
            reason_codes=list(policy.violated_rules),
            explanation=f"Hard policy block triggered: {', '.join(policy.violated_rules)}.",
        )

    if policy.requires_escalation:
        reasons = list(policy.violated_rules) if policy.violated_rules else ["POLICY_ESCALATION"]
        return RoutingDecision(
            extraction_score=extraction_score,
            anomaly_z_score=anomaly_z_score,
            anomaly_penalty=anomaly_penalty,
            missing_penalty=missing_penalty,
            policy_penalty=policy_penalty,
            final_confidence=final_confidence,
            action="ESCALATE_HUMAN",
            reason_codes=reasons,
            explanation=f"Policy requires human review: {', '.join(reasons)}.",
        )

    if final_confidence >= 0.85:
        return RoutingDecision(
            extraction_score=extraction_score,
            anomaly_z_score=anomaly_z_score,
            anomaly_penalty=anomaly_penalty,
            missing_penalty=missing_penalty,
            policy_penalty=policy_penalty,
            final_confidence=final_confidence,
            action="AUTO_APPROVE",
            reason_codes=["PASSED_ALL_GATES"],
            explanation="All policy checks passed with high confidence; auto-approved.",
        )

    if final_confidence >= 0.50:
        return RoutingDecision(
            extraction_score=extraction_score,
            anomaly_z_score=anomaly_z_score,
            anomaly_penalty=anomaly_penalty,
            missing_penalty=missing_penalty,
            policy_penalty=policy_penalty,
            final_confidence=final_confidence,
            action="ESCALATE_HUMAN",
            reason_codes=["MODERATE_CONFIDENCE_REVIEW"],
            explanation=f"Moderate confidence ({final_confidence:.2f}); escalated for human review.",
        )

    return RoutingDecision(
        extraction_score=extraction_score,
        anomaly_z_score=anomaly_z_score,
        anomaly_penalty=anomaly_penalty,
        missing_penalty=missing_penalty,
        policy_penalty=policy_penalty,
        final_confidence=final_confidence,
        action="HARD_REJECT",
        reason_codes=["LOW_CONFIDENCE_REJECT"],
        explanation=f"Confidence ({final_confidence:.2f}) fell below minimum threshold; rejected.",
    )
