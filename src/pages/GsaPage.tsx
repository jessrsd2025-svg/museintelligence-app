import React from 'react';

interface GsaPageProps {
  onNavigate: (path: string) => void;
}

/**
 * Superseded PWA placeholder.
 *
 * The repository has no React application shell or registered React router.
 * The authoritative GSA data-entry surface is the Python standard-library
 * server route at /gsa (PR #4). Keep this component only as an explicit
 * hand-off so a future PWA shell cannot accidentally present a second,
 * preview-only intake flow as canonical.
 */
export const GsaPage: React.FC<GsaPageProps> = ({ onNavigate }) => (
  <section className="muse-card space-y-3" aria-labelledby="gsa-python-authority">
    <h1 id="gsa-python-authority" className="muse-h1">
      GSA data entry — authoritative Python route
    </h1>
    <p className="text-base">
      This React page is superseded and is not a mounted application route.
      Use the Python server’s <code>/gsa</code> surface for the canonical
      seven-field provenance contract, read-only gateway access, and manual
      Gate E3 exact-payload approval before any write.
    </p>
    <p className="text-base">
      Reads are permitted at the GSA data-entry boundary. Writes require
      server-side Gate E3 approval bound to the reviewed payload hash.
      PC-001 remains fail-closed; prohibited assertions are rejected and
      quarantined, never downgraded.
    </p>
    <a
      href="/gsa"
      onClick={(event) => {
        event.preventDefault();
        onNavigate('/gsa');
      }}
      className="inline-flex min-h-[44px] items-center rounded border px-4 font-semibold underline"
    >
      Open authoritative /gsa intake
    </a>
  </section>
);
