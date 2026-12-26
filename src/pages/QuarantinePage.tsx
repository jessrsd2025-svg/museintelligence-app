import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { QUARANTINED_CLAIMS, QuarantinedClaim } from '../data/appData';

interface QuarantinePageProps {
  sessionQuarantined?: QuarantinedClaim[];
}

export const QuarantinePage: React.FC<QuarantinePageProps> = ({ sessionQuarantined = [] }) => {
  const allClaims = [...QUARANTINED_CLAIMS, ...sessionQuarantined];

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">Quarantine</h1>

      <div className="space-y-3">
        {allClaims.map((claim) => (
          <article key={claim.claim_id} className="muse-card space-y-2.5 border-[#b00020]/50">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#b00020]" aria-hidden="true" />
              <h2 className="muse-h2 m-0 break-words">{claim.claim_id}</h2>
            </div>

            <p className="m-0 text-base text-[#1a1a1a]">{claim.text}</p>

            <div className="flex flex-wrap gap-2">
              <span className="inline-block rounded border border-[#b00020] bg-[#fdecec] px-2 py-0.5 text-xs font-bold tracking-wide text-[#b00020]">
                {claim.epistemic_state}
              </span>
              <span className="inline-block rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-xs font-bold tracking-wide text-[#8a6d00]">
                {claim.confidence}
              </span>
            </div>

            <p className="m-0 text-base leading-relaxed">
              <strong>Reason:</strong> {claim.reason}
            </p>

            <p className="m-0 text-base">
              <strong>Temporal reference:</strong> {claim.temporal_reference}
            </p>

            <p className="m-0 break-words text-base">
              <strong>Source:</strong> <code className="muse-code-inline">{claim.source_id}</code> —{' '}
              {claim.source_locator} — retrieved {claim.retrieval_timestamp}
            </p>

            <p className="m-0 border-t border-[#e5e5dd] pt-2 text-sm font-semibold text-[#555]">
              Human review is required before any promotion. This item is never settled fact.
            </p>
          </article>
        ))}
      </div>
    </div>
  );
};
