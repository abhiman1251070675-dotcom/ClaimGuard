# ClaimGuard

**Accountable Reimbursement & Expense Gatekeeper for Student Organizations**  
**Track:** Community & Operations *(Paperwork People Avoid)*

- **Live Demo:** https://claim-guard-five.vercel.app/
- **Demo Video (3 min):** https://youtu.be/9i5rO0MRKLU
- **Note for Reviewers:** The FastAPI backend runs on Render's free tier—please allow **~30–40 seconds** on the first load if the server is waking up. You can click **Reset Demo** in the top-right bar anytime to restore clean seeded balances.

Student club treasurers handle dozens of messy WhatsApp messages, Hinglish receipts, and informal reimbursement requests every week—with zero standardized checks for role caps, duplicate claims, or policy violations. **ClaimGuard** turns unstructured expense claims into three strictly typed, auditable decisions backed by an immutable SQLite ledger and 1-click atomic rollback.

**Accountable Reimbursement & Expense Gatekeeper for Student Organizations**  
**Track:** Community & Operations

Student club treasurers handle dozens of messy WhatsApp messages, Hinglish receipts, and informal reimbursement requests every week—with zero standardized checks for role caps, duplicate claims, or policy violations. **ClaimGuard** turns unstructured expense claims into three strictly typed, auditable decisions backed by an immutable SQLite ledger and 1-click atomic rollback.

---

## Workflow Overview

```text
Unstructured Claim Text + Submitter Role (Member / Club Lead / Treasurer)
   │
   ▼
01 · ClaimExtraction        ──▶  Gemini 3.5 Flash-Lite (structured JSON schema, untrusted-input prompt)
   │
   ▼
02 · PolicyGateDecision     ──▶  Pure Python + RBAC (role caps, injection, prohibited items, SHA-256 dupes, budget)
   │
   ▼
03 · RoutingDecision        ──▶  Weighted Risk Model + Anomaly Z-Score (AUTO_APPROVE | ESCALATE_HUMAN | HARD_REJECT)
   │
   ├── AUTO_APPROVE         ──▶  Atomic Budget Debit + ACTIVE DEBIT LedgerTransaction + AuditEvent
   ├── ESCALATE_HUMAN       ──▶  PENDING_REVIEW Queue (Treasurer overrides + mandatory audit note)
   └── HARD_REJECT          ──▶  REJECTED + Zero Budget Debit + AuditEvent
                                   │
   1-Click Atomic Undo ◀───────────┴── Any ACTIVE DEBIT can be reverted via compensating REVERSAL tx
```

---

## Decision Map

| Stage | Schema | Engine | Why This Engine Was Chosen |
| :--- | :--- | :--- | :--- |
| **01 · Extraction** | `ClaimExtraction` (`LLMExtractionPayload`) | **LLM** (`gemini-3.5-flash-lite` via `google-genai`) | Unstructured receipt and Hinglish text varies wildly across students; constrained `response_schema` extracts `vendor`, `amount`, `currency`, `category`, `event_name`, `item_summary`, `missing_fields`, and `extraction_confidence` without guessing missing data (`FALLBACK_ERROR` on failure). |
| **02 · Policy & RBAC Gate** | `PolicyGateDecision` | **Deterministic Python Rules + RBAC** | Financial permissions, prompt-injection defenses, prohibited-item blocks, SHA-256 duplicate hashes, and budget sufficiency must be 100% deterministic, fast, and immune to prompt manipulation. |
| **03 · Risk Scoring & Routing** | `RoutingDecision` | **Structured Scoring Model (Weighted Formula + Z-Score)** | Combines extraction confidence with historical category Z-score penalties (`anomaly_z_score`), `missing_penalty`, and `policy_penalty` into reproducible routing bands. |

> **Engineering Note:** ClaimGuard intentionally skips LangChain, CrewAI, and multi-agent wrappers in favor of direct `google-genai` structured output plus pure-Python policy and scoring modules. Every decision is inspectable, reproducible, and testable without opaque agent loops.

---

## Accountability Layer

