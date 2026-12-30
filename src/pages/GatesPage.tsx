import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Lock, WifiOff } from 'lucide-react';
import {
  APP_REPO,
  EIGHTEEN_GATES,
  GATE_RUN_SUMMARY,
  GATE_RUN_TIMESTAMP,
  GateRecord,
  GateStatus,
} from '../data/appData';

interface GatesPageProps {
  isOnline: boolean;
}

function statusBadgeClass(status: GateStatus): string {
  if (status === 'PASS') return 'border-[#0a6e0a] bg-[#eaf7ea] text-[#0a6e0a]';
  if (status === 'FAIL') return 'border-[#b00020] bg-[#fdecec] text-[#b00020]';
  return 'border-[#8a6d00] bg-[#fff8dc] text-[#8a6d00]';
}

export const GatesPage: React.FC<GatesPageProps> = ({ isOnline }) => {
  const [filter, setFilter] = useState<'ALL' | GateStatus>('ALL');
  const [expandedFindings, setExpandedFindings] = useState<Record<string, boolean>>({});
  const [copiedGate, setCopiedGate] = useState<string | null>(null);

  const visibleGates =
    filter === 'ALL' ? EIGHTEEN_GATES : EIGHTEEN_GATES.filter((g) => g.status === filter);

  const toggleFindings = (gateId: string) => {
    setExpandedFindings((prev) => ({ ...prev, [gateId]: !prev[gateId] }));
  };

  const copyFindings = async (gate: GateRecord) => {
    if (!navigator.clipboard || gate.findings.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        `${gate.gate} (${gate.name}) — ${gate.status}\n${gate.findings.join('\n')}`
      );
      setCopiedGate(gate.gate);
      setTimeout(() => setCopiedGate((cur) => (cur === gate.gate ? null : cur)), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">18-Gate Checklist</h1>
      <p>Gate E3 is a deferred Neo4j MCP node for Cloudflare or isolated deployment.
        Integration follows functional acceptance. Canonical writes remain on hold.</p>

      {/* Mandatory offline warning — never present cached gate results as current (§3.2) */}
      {!isOnline && (
        <div
          role="alert"
          className="muse-card border-[#b00020] bg-[#fdecec] text-[#7a0016]"
        >
          <div className="flex items-start gap-2">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-[#b00020]" aria-hidden="true" />
            <p className="m-0 text-sm font-semibold">
              Offline — showing the gate results from {GATE_RUN_TIMESTAMP}. Re-run the checklist
              when back online; do not treat these as current.
            </p>
          </div>
        </div>
      )}

      {/* Summary Card */}
      <section className="muse-card space-y-2.5">
        <p className="m-0 text-base font-bold text-[#1a1a2e]">
          <span className="text-[#0a6e0a]">{GATE_RUN_SUMMARY.passed} passed</span>,{' '}
          <span className="text-[#b00020]">{GATE_RUN_SUMMARY.failed} failed</span>,{' '}
          <span className="text-[#8a6d00]">{GATE_RUN_SUMMARY.manual} manual</span> —{' '}
          {GATE_RUN_SUMMARY.total} gates total (exit {GATE_RUN_SUMMARY.exitCode})
        </p>

        <p className="m-0 text-xs text-[#555]">
          Last updated: {GATE_RUN_TIMESTAMP} (snapshot at{' '}
          <code className="muse-code-inline">{APP_REPO.shortSha}</code>
          {!isOnline ? ' — showing cached copy' : ''})
        </p>

        {/* Archive-file explanation note (§2.6) */}
        <div className="rounded-[6px] border border-[#ccc] bg-[#f8f8f2] p-3 text-sm text-[#1a1a1a]">
          <p className="m-0">{GATE_RUN_SUMMARY.archiveNote}</p>
          <p className="m-0 mt-1.5 text-[#333]">
            <strong>D2</strong> is <strong>MANUAL</strong> by design (Human Supervisor
            adjudication). <strong>E3</strong> passes in the live tree because the signed approval
            record exists in <code className="muse-code-inline">agents/registry.yaml</code>; E3 is a
            manual gate in principle and requires Human Supervisor sign-off before any promotion.
          </p>
        </div>

        {/* Inert server-only Run action (§2.1, §2.6) */}
        <div>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-[6px] border border-[#ccc] bg-[#ecece5] px-4 text-sm font-semibold text-[#666] sm:w-auto"
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            Run the checklist now (server only)
          </button>
          <p className="m-0 mt-1.5 text-xs text-[#555]">
            Runs on the server, not from the phone — use the desktop app to run the checklist.
          </p>
        </div>
      </section>

      {/* Filter Bar (44px+ buttons, 8px spacing) */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter gates by status">
        {(
          [
            { key: 'ALL', label: `All (${GATE_RUN_SUMMARY.total})` },
            { key: 'PASS', label: `PASS (${GATE_RUN_SUMMARY.passed})` },
            { key: 'FAIL', label: `FAIL (${GATE_RUN_SUMMARY.failed})` },
            { key: 'MANUAL', label: `MANUAL (${GATE_RUN_SUMMARY.manual})` },
          ] as const
        ).map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={active}
              className={`min-h-[44px] rounded-[6px] border px-3.5 text-sm font-semibold ${
                active
                  ? 'border-[#1a1a2e] bg-[#1a1a2e] text-[#9ecbff]'
                  : 'border-[#ccc] bg-white text-[#1a1a1a]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Per-gate stacked cards — mobile-first, zero horizontal overflow (§2.6, §3.5) */}
      <div className="space-y-2.5">
        {visibleGates.map((gate) => {
          const hasFindings = gate.findings.length > 0;
          const isOpen = Boolean(expandedFindings[gate.gate]);
          return (
            <article key={gate.gate} className="muse-card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="muse-code-inline font-bold text-[#1a1a2e]">{gate.gate}</code>
                    <h2 className="m-0 text-base font-bold text-[#1a1a2e]">{gate.name}</h2>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 text-xs font-bold tracking-wide ${statusBadgeClass(
                    gate.status
                  )}`}
                >
                  {gate.status}
                </span>
              </div>

              <p className="m-0 text-sm text-[#333]">{gate.note}</p>

              {hasFindings && (
                <div className="border-t border-[#eee] pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFindings(gate.gate)}
                      aria-expanded={isOpen}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#b00020]"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isOpen ? 'Hide' : 'Show'} findings ({gate.findingCount} in archive)
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void copyFindings(gate)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#ccc] bg-white px-3 text-sm font-semibold text-[#0f4c81]"
                    >
                      {copiedGate === gate.gate ? (
                        <>
                          <Check className="h-4 w-4 text-[#0a6e0a]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  {isOpen && (
                    <ul className="mt-2.5 mb-0 list-disc space-y-1.5 pl-5 font-mono text-xs text-[#1a1a1a]">
                      {gate.findings.map((finding, idx) => (
                        <li key={`${gate.gate}-f-${idx}`} className="break-words select-text">
                          {finding}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
