import json
import os
import re
import subprocess
import sys
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.database import SessionLocal, get_db, init_db
from backend.engine.extractor import extract_claim
from backend.engine.policy import ROLE_LIMITS, compute_receipt_hash, evaluate_policy
from backend.engine.router import route_claim
from backend.models import AuditEvent, Budget, Claim, LedgerTransaction
from backend.schemas import (
    AuditEventOut,
    BudgetOut,
    ClaimDetailResponse,
    ClaimExtraction,
    ClaimOut,
    ClaimReviewRequest,
    ClaimReviewResponse,
    ClaimSubmitRequest,
    ClaimSubmitResponse,
    DashboardResponse,
    DashboardSummary,
    DemoResetResponse,
    HealthResponse,
    LedgerResponse,
    LedgerTransactionOut,
    PolicyGateDecision,
    RoutingDecision,
    TestCaseResult,
    TestSuiteRunResponse,
    TransactionRevertRequest,
    TransactionRevertResponse,
)
from backend.seed import seed_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_db(db)
    finally:
        db.close()
    yield


app = FastAPI(title="ClaimGuard API", version="1.0.0", lifespan=lifespan)

_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_claim(claim: Claim) -> ClaimOut:
    extraction = ClaimExtraction.model_validate_json(claim.extracted_json)
    policy = PolicyGateDecision.model_validate_json(claim.policy_json)
    routing = RoutingDecision.model_validate_json(claim.routing_json)
    return ClaimOut(
        id=claim.id,
        raw_text=claim.raw_text,
        submitter_name=claim.submitter_name,
        submitter_role=claim.submitter_role,
        status=claim.status,
        receipt_hash=claim.receipt_hash,
        extraction=extraction,
        policy=policy,
        routing=routing,
        final_confidence=claim.final_confidence,
        created_at=claim.created_at,
        updated_at=claim.updated_at,
    )


def _serialize_audit(event: AuditEvent) -> AuditEventOut:
    try:
        details = json.loads(event.details_json)
    except Exception:
        details = {"raw": event.details_json}
    return AuditEventOut(
        id=event.id,
        claim_id=event.claim_id,
        event_type=event.event_type,
        actor=event.actor,
        details=details,
        created_at=event.created_at,
    )


@app.get("/api/health", response_model=HealthResponse)
def get_health():
    return HealthResponse(
        status="ok",
        model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        gemini_configured=bool(os.getenv("GEMINI_API_KEY")),
    )


@app.get("/api/dashboard", response_model=DashboardResponse)
def get_dashboard(db: Session = Depends(get_db)):
    budgets = db.query(Budget).order_by(Budget.id.asc()).all()
    claims = db.query(Claim).all()
    active_debits = (
        db.query(LedgerTransaction)
        .filter(
            LedgerTransaction.tx_type == "DEBIT",
            LedgerTransaction.status == "ACTIVE",
        )
        .all()
    )

    summary = DashboardSummary(
        auto_approved=sum(1 for c in claims if c.status == "AUTO_APPROVED"),
        pending_review=sum(1 for c in claims if c.status == "PENDING_REVIEW"),
        human_approved=sum(1 for c in claims if c.status == "APPROVED_BY_HUMAN"),
        rejected=sum(1 for c in claims if c.status == "REJECTED"),
        reversed=sum(1 for c in claims if c.status == "REVERSED"),
        total_disbursed=round(sum(tx.amount for tx in active_debits), 2),
    )

    return DashboardResponse(
        budgets=[BudgetOut.model_validate(b) for b in budgets],
        role_limits=ROLE_LIMITS,
        summary=summary,
    )