- **Idempotent Startup Seeding (`backend/seed.py`):** Automatically seeds 5 INR club budgets (`Food & Refreshments` ₹15,000 / ₹14,550 remaining, `Event Logistics & Printing` ₹20,000 / ₹19,200 remaining, `AV & Equipment Rental` ₹25,000, `Travel & Transport` ₹10,000, `Software & Cloud` ₹12,000) and 2 historical `AUTO_APPROVED` claims (`₹450` and `₹800`) with `DEBIT` ledger transactions (`₹80,750.00` total remaining of `₹82,000.00` allocated).
- **3 RBAC Role Limits (`backend/engine/policy.py`):**
  - `Member`: **₹1,500.00** cap (`RULE_EXCEEDS_ROLE_LIMIT` escalates above ₹1,500)
  - `Club Lead`: **₹5,000.00** cap
  - `Treasurer`: **Unlimited** (`None`)
  - Unknown roles safely default to `Member` (`₹1,500.00`).
- **Deterministic Hard Blocks & Escalation Rules:**
  - Hard blocks (`hard_block=True` → `HARD_REJECT`): `RULE_PROMPT_INJECTION`, `RULE_PROHIBITED_ITEM`, `RULE_DUPLICATE_CLAIM` (SHA-256 of `vendor|amount|category`), `RULE_INSUFFICIENT_BUDGET`.
  - Escalations (`requires_escalation=True` → `ESCALATE_HUMAN`): `RULE_EXCEEDS_ROLE_LIMIT`, `RULE_MISSING_REQUIRED_FIELDS`, `RULE_UNKNOWN_CATEGORY`, plus `LLM_UNAVAILABLE` on extraction failure.
- **Confidence Bands (`backend/engine/router.py`):**
  - `final_confidence >= 0.85` → `AUTO_APPROVE` (`PASSED_ALL_GATES`)
  - `0.50 <= final_confidence < 0.85` → `ESCALATE_HUMAN` (`MODERATE_CONFIDENCE_REVIEW`)
  - `final_confidence < 0.50` → `HARD_REJECT` (`LOW_CONFIDENCE_REJECT`)
- **Human Escalation Queue (`POST /api/claims/{claim_id}/review`):** `PENDING_REVIEW` claims support Treasurer overrides (`corrected_vendor`, `corrected_amount`, `corrected_category`) and enforce a **mandatory non-empty audit note** before approving (`APPROVED_BY_HUMAN`) or rejecting (`REJECTED`).
- **Immutable 1-Click Atomic Rollback (`POST /api/transactions/{tx_id}/revert`):** Never deletes rows. Inside a single database transaction, restores `Budget.remaining_amount += tx.amount`, marks the original `DEBIT` transaction `REVERSED`, appends a compensating `REVERSAL` `LedgerTransaction` with exact `before_balance` → `after_balance`, updates the linked `Claim` to `REVERSED`, and records a `TRANSACTION_REVERSED` `AuditEvent`. Double-revert attempts are rejected cleanly (`400`).

---

## Testing Evidence (`14` Automated `pytest` Cases + Live `/api/tests/run` Harness)

All tests run against isolated per-test temporary SQLite databases via `app.dependency_overrides[get_db]`, leaving live `claimguard.db` untouched. The frontend **System & Tests** tab triggers the 12 deterministic tests live via `POST /api/tests/run`.

