import { useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck, Loader2, XCircle } from "lucide-react";
import StatusPill from "./StatusPill";
import {
  SEEDED_CATEGORIES,
  formatDateTime,
  formatINR,
  formatScore,
} from "../utils/format";

export default function TreasurerQueueTab({
  pendingClaims,
  onReviewClaim,
  isReviewing,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [correctedVendor, setCorrectedVendor] = useState("");
  const [correctedAmount, setCorrectedAmount] = useState("");
  const [correctedCategory, setCorrectedCategory] = useState(SEEDED_CATEGORIES[0]);
  const [reviewerName, setReviewerName] = useState("Treasurer Priya");
  const [auditNote, setAuditNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const activeClaim =
    pendingClaims.find((c) => c.id === selectedId) || pendingClaims[0] || null;

  useEffect(() => {
    if (activeClaim) {
      setSelectedId(activeClaim.id);
      setCorrectedVendor(activeClaim.extraction?.vendor || "");
      setCorrectedAmount(
        activeClaim.extraction?.amount !== null &&
          activeClaim.extraction?.amount !== undefined
          ? String(activeClaim.extraction.amount)
          : ""
      );
      setCorrectedCategory(
        SEEDED_CATEGORIES.includes(activeClaim.extraction?.category)
          ? activeClaim.extraction.category
          : SEEDED_CATEGORIES[0]
      );
      setAuditNote("");
      setErrorMsg("");
    }
  }, [activeClaim?.id]);

  const handleAction = async (decision) => {
    if (!activeClaim) return;
    if (!reviewerName.trim()) {
      setErrorMsg("Reviewer name is required.");
      return;
    }
    if (!auditNote.trim()) {
      setErrorMsg("A mandatory audit note is required before approving or rejecting.");
      return;
    }

    const parsedAmount =
      correctedAmount.trim() !== "" ? Number(correctedAmount) : null;

    if (decision === "APPROVE" && (parsedAmount === null || Number.isNaN(parsedAmount) || parsedAmount <= 0)) {
      setErrorMsg("Please enter a valid positive corrected amount to disburse.");
      return;
    }

    setErrorMsg("");
    await onReviewClaim(activeClaim.id, {
      decision,
      reviewer_name: reviewerName.trim(),
      note: auditNote.trim(),
      corrected_amount: decision === "APPROVE" ? parsedAmount : null,
      corrected_category: decision === "APPROVE" ? correctedCategory : null,
      corrected_vendor:
        decision === "APPROVE" && correctedVendor.trim()
          ? correctedVendor.trim()
          : null,
    });
  };

  if (!pendingClaims.length) {
    return (
      <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF] p-12 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]">
          <ClipboardCheck className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.02em] text-[#111111]">
          Treasurer Queue is Clear
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#666660]">
          Claims escalated for role-cap overrides, missing fields, statistical
          anomalies, or LLM fallbacks appear here for accountable human review.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Pending Queue List */}
      <div className="lg:col-span-4">
        <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF]">
          <div className="flex items-center justify-between border-b border-[#E5E5E0] px-4 py-3.5">
            <h2 className="text-[14px] font-semibold text-[#111111]">
              Escalated Claims
            </h2>
            <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#92400E]">
              {pendingClaims.length} pending
            </span>
          </div>
          <div className="divide-y divide-[#E5E5E0]">
            {pendingClaims.map((c) => {
              const selected = activeClaim?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full px-4 py-3.5 text-left transition-colors duration-150 ${
                    selected ? "bg-[#F7F7F5]" : "hover:bg-[#F7F7F5]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#111111]">
                      Claim #{c.id}
                    </span>
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-[#111111]">
                      {formatINR(c.extraction?.amount)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[12px] text-[#666660]">
                    {c.raw_text}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#666660]">
                      {c.submitter_name} ({c.submitter_role})
                    </span>
                    <span className="text-[#D4D4D8]">·</span>
                    <span className="font-mono text-[10px] text-[#92400E]">
                      {c.routing?.reason_codes?.[0] || "REVIEW"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Detailed Review & Override Workbench */}
      {activeClaim && (
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E0] pb-3.5">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-mono text-[15px] font-semibold text-[#111111]">
                    Claim #{activeClaim.id}
                  </h3>
                  <StatusPill status={activeClaim.status} />
                </div>
                <p className="mt-1 text-[12px] text-[#666660]">
                  Submitted by {activeClaim.submitter_name} (
                  {activeClaim.submitter_role}) ·{" "}
                  {formatDateTime(activeClaim.created_at)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#666660]">Risk Confidence</p>
                <p className="font-mono text-[18px] font-semibold tabular-nums text-[#111111]">
                  {formatScore(activeClaim.final_confidence)}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#666660]">
                Original Untrusted Submission
              </p>
              <p className="mt-1 text-[13px] text-[#111111]">
                “{activeClaim.raw_text}”
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activeClaim.routing?.reason_codes?.map((code) => (
                  <span
                    key={code}
                    className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#92400E]"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>

            {/* 3 Compact Decision Summaries */}
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[#E5E5E0] p-3 text-[12px]">
                <p className="font-semibold text-[#111111]">
                  01 · Extraction ({activeClaim.extraction?.llm_status})
                </p>
                <p className="mt-1 text-[#666660]">
                  Vendor:{" "}
                  <span className="text-[#111111]">
                    {activeClaim.extraction?.vendor || "null"}
                  </span>
                </p>
                <p className="text-[#666660]">
                  Amount:{" "}
                  <span className="font-mono tabular-nums text-[#111111]">
                    {formatINR(activeClaim.extraction?.amount)}
                  </span>
                </p>
                <p className="text-[#666660]">
                  Category:{" "}
                  <span className="text-[#111111]">
                    {activeClaim.extraction?.category}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E5E0] p-3 text-[12px]">
                <p className="font-semibold text-[#111111]">02 · Policy Gate</p>
                <p className="mt-1 text-[#666660]">
                  Role Limit:{" "}
                  <span className="font-mono tabular-nums text-[#111111]">
                    {activeClaim.policy?.role_limit
                      ? formatINR(activeClaim.policy.role_limit)
                      : "Unlimited"}
                  </span>
                </p>
                <p className="text-[#666660]">
                  Within Limit:{" "}
                  <span className="font-mono text-[#111111]">
                    {String(activeClaim.policy?.within_role_limit)}
                  </span>
                </p>
                <p className="text-[#666660]">
                  Rules:{" "}
                  <span className="font-mono text-[#92400E]">
                    {activeClaim.policy?.violated_rules?.join(", ") || "none"}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E5E0] p-3 text-[12px]">
                <p className="font-semibold text-[#111111]">03 · Risk Routing</p>
                <p className="mt-1 text-[#666660]">
                  Z-Score:{" "}
                  <span className="font-mono tabular-nums text-[#111111]">
                    {formatScore(activeClaim.routing?.anomaly_z_score)}
                  </span>
                </p>
                <p className="text-[#666660]">
                  Action:{" "}
                  <span className="font-mono text-[#111111]">
                    {activeClaim.routing?.action}
                  </span>
                </p>
                <p className="mt-1 line-clamp-2 text-[11px] text-[#666660]">
                  {activeClaim.routing?.explanation}
                </p>
              </div>
            </div>

            {/* Editable Treasurer Overrides + Mandatory Audit Note */}
            <div className="mt-5 border-t border-[#E5E5E0] pt-5">
              <h4 className="text-[13px] font-semibold text-[#111111]">
                Treasurer Resolution & Field Overrides
              </h4>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Corrected Vendor
                  </label>
                  <input
                    type="text"
                    value={correctedVendor}
                    onChange={(e) => setCorrectedVendor(e.target.value)}
                    placeholder="Vendor name"
                    className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Corrected Amount (INR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={correctedAmount}
                    onChange={(e) => setCorrectedAmount(e.target.value)}
                    placeholder="e.g. 2100"
                    className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 font-mono text-[13px] tabular-nums text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Corrected Category
                  </label>
                  <select
                    value={correctedCategory}
                    onChange={(e) => setCorrectedCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E5E0] bg-[#FFFFFF] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                  >
                    {SEEDED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Reviewer Name
                  </label>
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[#666660]">
                    Mandatory Audit Note *
                  </label>
                  <textarea
                    rows={2}
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="Document verification reason or receipt adjustment..."
                    className="mt-1 w-full rounded-lg border border-[#E5E5E0] px-3 py-2 text-[13px] text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="mt-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
                  {errorMsg}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isReviewing || !auditNote.trim()}
                  onClick={() => handleAction("REJECT")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-[13px] font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  <span>Reject Claim</span>
                </button>
                <button
                  type="button"
                  disabled={isReviewing || !auditNote.trim()}
                  onClick={() => handleAction("APPROVE")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#111111]/15 bg-[#D9F24D] px-4 py-2 text-[13px] font-semibold text-[#111111] transition-all hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isReviewing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>Approve & Disburse</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