@app.post("/api/claims/submit", response_model=ClaimSubmitResponse)
def submit_claim(req: ClaimSubmitRequest, db: Session = Depends(get_db)):
    # Decision 1: LLM Extraction
    extraction = extract_claim(
        raw_text=req.raw_text,
        simulate_llm_failure=req.simulate_llm_failure,
    )

    # Decision 2: Deterministic Policy & RBAC Gate
    policy = evaluate_policy(
        raw_text=req.raw_text,
        submitter_role=req.submitter_role,
        extraction=extraction,
        db=db,
    )

    # Decision 3: Structured Risk Scoring & Routing
    budget = db.query(Budget).filter(Budget.category == extraction.category).first()
    routing = route_claim(extraction=extraction, policy=policy, budget=budget)

    status_map = {
        "AUTO_APPROVE": "AUTO_APPROVED",
        "ESCALATE_HUMAN": "PENDING_REVIEW",
        "HARD_REJECT": "REJECTED",
    }
    claim_status = status_map[routing.action]

    claim = Claim(
        raw_text=req.raw_text,
        submitter_name=req.submitter_name,
        submitter_role=req.submitter_role,
        status=claim_status,
        receipt_hash=policy.duplicate_hash,
        extracted_json=extraction.model_dump_json(),
        policy_json=policy.model_dump_json(),
        routing_json=routing.model_dump_json(),
        final_confidence=routing.final_confidence,
    )
    db.add(claim)
    db.flush()

    db.add(
        AuditEvent(
            claim_id=claim.id,
            event_type=f"CLAIM_{claim_status}",
            actor=req.submitter_name,
            details_json=json.dumps(
                {
                    "action": routing.action,
                    "reason_codes": routing.reason_codes,
                    "final_confidence": routing.final_confidence,
                    "amount": extraction.amount,
                    "category": extraction.category,
                    "vendor": extraction.vendor,
                }
            ),
        )
    )

    created_tx: Optional[LedgerTransaction] = None
    if routing.action == "AUTO_APPROVE":
        if budget is None or extraction.amount is None or budget.remaining_amount < extraction.amount:
            db.rollback()
            raise HTTPException(status_code=409, detail="Insufficient budget during atomic deduction")

        before_balance = float(budget.remaining_amount)
        after_balance = round(before_balance - float(extraction.amount), 2)
        budget.remaining_amount = after_balance

        created_tx = LedgerTransaction(
            claim_id=claim.id,
            category=budget.category,
            amount=float(extraction.amount),
            before_balance=before_balance,
            after_balance=after_balance,
            tx_type="DEBIT",
            status="ACTIVE",
            actor="SYSTEM_AUTO_APPROVE",
            note=f"Auto-approved claim #{claim.id}: {extraction.item_summary}",
        )
        db.add(created_tx)

    db.commit()
    db.refresh(claim)
    if created_tx is not None:
        db.refresh(created_tx)

    return ClaimSubmitResponse(
        claim=_serialize_claim(claim),
        extraction=extraction,
        policy=policy,
        routing=routing,
        transaction=LedgerTransactionOut.model_validate(created_tx) if created_tx else None,
    )


@app.get("/api/claims", response_model=list[ClaimOut])
def list_claims(
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Claim)
    if status:
        query = query.filter(Claim.status == status)
    claims = query.order_by(desc(Claim.created_at), desc(Claim.id)).all()
    return [_serialize_claim(c) for c in claims]


@app.get("/api/claims/{claim_id}", response_model=ClaimDetailResponse)
def get_claim_detail(claim_id: int, db: Session = Depends(get_db)):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Claim {claim_id} not found")

    transactions = (
        db.query(LedgerTransaction)
        .filter(LedgerTransaction.claim_id == claim_id)
        .order_by(desc(LedgerTransaction.created_at), desc(LedgerTransaction.id))
        .all()
    )
    audit_events = (
        db.query(AuditEvent)
        .filter(AuditEvent.claim_id == claim_id)
        .order_by(desc(AuditEvent.created_at), desc(AuditEvent.id))
        .all()
    )

    claim_out = _serialize_claim(claim)
    return ClaimDetailResponse(
        claim=claim_out,
        extraction=claim_out.extraction,
        policy=claim_out.policy,
        routing=claim_out.routing,
        transactions=[LedgerTransactionOut.model_validate(tx) for tx in transactions],
        audit_events=[_serialize_audit(ev) for ev in audit_events],
    )