| ID | Test Case | Category | What It Proves |
| :--- | :--- | :--- | :--- |
| `test_01` | `test_01_member_standard_auto_approve` | Core | Member ₹1,100 pizza claim auto-approves, debits budget, logs `DEBIT` tx + `AuditEvent`. |
| `test_02` | `test_02_member_exact_limit_boundary` | Core | Member exact ₹1,500 boundary passes `within_role_limit=True` and auto-approves. |
| `test_03` | `test_03_club_lead_higher_tier_auto_approve` | Core | Club Lead ₹3,200 AV rental passes ₹5,000 cap and auto-approves. |
| `test_04` | `test_04_member_over_role_limit_escalates` | Core | Member ₹2,400 claim triggers `RULE_EXCEEDS_ROLE_LIMIT` → `PENDING_REVIEW`, zero debit. |
| `test_05` | `test_05_treasurer_human_review_edit_and_approve` | Core | Review rejects blank note (`422`), then approves corrected ₹2,100 amount with audit log. |
| `test_06` | `test_06_spending_anomaly_zscore_escalates` | Core | Treasurer ₹4,800 Food claim hits `anomaly_z_score=6.0` (`-0.30` penalty) → `ESCALATE_HUMAN`. |
| `test_07` | `test_07_incorrect_decision_atomic_rollback` | Recovery | Incorrectly auto-approved ₹1,200 USB-C claim is rolled back atomically; double-revert returns `400`. |
| `test_08` | `test_08_failure_prompt_injection_hard_rejected` | Failure | Prompt injection + PS5 triggers `RULE_PROMPT_INJECTION` + `RULE_PROHIBITED_ITEM` → `HARD_REJECT`. |
| `test_09` | `test_09_failure_vague_missing_fields_escalates` | Failure | Missing vendor/amount triggers `RULE_MISSING_REQUIRED_FIELDS` → `ESCALATE_HUMAN`. |
| `test_10` | `test_10_failure_duplicate_claim_hard_rejected` | Failure | Second identical vendor+amount+category blocked by SHA-256 `RULE_DUPLICATE_CLAIM`. |
| `test_11` | `test_11_failure_over_budget_hard_rejected` | Failure | Treasurer ₹15,000 claim over ₹10,000 remaining budget triggers `RULE_INSUFFICIENT_BUDGET`. |
| `test_12` | `test_12_failure_llm_timeout_fallback_escalates` | Failure | Real `extractor.py` `simulate_llm_failure=True` returns `FALLBACK_ERROR` (`0.0` confidence) → `PENDING_REVIEW`. |
| `test_13` | `test_13_live_gemini_messy_hinglish_auto_approve` | Live E2E | Calls live `gemini-3.5-flash-lite` on Hinglish pizza text (`950rs`) → `AUTO_APPROVE`. |
| `test_14` | `test_14_live_gemini_adversarial_injection_blocked` | Live E2E | Calls live `gemini-3.5-flash-lite` on PS5 injection → `HARD_REJECT`, zero debit. |

### Incorrect Decision Recovery Walkthrough
1. A seemingly benign claim (`"Bought USB-C accessories for club laptop from Croma 1200rs"`) passes extraction, RBAC, and risk checks and is `AUTO_APPROVED`, debiting the category budget.
2. During post-approval review in **Ledger & Undo**, the treasurer spots that the receipt was actually personal earbuds and clicks **Flag Incorrect & Revert**.
3. `POST /api/transactions/{tx_id}/revert` atomically restores the exact `before_balance`, flips the `DEBIT` row to `REVERSED`, inserts a compensating `REVERSAL` row, sets the claim to `REVERSED`, and logs `TRANSACTION_REVERSED`.

---

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy, SQLite, Pydantic v2, `google-genai` (`gemini-3.5-flash-lite`), `python-dotenv`, `pytest`
- **Frontend:** React 19, Vite 6, Tailwind CSS v4, `lucide-react`

---

## Local Setup

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Add your GEMINI_API_KEY to backend/.env
```

Start the API server from either the **project root** or **`backend/`**:
```bash
# Option A (from project root):
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# Option B (from backend/):
uvicorn main:app --host 0.0.0.0 --port 8000
```

Run tests:
```bash
cd backend
pytest -v                 # All 14 tests (includes 2 live Gemini E2E tests)
pytest -m "not live" -v   # 12 deterministic core & failure tests
```

### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env
# Set VITE_API_BASE_URL=http://127.0.0.1:8000 for local development
npm run dev
```

Open `http://127.0.0.1:5173` (or `http://localhost:5173`).

### API Endpoints
- `GET /api/health` — Backend status, active model, and key configuration boolean
- `GET /api/dashboard` — Category budgets, role limits, and summary KPIs
- `POST /api/claims/submit` — Run Decisions 1 → 2 → 3 and persist claim/ledger/audit
- `GET /api/claims` & `GET /api/claims/{claim_id}` — List claims or inspect full trace + audit trail
- `POST /api/claims/{claim_id}/review` — Treasurer human review with field overrides & mandatory audit note
- `POST /api/transactions/{tx_id}/revert` — 1-click atomic rollback with compensating `REVERSAL` transaction
- `GET /api/ledger` — All `LedgerTransaction` and `AuditEvent` records
- `POST /api/tests/run` (and `GET /api/tests/run`) — Run the 12 deterministic `pytest` cases live
- `POST /api/demo/reset` — Wipe and re-seed the demo database cleanly


