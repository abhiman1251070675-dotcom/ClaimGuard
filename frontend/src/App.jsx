import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import {
  getClaims,
  getDashboard,
  getHealth,
  getLedger,
  resetDemo,
  reviewClaim,
  revertTransaction,
  runTestSuite,
  submitClaim,
} from "./api";
import HeaderAndBento from "./components/HeaderAndBento";
import SubmitAndTraceTab from "./components/SubmitAndTraceTab";
import TreasurerQueueTab from "./components/TreasurerQueueTab";
import LedgerAndUndoTab from "./components/LedgerAndUndoTab";
import SystemAndTestsTab from "./components/SystemAndTestsTab";

export default function App() {
  const [activeTab, setActiveTab] = useState("submit");
  const [health, setHealth] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [claims, setClaims] = useState([]);
  const [ledger, setLedger] = useState({ transactions: [], audit_events: [] });
  const [activeTrace, setActiveTrace] = useState(null);
  const [testRunData, setTestRunData] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isReverting, setIsReverting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    const [healthRes, dashRes, claimsRes, ledgerRes] = await Promise.all([
      getHealth(),
      getDashboard(),
      getClaims(),
      getLedger(),
    ]);
    setHealth(healthRes);
    setDashboard(dashRes);
    setClaims(claimsRes);
    setLedger(ledgerRes);
    return claimsRes;
  }, []);

  useEffect(() => {
    refreshAll().catch((err) => {
      showToast("error", err.message || "Failed to connect to ClaimGuard backend");
    });
  }, [refreshAll, showToast]);

  const handleSubmitClaim = async (payload) => {
    setIsSubmitting(true);
    try {
      const res = await submitClaim(payload);
      setActiveTrace(res);
      await refreshAll();
      showToast(
        res.routing.action === "HARD_REJECT" ? "error" : "success",
        `Claim #${res.claim.id} evaluated → ${res.routing.action}`
      );
    } catch (err) {
      showToast("error", err.message || "Claim evaluation failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectClaim = (claim) => {
    setActiveTrace({
      claim,
      extraction: claim.extraction,
      policy: claim.policy,
      routing: claim.routing,
      transaction:
        ledger.transactions.find(
          (tx) => tx.claim_id === claim.id && tx.tx_type === "DEBIT"
        ) || null,
    });
  };

  const handleReviewClaim = async (claimId, payload) => {
    setIsReviewing(true);
    try {
      const res = await reviewClaim(claimId, payload);
      await refreshAll();
      showToast(
        "success",
        `Claim #${claimId} marked ${res.claim.status}`
      );
    } catch (err) {
      showToast("error", err.message || "Review failed");
    } finally {
      setIsReviewing(false);
    }
  };

  const handleRevertTransaction = async (txId, payload) => {
    setIsReverting(true);
    try {
      const res = await revertTransaction(txId, payload);
      await refreshAll();
      showToast(
        "success",
        `TX #${txId} reversed · ${res.budget.category} restored to ₹${res.budget.remaining_amount.toLocaleString("en-IN")}`
      );
    } catch (err) {
      showToast("error", err.message || "Reversal failed");
    } finally {
      setIsReverting(false);
    }
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      await resetDemo();
      const updatedClaims = await refreshAll();
      setActiveTrace(
        updatedClaims[0]
          ? {
              claim: updatedClaims[0],
              extraction: updatedClaims[0].extraction,
              policy: updatedClaims[0].policy,
              routing: updatedClaims[0].routing,
              transaction: null,
            }
          : null
      );
      showToast("success", "Demo database reset to clean seeded state");
    } catch (err) {
      showToast("error", err.message || "Reset failed");
    } finally {
      setIsResetting(false);
    }
  };

  const handleRunTests = async () => {
    setIsRunningTests(true);
    try {
      const res = await runTestSuite();
      setTestRunData(res);
      showToast(
        res.failed === 0 ? "success" : "error",
        `Test suite finished: ${res.passed}/${res.total} PASSED (${res.duration_ms} ms)`
      );
    } catch (err) {
      showToast("error", err.message || "Failed to run test suite");
    } finally {
      setIsRunningTests(false);
    }
  };

  const pendingClaims = claims.filter((c) => c.status === "PENDING_REVIEW");

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111]">
      <HeaderAndBento
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        health={health}
        dashboard={dashboard}
        onResetDemo={handleResetDemo}
        isResetting={isResetting}
      />

      {/* Toast Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] px-4 py-3 shadow-md">
          {toast.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#991B1B]" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#065F46]" />
          )}
          <span className="text-[12px] font-medium text-[#111111]">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 text-[#666660] hover:text-[#111111]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === "submit" && (
          <SubmitAndTraceTab
            claims={claims}
            activeTrace={activeTrace}
            onSelectClaim={handleSelectClaim}
            onSubmitClaim={handleSubmitClaim}
            isSubmitting={isSubmitting}
          />
        )}

        {activeTab === "queue" && (
          <TreasurerQueueTab
            pendingClaims={pendingClaims}
            onReviewClaim={handleReviewClaim}
            isReviewing={isReviewing}
          />
        )}

        {activeTab === "ledger" && (
          <LedgerAndUndoTab
            budgets={dashboard?.budgets || []}
            transactions={ledger.transactions || []}
            auditEvents={ledger.audit_events || []}
            onRevertTransaction={handleRevertTransaction}
            isReverting={isReverting}
          />
        )}

        {activeTab === "tests" && (
          <SystemAndTestsTab
            testRunData={testRunData}
            onRunTests={handleRunTests}
            isRunningTests={isRunningTests}
          />
        )}
      </main>
    </div>
  );
}