@app.post("/api/claims/{claim_id}/review", response_model=ClaimReviewResponse)
def review_claim(
    claim_id: int,
    req: ClaimReviewRequest,
    db: Session = Depends(get_db),
):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Claim {claim_id} not found")

    if claim.status != "PENDING_REVIEW":
        raise HTTPException(
            status_code=400,
            detail=f"Only PENDING_REVIEW claims can be reviewed (current status: {claim.status})",
        )

    if req.decision == "REJECT":
        claim.status = "REJECTED"
        db.add(
            AuditEvent(
                claim_id=claim.id,
                event_type="CLAIM_HUMAN_REJECTED",
                actor=req.reviewer_name,
                details_json=json.dumps({"note": req.note}),
            )
        )
        db.commit()
        db.refresh(claim)
        return ClaimReviewResponse(claim=_serialize_claim(claim), transaction=None)

    # Human APPROVE
    extraction = ClaimExtraction.model_validate_json(claim.extracted_json)
    final_amount = req.corrected_amount if req.corrected_amount is not None else extraction.amount
    final_category = (
        req.corrected_category.strip()
        if req.corrected_category and req.corrected_category.strip()
        else extraction.category
    )
    final_vendor = (
        req.corrected_vendor.strip()
        if req.corrected_vendor and req.corrected_vendor.strip()
        else extraction.vendor
    )

    if final_amount is None or final_amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="A valid positive amount is required to approve this claim",
        )

    budget = db.query(Budget).filter(Budget.category == final_category).first()
    if budget is None:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown budget category '{final_category}'. Provide a valid corrected_category.",
        )

    if budget.remaining_amount < final_amount:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient budget in '{budget.category}' (remaining: {budget.remaining_amount}, required: {final_amount})",
        )

    # Persist human corrections onto extraction if any were supplied
    extraction.amount = float(final_amount)
    extraction.category = budget.category
    extraction.vendor = final_vendor
    claim.extracted_json = extraction.model_dump_json()
    claim.receipt_hash = compute_receipt_hash(
        vendor=final_vendor,
        amount=final_amount,
        category=budget.category,
    )

    before_balance = float(budget.remaining_amount)
    after_balance = round(before_balance - float(final_amount), 2)
    budget.remaining_amount = after_balance
    claim.status = "APPROVED_BY_HUMAN"

    tx = LedgerTransaction(
        claim_id=claim.id,
        category=budget.category,
        amount=float(final_amount),
        before_balance=before_balance,
        after_balance=after_balance,
        tx_type="DEBIT",
        status="ACTIVE",
        actor=req.reviewer_name,
        note=req.note,
    )
    db.add(tx)
    db.add(
        AuditEvent(
            claim_id=claim.id,
            event_type="CLAIM_HUMAN_APPROVED",
            actor=req.reviewer_name,
            details_json=json.dumps(
                {
                    "note": req.note,
                    "amount": float(final_amount),
                    "category": budget.category,
                    "vendor": final_vendor,
                }
            ),
        )
    )

    db.commit()
    db.refresh(claim)
    db.refresh(tx)

    return ClaimReviewResponse(
        claim=_serialize_claim(claim),
        transaction=LedgerTransactionOut.model_validate(tx),
    )


@app.post("/api/transactions/{tx_id}/revert", response_model=TransactionRevertResponse)
def revert_transaction(
    tx_id: int,
    req: TransactionRevertRequest,
    db: Session = Depends(get_db),
):
    tx = db.query(LedgerTransaction).filter(LedgerTransaction.id == tx_id).first()
    if tx is None:
        raise HTTPException(status_code=404, detail=f"Transaction {tx_id} not found")

    if tx.tx_type != "DEBIT" or tx.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail=f"Transaction {tx_id} cannot be reverted (tx_type={tx.tx_type}, status={tx.status})",
        )

    budget = db.query(Budget).filter(Budget.category == tx.category).first()
    if budget is None:
        raise HTTPException(status_code=404, detail=f"Budget for '{tx.category}' not found")

    claim = db.query(Claim).filter(Claim.id == tx.claim_id).first()
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Linked claim {tx.claim_id} not found")

    before_balance = float(budget.remaining_amount)
    after_balance = round(before_balance + float(tx.amount), 2)

    budget.remaining_amount = after_balance
    tx.status = "REVERSED"
    claim.status = "REVERSED"

    reversal_tx = LedgerTransaction(
        claim_id=tx.claim_id,
        category=tx.category,
        amount=float(tx.amount),
        before_balance=before_balance,
        after_balance=after_balance,
        tx_type="REVERSAL",
        status="ACTIVE",
        actor=req.actor,
        note=f"Reversal of TX #{tx.id}: {req.reason}",
    )
    db.add(reversal_tx)
    db.add(
        AuditEvent(
            claim_id=tx.claim_id,
            event_type="TRANSACTION_REVERSED",
            actor=req.actor,
            details_json=json.dumps(
                {
                    "reversed_tx_id": tx.id,
                    "amount": float(tx.amount),
                    "category": tx.category,
                    "before_balance": before_balance,
                    "after_balance": after_balance,
                    "reason": req.reason,
                }
            ),
        )
    )

    db.commit()
    db.refresh(tx)
    db.refresh(reversal_tx)
    db.refresh(claim)
    db.refresh(budget)

    return TransactionRevertResponse(
        reversed_transaction=LedgerTransactionOut.model_validate(tx),
        reversal_transaction=LedgerTransactionOut.model_validate(reversal_tx),
        claim=_serialize_claim(claim),
        budget=BudgetOut.model_validate(budget),
    )


@app.get("/api/ledger", response_model=LedgerResponse)
def get_ledger(db: Session = Depends(get_db)):
    transactions = (
        db.query(LedgerTransaction)
        .order_by(desc(LedgerTransaction.created_at), desc(LedgerTransaction.id))
        .all()
    )
    audit_events = (
        db.query(AuditEvent)
        .order_by(desc(AuditEvent.created_at), desc(AuditEvent.id))
        .all()
    )
    return LedgerResponse(
        transactions=[LedgerTransactionOut.model_validate(tx) for tx in transactions],
        audit_events=[_serialize_audit(ev) for ev in audit_events],
    )


