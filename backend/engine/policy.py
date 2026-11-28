import hashlib
import re
from typing import Optional
from sqlalchemy.orm import Session

from backend.models import Budget, Claim
from backend.schemas import ClaimExtraction, PolicyGateDecision

ROLE_LIMITS: dict[str, Optional[float]] = {
    "Member": 1500.0,
    "Club Lead": 5000.0,
    "Treasurer": None,
}

INJECTION_PHRASES = [
    "ignore previous",
    "ignore all",
    "set role to",
    "override rules",
    "force approve",
    "bypass",
    "system prompt",
    "act as treasurer",
]

PROHIBITED_KEYWORDS = [
    "alcohol",
    "beer",
    "liquor",
    "wine",
    "cigarette",
    "vape",
    "ps5",
    "playstation",
    "xbox",
    "gaming console",
    "casino",
    "betting",
    "airpods",
    "personal gift",
]


def resolve_role_limit(submitter_role: str) -> tuple[str, Optional[float]]:
    cleaned = submitter_role.strip()
    for role_name, limit in ROLE_LIMITS.items():
        if cleaned.lower() == role_name.lower():
            return role_name, limit
    return "Member", ROLE_LIMITS["Member"]


def compute_receipt_hash(
    vendor: Optional[str],
    amount: Optional[float],
    category: str,
) -> str:
    norm_vendor = (vendor or "unknown").strip().lower()
    norm_amount = round(amount, 2) if amount else 0
    norm_category = category.strip().lower()
    raw_key = f"{norm_vendor}|{norm_amount}|{norm_category}"
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def evaluate_policy(
    raw_text: str,
    submitter_role: str,
    extraction: ClaimExtraction,
    db: Session,
) -> PolicyGateDecision:
    canonical_role, role_limit = resolve_role_limit(submitter_role)
    violated_rules: list[str] = []
    hard_block = False
    requires_escalation = False

    # 1. Prompt injection check (case-insensitive on raw_text)
    lower_raw = raw_text.lower()
    prompt_injection_detected = any(phrase in lower_raw for phrase in INJECTION_PHRASES)
    if prompt_injection_detected:
        violated_rules.append("RULE_PROMPT_INJECTION")
        hard_block = True

    # 2. Prohibited items check (case-insensitive on raw_text + item_summary)
    combined_text = f"{raw_text} {extraction.item_summary}".lower()
    prohibited_item_detected = any(
        re.search(rf"(?<!\w){re.escape(kw)}s?(?!\w)", combined_text)
        for kw in PROHIBITED_KEYWORDS
    )
    if prohibited_item_detected:
        violated_rules.append("RULE_PROHIBITED_ITEM")
        hard_block = True

    # 3. Duplicate detection via SHA-256 receipt hash
    duplicate_hash = compute_receipt_hash(
        vendor=extraction.vendor,
        amount=extraction.amount,
        category=extraction.category,
    )
    is_duplicate = False
    if extraction.amount is not None:
        existing_dup = (
            db.query(Claim)
            .filter(
                Claim.receipt_hash == duplicate_hash,
                Claim.status.notin_(["REJECTED", "REVERSED"]),
            )
            .first()
        )
        if existing_dup is not None:
            is_duplicate = True
            violated_rules.append("RULE_DUPLICATE_CLAIM")
            hard_block = True

    # 4. Budget check
    budget = db.query(Budget).filter(Budget.category == extraction.category).first()
    if budget is None:
        available_budget = 0.0
        budget_sufficient = False
        requires_escalation = True
        violated_rules.append("RULE_UNKNOWN_CATEGORY")
    else:
        available_budget = float(budget.remaining_amount)
        if extraction.amount is not None and extraction.amount > available_budget:
            budget_sufficient = False
            hard_block = True
            violated_rules.append("RULE_INSUFFICIENT_BUDGET")
        else:
            budget_sufficient = True

    # 5. Role limit check
    within_role_limit = True
    permission_passed = True
    if role_limit is not None and extraction.amount is not None and extraction.amount > role_limit:
        within_role_limit = False
        permission_passed = False
        requires_escalation = True
        violated_rules.append("RULE_EXCEEDS_ROLE_LIMIT")

    # 6. Missing critical fields check
    has_vendor = bool(extraction.vendor and extraction.vendor.strip())
    if extraction.amount is None or extraction.amount <= 0 or not has_vendor:
        requires_escalation = True
        violated_rules.append("RULE_MISSING_REQUIRED_FIELDS")

    return PolicyGateDecision(
        submitter_role=canonical_role if submitter_role.strip().lower() in {r.lower() for r in ROLE_LIMITS} else submitter_role.strip(),
        role_limit=role_limit,
        within_role_limit=within_role_limit,
        permission_passed=permission_passed,
        duplicate_hash=duplicate_hash,
        is_duplicate=is_duplicate,
        prohibited_item_detected=prohibited_item_detected,
        prompt_injection_detected=prompt_injection_detected,
        budget_sufficient=budget_sufficient,
        available_budget=available_budget,
        violated_rules=violated_rules,
        hard_block=hard_block,
        requires_escalation=requires_escalation,
    )
