import React from 'react';

/**
 * Superseded PWA placeholder.
 *
 * The repository has no React application shell or registered React router.
 * The authoritative GSA data-entry surface is the Python standard-library
 * server route at /gsa. This component is intentionally a hand-off only; it
 * does not render a competing preview form or claim to be mounted.
 */
export const GSAPage: React.FC = () => (
  <section className="muse-card space-y-3" aria-labelledby="gsa-python-authority">
    <h1 id="gsa-python-authority" className="muse-h1">
      GSA data entry — authoritative Python route
    </h1>
    <p className="text-base">
      This React component is superseded and is not a mounted application
      route. Use the Python server&apos;s <code>/gsa</code> surface for the
      seven-field provenance contract, configured read-only gateway access,
      and authenticated manual Gate E3 approval before any write.
    </p>
    <p className="text-base">
      Reads are permitted at the GSA data-entry boundary. Writes require
      server-side approval bound to the exact reviewed payload hash.
      PC-001 remains fail-closed; prohibited assertions are rejected and
      quarantined, never downgraded.
    </p>
    <a href="/gsa" className="inline-flex min-h-[44px] items-center rounded border px-4 font-semibold underline">
      Open authoritative /gsa intake
    </a>
  </section>
);

export default GSAPage;
