import { Fragment, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import StatusPill from "./StatusPill";
import { formatDateTime, formatINR } from "../utils/format";

export default function LedgerAndUndoTab({
  budgets,
  transactions,
  auditEvents,
  onRevertTransaction,
  isReverting,
}) {
  const [revertTarget, setRevertTarget] = useState(null);
  const [actor, setActor] = useState("Treasurer Priya");
  const [reason, setReason] = useState("");
  const [modalError, setModalError] = useState("");
  const [expandedAuditId, setExpandedAuditId] = useState(null);

  const openRevertModal = (tx) => {
    setRevertTarget(tx);
    setActor("Treasurer Priya");
    setReason("");
    setModalError("");
  };

  const handleConfirmRevert = async (e) => {
    e.preventDefault();
    if (!actor.trim() || !reason.trim()) {
      setModalError("Actor and mandatory reversal reason are required.");
      return;
    }
    setModalError("");
    await onRevertTransaction(revertTarget.id, {
      actor: actor.trim(),
      reason: reason.trim(),
    });
    setRevertTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* 5 Category Budget Cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#111111]">
            Club Category Budgets
          </h2>
          <span className="font-mono text-[11px] text-[#666660]">
            Real-time balances + historical anomaly baselines
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {budgets.map((b) => {
            const pct =
              b.allocated_amount > 0
                ? Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round((b.remaining_amount / b.allocated_amount) * 100)
                    )
                  )
                : 0;
            return (
              <div
                key={b.id}
                className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D0D0C8]"
              >
                <p className="text-[12px] font-medium text-[#111111] line-clamp-1">
                  {b.category}
                </p>
                <p className="mt-2 font-mono text-[18px] font-semibold tabular-nums text-[#111111]">
                  {formatINR(b.remaining_amount)}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-[#666660]">
                  of {formatINR(b.allocated_amount)} ({pct}%)
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEFEA]">
                  <div
                    className="h-full rounded-full bg-[#111111] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-2.5 border-t border-[#F0F0EC] pt-2 font-mono text-[10px] tabular-nums text-[#666660]">
                  Avg {formatINR(b.historical_avg)} · σ {formatINR(b.historical_std)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Immutable Ledger Transactions Table */}
      <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E0] px-5 py-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#111111]">
              Immutable Ledger Transactions
            </h2>
            <p className="text-[12px] text-[#666660]">
              Append-only financial history with atomic 1-click compensating reversals
            </p>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-[#666660]">
            {transactions.length} entries
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[#E5E5E0] bg-[#F7F7F5] text-[11px] uppercase tracking-wider text-[#666660]">
              <tr>
                <th className="px-4 py-2.5 font-medium">TX #</th>
                <th className="px-4 py-2.5 font-medium">Claim #</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                <th className="px-4 py-2.5 font-medium text-right">
                  Before → After Balance
                </th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Actor & Note</th>
                <th className="px-4 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0]">
              {transactions.map((tx) => {
                const canRevert =
                  tx.tx_type === "DEBIT" && tx.status === "ACTIVE";
                return (
                  <tr key={tx.id} className="hover:bg-[#F7F7F5]/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                      #{tx.id}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#666660]">
                      #{tx.claim_id}
                    </td>
                    <td className="px-4 py-3 text-[#111111]">{tx.category}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={tx.tx_type} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                      {tx.tx_type === "REVERSAL" ? "+" : "-"}
                      {formatINR(tx.amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111111]">
                      {formatINR(tx.before_balance)} →{" "}
                      {formatINR(tx.after_balance)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={tx.status} />
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="font-medium text-[#111111]">{tx.actor}</p>
                      <p className="text-[11px] text-[#666660]">{tx.note}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canRevert ? (
                        <button
                          type="button"
                          onClick={() => openRevertModal(tx)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Flag Incorrect & Revert</span>
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#666660]">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Events Log */}
      <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF]">
        <div className="flex items-center justify-between border-b border-[#E5E5E0] px-5 py-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#111111]">
              Audit Events Log
            </h2>
            <p className="text-[12px] text-[#666660]">
              Chronological trace of automated routing, human reviews, and reversals
            </p>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-[#666660]">
            {auditEvents.length} events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[#E5E5E0] bg-[#F7F7F5] text-[11px] uppercase tracking-wider text-[#666660]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Event Type</th>
                <th className="px-4 py-2.5 font-medium">Claim</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0]">
              {auditEvents.map((ev) => {
                const isExpanded = expandedAuditId === ev.id;
                return (
                  <Fragment key={ev.id}>
                    <tr className="hover:bg-[#F7F7F5]/60">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#666660]">
                        {formatDateTime(ev.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="rounded-md border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 font-mono text-[11px] text-[#111111]">
                          {ev.event_type}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#111111]">
                        {ev.claim_id ? `#${ev.claim_id}` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-[#111111]">{ev.actor}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAuditId(isExpanded ? null : ev.id)
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#E5E5E0] px-2 py-0.5 text-[11px] text-[#666660] hover:text-[#111111]"
                        >
                          <span>{isExpanded ? "Hide JSON" : "View JSON"}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr key={`${ev.id}-details`}>
                        <td
                          colSpan={5}
                          className="bg-[#F7F7F5] px-4 py-3 font-mono text-[11px] text-[#111111]"
                        >
                          <pre className="overflow-x-auto">
                            {JSON.stringify(ev.details, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Atomic Revert Confirmation Modal */}
      {revertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF] p-5 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E5E0] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#111111]">
                    Confirm Atomic Rollback
                  </h3>
                  <p className="font-mono text-[11px] text-[#666660]">
                    TX #{revertTarget.id} · Claim #{revertTarget.claim_id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRevertTarget(null)}
                className="rounded-lg p-1 text-[#666660] hover:bg-[#F7F7F5] hover:text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRevert} className="mt-4 space-y-3.5">
              <div className="rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] p-3 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#666660]">Category</span>
                  <span className="font-medium text-[#111111]">
                    {revertTarget.category}
                  </span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-[#666660]">Amount to Restore</span>
                  <span className="font-mono font-semibold tabular-nums text-[#065F46]">
                    +{formatINR(revertTarget.amount)}
                  </span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-[#666660]">Original Pre-Debit Balance</span>
                  <span className="font-mono tabular-nums text-[#111111]">
                    {formatINR(revertTarget.before_balance)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#666660]">
                  Actor Name
                </label>
                <input
                  type="text"
                  value={actor}
                  onChange={(e) => setActor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Reversal Reason *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setReason("Flagged during audit: personal item")
                    }
                    className="rounded border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-medium text-[#111111] hover:border-[#111111]"
                  >
                    Use Preset: Personal item
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this approved transaction being reversed?"
                  className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>

              {modalError && (
                <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
                  {modalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRevertTarget(null)}
                  className="rounded-xl border border-[#E5E5E0] bg-[#FFFFFF] px-4 py-2 text-[12px] font-medium text-[#111111] hover:bg-[#F7F7F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReverting || !reason.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#991B1B] px-4 py-2 text-[12px] font-semibold text-[#FFFFFF] hover:opacity-95 disabled:opacity-50"
                >
                  {isReverting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  <span>Confirm Atomic Revert</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