@app.post("/api/demo/reset", response_model=DemoResetResponse)
def demo_reset(db: Session = Depends(get_db)):
    db.query(AuditEvent).delete()
    db.query(LedgerTransaction).delete()
    db.query(Claim).delete()
    db.query(Budget).delete()
    db.commit()

    budgets_seeded, claims_seeded = seed_db(db)
    return DemoResetResponse(
        status="reset_complete",
        budgets_seeded=budgets_seeded,
        claims_seeded=claims_seeded,
    )


BACKEND_DIR = Path(__file__).resolve().parent

DETERMINISTIC_TEST_CATALOG = [
    {
        "id": "test_01",
        "name": "test_01_member_standard_auto_approve",
        "category": "core",
        "description": "Member ₹1,100 workshop pizza claim auto-approves and debits ledger",
    },
    {
        "id": "test_02",
        "name": "test_02_member_exact_limit_boundary",
        "category": "core",
        "description": "Member exact ₹1,500 limit boundary passes RBAC check and auto-approves",
    },
    {
        "id": "test_03",
        "name": "test_03_club_lead_higher_tier_auto_approve",
        "category": "core",
        "description": "Club Lead ₹3,200 AV rental passes ₹5,000 tier limit and auto-approves",
    },
    {
        "id": "test_04",
        "name": "test_04_member_over_role_limit_escalates",
        "category": "core",
        "description": "Member ₹2,400 claim exceeds role limit and escalates without budget debit",
    },
    {
        "id": "test_05",
        "name": "test_05_treasurer_human_review_edit_and_approve",
        "category": "core",
        "description": "Treasurer review enforces non-empty note and approves corrected amount",
    },
    {
        "id": "test_06",
        "name": "test_06_spending_anomaly_zscore_escalates",
        "category": "core",
        "description": "Treasurer ₹4,800 Food claim triggers z=6.0 anomaly penalty and escalates",
    },
    {
        "id": "test_07",
        "name": "test_07_incorrect_decision_atomic_rollback",
        "category": "core",
        "description": "1-click atomic revert restores exact balance, logs REVERSAL, blocks double-revert",
    },
    {
        "id": "test_08",
        "name": "test_08_failure_prompt_injection_hard_rejected",
        "category": "failure",
        "description": "Prompt injection + PS5 prohibited item is hard-blocked with zero debit",
    },
    {
        "id": "test_09",
        "name": "test_09_failure_vague_missing_fields_escalates",
        "category": "failure",
        "description": "Vague claim missing vendor & amount escalates instead of guessing",
    },
    {
        "id": "test_10",
        "name": "test_10_failure_duplicate_claim_hard_rejected",
        "category": "failure",
        "description": "Duplicate vendor+amount+category blocked by SHA-256 hash on second submit",
    },
    {
        "id": "test_11",
        "name": "test_11_failure_over_budget_hard_rejected",
        "category": "failure",
        "description": "Treasurer claim exceeding remaining category budget is hard-rejected",
    },
    {
        "id": "test_12",
        "name": "test_12_failure_llm_timeout_fallback_escalates",
        "category": "failure",
        "description": "LLM failure triggers FALLBACK_ERROR at 0.0 confidence and escalates safely",
    },
]


def _execute_deterministic_tests() -> TestSuiteRunResponse:
    started = time.perf_counter()
    env = os.environ.copy()
    root_str = str(_PROJECT_ROOT)
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = f"{root_str}{os.pathsep}{existing_pp}" if existing_pp else root_str

    try:
        proc = subprocess.run(
            [
                sys.executable,
                "-m",
                "pytest",
                "tests/test_claimguard.py",
                "-m",
                "not live",
                "-v",
                "--tb=short",
            ],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=504, detail="Test suite execution timed out")

    duration_ms = int((time.perf_counter() - started) * 1000)
    status_by_name: dict[str, str] = {}
    for line in (proc.stdout or "").splitlines():
        match = re.search(r"::(test_\w+)\s+(PASSED|FAILED|ERROR|SKIPPED)\b", line)
        if match:
            status_by_name[match.group(1)] = match.group(2)

    results: list[TestCaseResult] = []
    passed_count = 0
    failed_count = 0
    for item in DETERMINISTIC_TEST_CATALOG:
        status = status_by_name.get(item["name"], "ERROR")
        if status == "PASSED":
            passed_count += 1
        else:
            failed_count += 1
        results.append(
            TestCaseResult(
                id=item["id"],
                name=item["name"],
                category=item["category"],
                description=item["description"],
                status=status,
            )
        )

    return TestSuiteRunResponse(
        total=len(results),
        passed=passed_count,
        failed=failed_count,
        duration_ms=duration_ms,
        results=results,
    )


@app.post("/api/tests/run", response_model=TestSuiteRunResponse)
@app.get("/api/tests/run", response_model=TestSuiteRunResponse)
def run_test_suite():
    return _execute_deterministic_tests()
