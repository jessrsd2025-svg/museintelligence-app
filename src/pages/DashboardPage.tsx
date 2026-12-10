import React from 'react';
import { BookOpen, ChevronRight, Landmark, Lock, WifiOff } from 'lucide-react';
import {
  APP_REPO,
  BUILT_RENDERINGS,
  COMBINED_MARKDOWN_COUNT,
  GATE_RUN_SUMMARY,
  GOVERNANCE_PRECEDENCE,
  LIBRARY_REPO,
  MODEL_STATUS_TEXT,
  QUARANTINED_CLAIMS,
  REASONING_MODES,
  REGISTERED_SOURCES,
} from '../data/appData';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
import { LiveFeedSection } from '../components/LiveFeedSection';
import { GsaPortalSection } from '../components/GsaPortalSection';
import { APP_BASE } from '../utils/basePath';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
  isInstallable: boolean;
  showIOSHint: boolean;
  swRegistered: boolean;
  onInstall: () => Promise<boolean>;
  onDismissIOSHint: () => void;
  // FIX 2026-12-06 (error #13): live online state (the future Live Feed
  // needs it to handle offline) and the total quarantine count including
  // claims quarantined this session. Both optional — absent means "as before".
  isOnline?: boolean;
  quarantinedCount?: number;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  isInstallable,
  showIOSHint,
  swRegistered,
  onInstall,
  onDismissIOSHint,
  isOnline,
  quarantinedCount,
}) => {
  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  // Session quarantine count when provided, else the static catalog count.
  const totalQuarantined = quarantinedCount ?? QUARANTINED_CLAIMS.length;

  return (
    <div>
      <h1 className="muse-h1">Dashboard</h1>

      {isOnline === false && (
        <div
          role="status"
          className="mb-3 rounded-[6px] border border-[#8a6d00]/40 bg-[#fffdf2] p-3 text-sm font-semibold text-[#8a6d00]"
        >
          You are offline — showing cached content. Fresh numbers (including the
          Live Feed, when it lands) need a connection.
        </div>
      )}

      <PWAInstallBanner
        isInstallable={isInstallable}
        showIOSHint={showIOSHint}
        swRegistered={swRegistered}
        onInstall={onInstall}
        onDismissIOSHint={onDismissIOSHint}
      />

      {/* Live Feed (2026-12-07, skill §10 / PWA spec §2.1.1): daily snapshot at
          the top of the landing page, above the Observe card. isOnline is
          optional on this page (absent = as before, i.e. online); LiveFeed
          needs a definite boolean, so default undefined to true — the same
          semantics as the offline banner above (only `=== false` is offline). */}
      <GsaPortalSection onNavigate={onNavigate} />
      <LiveFeedSection onNavigate={onNavigate} isOnline={isOnline ?? true} />

      <div className="space-y-3">
        {/* 0. GSA landing page (2026-12-08): VFRI RFI response + live graph */}
        <section
          className="muse-card border-[#1a1a2e] bg-[#f8f9fc]"
          aria-labelledby="card-gsa"
        >
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="card-gsa" className="muse-h2 m-0">
              GSA — Vendor Fraud Risk Indicator
            </h2>
          </div>
          <p className="m-0 mt-2 text-base text-[#1a1a1a]">
            White paper submitted December 8, 2026 in response to GSA RFI Notice ID{' '}
            <code className="muse-code-inline">47QACA_VFRI</code>. Evidence-linked
            risk indication — flag for human due diligence, never a fraud
            determination — with the three-layer graph live on Neo4j AuraDB (1,792
            nodes, 7,743 relationships).
          </p>
          <a
            href={`${APP_BASE}/gsa`}
            onClick={(e) => go(e, '/gsa')}
            className="mt-3 flex min-h-[44px] w-full items-center justify-between rounded-[6px] bg-[#1a1a2e] px-4 text-base font-semibold text-[#9ecbff] no-underline"
          >
            <span>MuseIntelligence for GSA</span>
            <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </a>
        </section>

        {/* 1. Observe */}
        <section className="muse-card" aria-labelledby="card-observe">
          <h2 id="card-observe" className="muse-h2">
            Observe
          </h2>
          <p className="m-0 mb-3 text-base">
            <strong>{REGISTERED_SOURCES.length} source(s) registered.</strong>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href="/museintelligence-app/documents"
              onClick={(e) => go(e, '/documents')}
              className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-base font-semibold text-[#9ecbff] no-underline sm:w-auto sm:min-w-[160px]"
            >
              <span>Documents</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
            <a
              href="/museintelligence-app/provenance"
              onClick={(e) => go(e, '/provenance')}
              className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#fdfdf8] px-3.5 text-base font-semibold text-[#1a1a2e] no-underline sm:w-auto sm:min-w-[160px]"
            >
              <span>Provenance</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* 2. Orient */}
        <section className="muse-card" aria-labelledby="card-orient">
          <h2 id="card-orient" className="muse-h2">
            Orient
          </h2>
          <p className="m-0 mb-2 text-sm font-bold text-[#1a1a2e]">
            Six-tier governance precedence (highest to lowest):
          </p>
          <ol className="m-0 mb-3 list-decimal space-y-1 pl-5 text-base">
            {GOVERNANCE_PRECEDENCE.map((tier) => (
              <li key={tier}>{tier}</li>
            ))}
          </ol>
          <p className="m-0 text-base">
            <strong>Modes:</strong> {REASONING_MODES.join(', ')}.
          </p>
        </section>

        {/* 3. Decide */}
        <section className="muse-card space-y-3" aria-labelledby="card-decide">
          <h2 id="card-decide" className="muse-h2">
            Decide
          </h2>

          <div>
            <p className="m-0 text-base">
              <strong>18-gate checklist:</strong>{' '}
              <span className="font-semibold text-[#0a6e0a]">{GATE_RUN_SUMMARY.passed} passed</span>,{' '}
              <span className="font-semibold text-[#b00020]">{GATE_RUN_SUMMARY.failed} failed</span>,{' '}
              <span className="font-semibold text-[#8a6d00]">{GATE_RUN_SUMMARY.manual} manual</span> —{' '}
              {GATE_RUN_SUMMARY.total} gates total (exit {GATE_RUN_SUMMARY.exitCode})
            </p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              <a
                href="/museintelligence-app/gates"
                onClick={(e) => go(e, '/gates')}
                className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-base font-semibold text-[#9ecbff] no-underline sm:w-auto sm:min-w-[180px]"
              >
                <span>View 18-Gate Results</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-[6px] border border-[#ccc] bg-[#f0f0ea] px-3.5 text-sm font-semibold text-[#666] sm:w-auto"
              >
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                Run the checklist (server only)
              </button>
            </div>
            <p className="m-0 mt-1.5 text-xs text-[#555]">
              Runs on the server, not from the phone — use the desktop app to run the checklist.
            </p>
          </div>

          <div className="border-t border-[#e5e5dd] pt-2.5">
            <p className="m-0 text-base">
              <strong>Quarantined claims:</strong> {totalQuarantined} —{' '}
              <a
                href="/museintelligence-app/quarantine"
                onClick={(e) => go(e, '/quarantine')}
                className="font-semibold text-[#0f4c81] underline underline-offset-2"
              >
                see Quarantine
              </a>
            </p>
          </div>

          <div className="rounded-[6px] border border-[#8a6d00]/40 bg-[#fffdf2] p-3">
            <p className="m-0 text-sm font-bold text-[#8a6d00]">Model status:</p>
            <p className="m-0 mt-1 text-base text-[#1a1a1a]">{MODEL_STATUS_TEXT}</p>
          </div>
        </section>

        {/* 4. Act */}
        <section className="muse-card" aria-labelledby="card-act">
          <h2 id="card-act" className="muse-h2">
            Act
          </h2>
          <p className="m-0 mb-3 text-base">
            <strong>{BUILT_RENDERINGS.length} rendering(s) built.</strong>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <a
              href="/museintelligence-app/renderings"
              onClick={(e) => go(e, '/renderings')}
              className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-base font-semibold text-[#9ecbff] no-underline sm:w-auto sm:min-w-[160px]"
            >
              <span>Renderings</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-[6px] border border-[#ccc] bg-[#f0f0ea] px-3.5 text-sm font-semibold text-[#666] sm:w-auto"
            >
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              Build the example rendering (server only)
            </button>
          </div>
          <p className="m-0 mt-1.5 text-xs text-[#555]">
            Runs on the server, not from the phone — use the desktop app to build renderings.
          </p>
        </section>

        {/* 5. Library — directly below Act card (§2.1) */}
        <section className="muse-card border-[#1a1a2e] bg-[#f8f9fc]" aria-labelledby="card-library">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="card-library" className="muse-h2 m-0">
              Library — all {COMBINED_MARKDOWN_COUNT} documents from both repos.
            </h2>
          </div>

          <p className="m-0 mt-2 text-base text-[#1a1a1a]">
            Read every markdown document from both GitHub repositories on your phone: app repo (
            <strong>{APP_REPO.markdownCount}</strong>) and library repo (
            <strong>{LIBRARY_REPO.markdownCount}</strong>). Index cached offline; documents cache on open.
          </p>

          <div className="mt-3 rounded-[6px] border border-[#ccc] bg-white p-2.5">
            <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[#555]">
              Start here (pinned)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href="/museintelligence-app/library/doc?id=app:README.md"
                onClick={(e) => go(e, '/library/doc?id=app:README.md')}
                className="flex min-h-[44px] flex-1 items-center justify-between rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#0f4c81] no-underline"
              >
                <span>1. README.md (Overview)</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
              <a
                href="/museintelligence-app/library/doc?id=app:AGENTS.md"
                onClick={(e) => go(e, '/library/doc?id=app:AGENTS.md')}
                className="flex min-h-[44px] flex-1 items-center justify-between rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#0f4c81] no-underline"
              >
                <span>2. AGENTS.md (Constitution)</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          <a
            href="/museintelligence-app/library"
            onClick={(e) => go(e, '/library')}
            className="mt-3 flex min-h-[44px] w-full items-center justify-between rounded-[6px] bg-[#1a1a2e] px-4 text-base font-semibold text-[#9ecbff] no-underline"
          >
            <span>Browse all {COMBINED_MARKDOWN_COUNT} documents in the Library</span>
            <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </a>
        </section>
      </div>
    </div>
  );
};
