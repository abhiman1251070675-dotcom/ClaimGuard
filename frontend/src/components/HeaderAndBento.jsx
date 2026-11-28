import { useState } from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { formatINR } from "../utils/format";

const TABS = [
  { id: "submit", label: "Submit & Trace" },
  { id: "queue", label: "Treasurer Queue" },
  { id: "ledger", label: "Ledger & Undo" },
  { id: "tests", label: "System & Tests" },
];

export default function HeaderAndBento({
  activeTab,
  onSelectTab,
  health,
  dashboard,
  onResetDemo,
  isResetting,
}) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const budgets = dashboard?.budgets || [];
  const summary = dashboard?.summary || {
    auto_approved: 0,
    pending_review: 0,
    human_approved: 0,
    rejected: 0,
    reversed: 0,
    total_disbursed: 0,
  };

  const totalRemaining = budgets.reduce(
    (sum, b) => sum + Number(b.remaining_amount || 0),
    0
  );
  const totalAllocated = budgets.reduce(
    (sum, b) => sum + Number(b.allocated_amount || 0),
    0
  );
  const blockedOrReversed =
    Number(summary.rejected || 0) + Number(summary.reversed || 0);

  const handleConfirmReset = async () => {
    await onResetDemo();
    setConfirmingReset(false);
  };

  return (
    <>
      {/* Sticky Minimal Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E0] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          {/* Left: Wordmark */}
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E5E0] bg-[#D9F24D] text-[#111111]">
              <ShieldCheck className="h-4 w-4 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-semibold tracking-[-0.025em] text-[#111111]">
                  ClaimGuard
                </span>
                <span className="hidden rounded-md border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-medium text-[#666660] sm:inline-block">
                  Accountable Expense Gatekeeper
                </span>
              </div>
            </div>
          </div>

          {/* Center: 4-Tab Pill Navigation */}
          <nav
            aria-label="Primary Tabs"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] p-1"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const pendingCount = summary.pending_review || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                    isActive
                      ? "bg-[#FFFFFF] text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[#E5E5E0]"
                      : "text-[#666660] hover:text-[#111111] border border-transparent"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === "queue" && pendingCount > 0 && (
                    <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-1.5 font-mono text-[10px] font-semibold tabular-nums text-[#92400E]">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Health Status + Reset Demo */}
          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-3 py-1 md:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === "ok" ? "bg-[#10B981]" : "bg-[#F59E0B]"
                }`}
              />
              <span className="font-mono text-[11px] text-[#666660]">
                {health?.model || "connecting..."}
              </span>
            </div>

            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                disabled={isResetting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E0] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#111111] transition-colors duration-150 hover:bg-[#F7F7F5] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#666660]" />
                <span>Reset Demo</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1">
                <span className="text-[11px] font-medium text-[#92400E]">
                  Reset DB?
                </span>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  disabled={isResetting}
                  className="rounded bg-[#111111] px-2 py-0.5 text-[11px] font-medium text-[#FFFFFF] hover:opacity-90 disabled:opacity-50"
                >
                  {isResetting ? "..." : "Confirm"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  disabled={isResetting}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#666660] hover:text-[#111111]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 4-Card Bento KPI Strip */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D0D0C8]">
            <p className="text-[12px] font-medium text-[#666660]">
              Total Remaining Budget
            </p>
            <p className="mt-1.5 font-mono text-[22px] font-semibold tracking-[-0.025em] tabular-nums text-[#111111]">
              {formatINR(totalRemaining)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#666660]">
              of {formatINR(totalAllocated)} allocated
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D0D0C8]">
            <p className="text-[12px] font-medium text-[#666660]">
              Auto-Approved
            </p>
            <p className="mt-1.5 font-mono text-[22px] font-semibold tracking-[-0.025em] tabular-nums text-[#111111]">
              {summary.auto_approved}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#065F46]">
              +{summary.human_approved} human approved
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D0D0C8]">
            <p className="text-[12px] font-medium text-[#666660]">
              Pending Human Review
            </p>
            <p className="mt-1.5 font-mono text-[22px] font-semibold tracking-[-0.025em] tabular-nums text-[#111111]">
              {summary.pending_review}
            </p>
            <p className="mt-1 text-[11px] text-[#92400E]">
              {summary.pending_review > 0
                ? "Requires treasurer action"
                : "Queue clear"}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D0D0C8]">
            <p className="text-[12px] font-medium text-[#666660]">
              Blocked / Reversed
            </p>
            <p className="mt-1.5 font-mono text-[22px] font-semibold tracking-[-0.025em] tabular-nums text-[#111111]">
              {blockedOrReversed}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#666660]">
              {summary.rejected} rejected · {summary.reversed} reversed
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
