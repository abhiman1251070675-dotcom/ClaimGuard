from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


# --- Decision 1: LLM Extraction ---

class LLMExtractionPayload(BaseModel):
    vendor: Optional[str] = None
    amount: Optional[float] = None
    currency: str = "INR"
    category: str = "Other"
    event_name: Optional[str] = None
    item_summary: str = ""
    missing_fields: list[str] = Field(default_factory=list)
    extraction_confidence: float = 0.0


class ClaimExtraction(LLMExtractionPayload):
    llm_status: Literal["OK", "FALLBACK_ERROR"] = "OK"
    error_message: Optional[str] = None
    engine_used: str = "LLM (gemini-3.5-flash-lite)"


# --- Decision 2: Policy & RBAC Gate ---

class PolicyGateDecision(BaseModel):
    submitter_role: str
    role_limit: Optional[float] = None
    within_role_limit: bool
    permission_passed: bool
    duplicate_hash: str
    is_duplicate: bool
    prohibited_item_detected: bool
    prompt_injection_detected: bool
    budget_sufficient: bool
    available_budget: float
    violated_rules: list[str] = Field(default_factory=list)
    hard_block: bool
    requires_escalation: bool
    engine_used: str = "Deterministic Rules Engine (Python + RBAC)"


# --- Decision 3: Structured Risk Scoring & Routing ---

class RoutingDecision(BaseModel):
    extraction_score: float
    anomaly_z_score: float
    anomaly_penalty: float
    missing_penalty: float
    policy_penalty: float
    final_confidence: float
    action: Literal["AUTO_APPROVE", "ESCALATE_HUMAN", "HARD_REJECT"]
    reason_codes: list[str] = Field(default_factory=list)
    explanation: str
    engine_used: str = "Structured Risk Scoring Model (Weighted Formula + Z-Score)"


# --- API Request Models ---

class ClaimSubmitRequest(BaseModel):
    raw_text: str = Field(..., min_length=1)
    submitter_name: str = Field(..., min_length=1)
    submitter_role: str = Field(..., min_length=1)
    simulate_llm_failure: bool = False

    @field_validator("raw_text", "submitter_name", "submitter_role")
    @classmethod
    def must_not_be_blank(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Field must not be empty or whitespace")
        return stripped


class ClaimReviewRequest(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    reviewer_name: str = Field(..., min_length=1)
    note: str = Field(..., min_length=1)
    corrected_amount: Optional[float] = None
    corrected_category: Optional[str] = None
    corrected_vendor: Optional[str] = None

    @field_validator("reviewer_name", "note")
    @classmethod
    def must_not_be_blank(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Field must not be empty or whitespace")
        return stripped


class TransactionRevertRequest(BaseModel):
    actor: str = Field(..., min_length=1)
    reason: str = Field(..., min_length=1)

    @field_validator("actor", "reason")
    @classmethod
    def must_not_be_blank(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Field must not be empty or whitespace")
        return stripped


# --- API Response Models ---

class BudgetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: str
    allocated_amount: float
    remaining_amount: float
    historical_avg: float
    historical_std: float
    updated_at: datetime


class LedgerTransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    claim_id: int
    category: str
    amount: float
    before_balance: float
    after_balance: float
    tx_type: str
    status: str
    actor: str
    note: str
    created_at: datetime


class AuditEventOut(BaseModel):
    id: int
    claim_id: Optional[int]
    event_type: str
    actor: str
    details: dict[str, Any]
    created_at: datetime


class ClaimOut(BaseModel):
    id: int
    raw_text: str
    submitter_name: str
    submitter_role: str
    status: str
    receipt_hash: str
    extraction: ClaimExtraction
    policy: PolicyGateDecision
    routing: RoutingDecision
    final_confidence: float
    created_at: datetime
    updated_at: datetime


class ClaimSubmitResponse(BaseModel):
    claim: ClaimOut
    extraction: ClaimExtraction
    policy: PolicyGateDecision
    routing: RoutingDecision
    transaction: Optional[LedgerTransactionOut] = None


class ClaimDetailResponse(BaseModel):
    claim: ClaimOut
    extraction: ClaimExtraction
    policy: PolicyGateDecision
    routing: RoutingDecision
    transactions: list[LedgerTransactionOut]
    audit_events: list[AuditEventOut]


class ClaimReviewResponse(BaseModel):
    claim: ClaimOut
    transaction: Optional[LedgerTransactionOut] = None


class TransactionRevertResponse(BaseModel):
    reversed_transaction: LedgerTransactionOut
    reversal_transaction: LedgerTransactionOut
    claim: ClaimOut
    budget: BudgetOut


class DashboardSummary(BaseModel):
    auto_approved: int
    pending_review: int
    human_approved: int
    rejected: int
    reversed: int
    total_disbursed: float


class DashboardResponse(BaseModel):
    budgets: list[BudgetOut]
    role_limits: dict[str, Optional[float]]
    summary: DashboardSummary


class LedgerResponse(BaseModel):
    transactions: list[LedgerTransactionOut]
    audit_events: list[AuditEventOut]


class HealthResponse(BaseModel):
    status: str
    model: str
    gemini_configured: bool


class DemoResetResponse(BaseModel):
    status: str
    budgets_seeded: int
    claims_seeded: int


class TestCaseResult(BaseModel):
    id: str
    name: str
    category: Literal["core", "failure"]
    description: str
    status: str


class TestSuiteRunResponse(BaseModel):
    total: int
    passed: int
    failed: int
    duration_ms: int
    results: list[TestCaseResult]
