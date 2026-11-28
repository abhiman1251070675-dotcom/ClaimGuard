import { Loader2, Play } from "lucide-react";
import StatusPill from "./StatusPill";

export default function SystemAndTestsTab({
  testRunData,
  onRunTests,
  isRunningTests,
}) {
  const coreResults =
    testRunData?.results?.filter((r) => r.category === "core") || [];
  const failureResults =
    testRunData?.results?.filter((r) => r.category === "failure") || [];

  return (
    <div className="space-y-6">
      {/* Decision Map & Thresholds Reference */}
      <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF]">
        <div className="border-b border-[#E5E5E0] px-5 py-3.5">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#111111]">
            Decision Architecture & Thresholds
          </h2>
          <p className="mt-0.5 text-[12px] text-[#666660]">
            Strict separation between LLM parsing, deterministic RBAC rules, and
            structured risk scoring
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="border-b border-[#E5E5E0] bg-[#F7F7F5] text-[11px] uppercase tracking-wider text-[#666660]">
              <tr>
                <th className="px-5 py-2.5 font-medium">Stage</th>
                <th className="px-5 py-2.5 font-medium">Engine</th>
                <th className="px-5 py-2.5 font-medium">Responsibility & Guarantees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0]">
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-[#111111]">
                  01 · ClaimExtraction
                </td>
                <td className="px-5 py-3">
                  <span className="rounded border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 font-mono text-[11px] text-[#111111]">
                    LLM (gemini-3.5-flash-lite)
                  </span>
                </td>
                <td className="px-5 py-3 text-[#666660]">
                  Treats input as untrusted data, classifies into 5 seeded club
                  categories, never invents missing fields, and degrades cleanly to{" "}
                  <span className="font-mono text-[#111111]">FALLBACK_ERROR</span> on
                  outage.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-[#111111]">
                  02 · PolicyGateDecision
                </td>
                <td className="px-5 py-3">
                  <span className="rounded border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 font-mono text-[11px] text-[#111111]">
                    Python Rules + RBAC
                  </span>
                </td>
                <td className="px-5 py-3 text-[#666660]">
                  Enforces Role Caps (
                  <span className="font-mono text-[#111111]">Member ₹1,500</span>,{" "}
                  <span className="font-mono text-[#111111]">Lead ₹5,000</span>,{" "}
                  <span className="font-mono text-[#111111]">Treasurer ∞</span>),
                  prompt-injection blocks, prohibited-item filters, SHA-256 duplicate
                  detection, and category budget checks.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-[#111111]">
                  03 · RoutingDecision
                </td>
                <td className="px-5 py-3">
                  <span className="rounded border border-[#E5E5E0] bg-[#F7F7F5] px-2 py-0.5 font-mono text-[11px] text-[#111111]">
                    Weighted Formula + Z-Score
                  </span>
                </td>
                <td className="px-5 py-3 text-[#666660]">
                  Applies anomaly Z-score, missing-field, and policy penalties. Bands:{" "}
                  <span className="font-mono text-[#065F46]">
                    ≥ 0.85 AUTO_APPROVE
                  </span>
                  {" · "}
                  <span className="font-mono text-[#92400E]">
                    0.50–0.84 ESCALATE_HUMAN
                  </span>
                  {" · "}
                  <span className="font-mono text-[#991B1B]">
                    &lt; 0.50 HARD_REJECT
                  </span>
                  .
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Automated Test Harness */}
      <div className="rounded-2xl border border-[#E5E5E0] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E5E0] pb-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#111111]">
              Live Automated Test Harness
            </h2>
            <p className="mt-0.5 text-[12px] text-[#666660]">
              Runs the 12 deterministic <code className="font-mono">pytest</code>{" "}
              cases against an isolated temporary SQLite DB via{" "}
              <code className="font-mono">POST /api/tests/run</code>
            </p>
          </div>

          <button
            type="button"
            onClick={onRunTests}
            disabled={isRunningTests}
            className="inline-flex items-center gap-2 rounded-xl border border-[#111111]/15 bg-[#D9F24D] px-4 py-2 text-[13px] font-semibold text-[#111111] transition-all hover:brightness-95 disabled:opacity-60"
          >
            {isRunningTests ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Running Pytest Suite…</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>Run 12 Automated Tests</span>
              </>
            )}
          </button>
        </div>

        {!testRunData ? (
          <div className="py-10 text-center">
            <p className="text-[13px] font-medium text-[#111111]">
              Ready to run live verification
            </p>
            <p className="mt-1 text-[12px] text-[#666660]">
              Click “Run 12 Automated Tests” above to execute the suite and inspect
              every assertion live.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {/* Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-4 py-3">
              <div className="flex items-center gap-3">
                <StatusPill
                  status={testRunData.failed === 0 ? "PASSED" : "FAILED"}
                  label={`${testRunData.passed} / ${testRunData.total} PASSED`}
                />
                <span className="font-mono text-[12px] tabular-nums text-[#666660]">
                  {testRunData.failed} failed
                </span>
              </div>
              <span className="font-mono text-[12px] tabular-nums text-[#666660]">
                Duration: {testRunData.duration_ms} ms
              </span>
            </div>

            {/* 7 Core, Boundary & Recovery Tests */}
            <div>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-[#666660]">
                7 Core, Boundary & Recovery Tests
              </h3>
              <div className="divide-y divide-[#E5E5E0] rounded-xl border border-[#E5E5E0]">
                {coreResults.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-[11px] font-semibold text-[#666660]">
                        {t.id}
                      </span>
                      <span className="font-medium text-[#111111]">
                        {t.description}
                      </span>
                    </div>
                    <StatusPill status={t.status} />
                  </div>
                ))}
              </div>
            </div>

            {/* 5 Failure & Adversarial Tests */}
            <div>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-[#666660]">
                5 Failure & Adversarial Tests
              </h3>
              <div className="divide-y divide-[#E5E5E0] rounded-xl border border-[#E5E5E0]">
                {failureResults.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-[11px] font-semibold text-[#666660]">
                        {t.id}
                      </span>
                      <span className="font-medium text-[#111111]">
                        {t.description}
                      </span>
                    </div>
                    <StatusPill status={t.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
