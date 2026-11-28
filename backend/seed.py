import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from backend.engine.policy import compute_receipt_hash
from backend.models import AuditEvent, Budget, Claim, LedgerTransaction
from backend.schemas import ClaimExtraction, PolicyGateDecision, RoutingDecision

SEED_BUDGETS = [
    {
        "category": "Food & Refreshments",
        "allocated_amount": 15000.0,
        "remaining_amount": 14550.0,
        "historical_avg": 1200.0,
        "historical_std": 600.0,
    },
    {
        "category": "Event Logistics & Printing",
        "allocated_amount": 20000.0,
        "remaining_amount": 19200.0,
        "historical_avg": 1500.0,
        "historical_std": 700.0,
    },
    {
        "category": "AV & Equipment Rental",
        "allocated_amount": 25000.0,
        "remaining_amount": 25000.0,
        "historical_avg": 3000.0,
        "historical_std": 1200.0,
    },
    {
        "category": "Travel & Transport",
        "allocated_amount": 10000.0,
        "remaining_amount": 10000.0,
        "historical_avg": 600.0,
        "historical_std": 300.0,
    },
    {
        "category": "Software & Cloud",
        "allocated_amount": 12000.0,
        "remaining_amount": 12000.0,
        "historical_avg": 1800.0,
        "historical_std": 800.0,
    },
]


def seed_db(db: Session) -> tuple[int, int]:
    """Idempotently seed club budgets and 2 realistic historical claims."""
    if db.query(Budget).count() > 0:
        return 0, 0

    now = datetime.now(timezone.utc)

    for b in SEED_BUDGETS:
        db.add(Budget(**b, updated_at=now))
    db.flush()

    historical_items = [
        {
            "raw_text": "Workshop chai and snacks 450 INR",
            "submitter_name": "Riya Sharma",
            "submitter_role": "Member",
            "vendor": "Campus Chai Stall",
            "amount": 450.0,
            "category": "Food & Refreshments",
            "event_name": "Freshers Workshop",
            "item_summary": "Chai and snacks for workshop",
            "before_balance": 15000.0,
            "after_balance": 14550.0,
            "available_budget": 15000.0,
            "created_at": now - timedelta(days=2),
        },
        {
            "raw_text": "Orientation posters 800 INR",
            "submitter_name": "Arjun Mehta",
            "submitter_role": "Club Lead",
            "vendor": "Campus Print Hub",
            "amount": 800.0,
            "category": "Event Logistics & Printing",
            "event_name": "Club Orientation",
            "item_summary": "Printed orientation posters",
            "before_balance": 20000.0,
            "after_balance": 19200.0,
            "available_budget": 20000.0,
            "created_at": now - timedelta(days=1),
        },
    ]

    for item in historical_items:
        receipt_hash = compute_receipt_hash(
            vendor=item["vendor"],
            amount=item["amount"],
            category=item["category"],
        )
        extraction = ClaimExtraction(
            vendor=item["vendor"],
            amount=item["amount"],
            currency="INR",
            category=item["category"],
            event_name=item["event_name"],
            item_summary=item["item_summary"],
            missing_fields=[],
            extraction_confidence=0.95,
            llm_status="OK",
            error_message=None,
        )
        role_limit = 1500.0 if item["submitter_role"] == "Member" else 5000.0
        policy = PolicyGateDecision(
            submitter_role=item["submitter_role"],
            role_limit=role_limit,
            within_role_limit=True,
            permission_passed=True,
            duplicate_hash=receipt_hash,
            is_duplicate=False,
            prohibited_item_detected=False,
            prompt_injection_detected=False,
            budget_sufficient=True,
            available_budget=item["available_budget"],
            violated_rules=[],
            hard_block=False,
            requires_escalation=False,
        )
        routing = RoutingDecision(
            extraction_score=0.95,
            anomaly_z_score=0.0,
            anomaly_penalty=0.0,
            missing_penalty=0.0,
            policy_penalty=0.0,
            final_confidence=0.95,
            action="AUTO_APPROVE",
            reason_codes=["PASSED_ALL_GATES"],
            explanation="All policy checks passed with high confidence; auto-approved.",
        )

        claim = Claim(
            raw_text=item["raw_text"],
            submitter_name=item["submitter_name"],
            submitter_role=item["submitter_role"],
            status="AUTO_APPROVED",
            receipt_hash=receipt_hash,
            extracted_json=extraction.model_dump_json(),
            policy_json=policy.model_dump_json(),
            routing_json=routing.model_dump_json(),
            final_confidence=0.95,
            created_at=item["created_at"],
            updated_at=item["created_at"],
        )
        db.add(claim)
        db.flush()

        tx = LedgerTransaction(
            claim_id=claim.id,
            category=item["category"],
            amount=item["amount"],
            before_balance=item["before_balance"],
            after_balance=item["after_balance"],
            tx_type="DEBIT",
            status="ACTIVE",
            actor="SYSTEM_AUTO_APPROVE",
            note=f"Seeded historical auto-approved claim #{claim.id}: {item['item_summary']}",
            created_at=item["created_at"],
        )
        db.add(tx)

        audit = AuditEvent(
            claim_id=claim.id,
            event_type="CLAIM_AUTO_APPROVED",
            actor="SYSTEM_AUTO_APPROVE",
            details_json=json.dumps(
                {
                    "amount": item["amount"],
                    "category": item["category"],
                    "vendor": item["vendor"],
                    "seeded": True,
                }
            ),
            created_at=item["created_at"],
        )
        db.add(audit)

    db.commit()
    return len(SEED_BUDGETS), len(historical_items)
