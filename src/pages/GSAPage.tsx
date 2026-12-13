import React, { FormEvent, useMemo, useState } from 'react';

type IntakeFields = {
  recordType: string;
  sourceId: string;
  sourceLocator: string;
  retrievedAt: string;
  agency: string;
  contractVehicle: string;
  uei: string;
  piid: string;
  solicitationNumber: string;
  awardNumber: string;
  recordDate: string;
  subject: string;
  predicate: string;
  object: string;
  statement: string;
  notes: string;
};

type GSAProposal = {
  record_type: string;
  epistemic_status: 'SOURCE_REPORTED';
  review_status: 'PENDING_HUMAN_REVIEW';
  source: { source_id: string; source_locator: string; retrieved_at: string };
  record_context: Record<string, string>;
  claim_candidate: {
    subject: string;
    predicate_candidate: string;
    object: string;
    statement: string;
    notes: string;
  };
  governance: {
    pc001: 'FAIL_CLOSED';
    human_review_required: true;
    graph_mutation_authorized: false;
    gate_e3_status: 'NOT_REQUESTED';
    persistence: 'NONE';
    proposal_only: true;
  };
  disclaimer: string;
};

const EMPTY: IntakeFields = {
  recordType: 'GSA_SOURCE_OBSERVATION',
  sourceId: '',
  sourceLocator: '',
  retrievedAt: '',
  agency: '',
  contractVehicle: '',
  uei: '',
  piid: '',
  solicitationNumber: '',
  awardNumber: '',
  recordDate: '',
  subject: '',
  predicate: '',
  object: '',
  statement: '',
  notes: '',
};

const PC001 = new Set(['CONTROLS', 'OWNS', 'FINANCES', 'EXECUTES_C2']);
const CAUSAL = new Set([
  'CAUSES', 'DRIVES', 'TRIGGERS', 'LEADS_TO', 'IMPACTS', 'FORCES',
  'PROVES', 'INDUCES', 'BECAUSE_OF', 'PREDICTS_CAUSALLY', 'MOVES',
  'GUARANTEES', 'WINS', 'DISQUALIFIES',
]);

const REQUIRED: Array<[keyof IntakeFields, string]> = [
  ['sourceId', 'Source ID'],
  ['sourceLocator', 'Stable source locator'],
  ['retrievedAt', 'Retrieved at'],
  ['subject', 'Subject / entity ID'],
  ['predicate', 'Candidate predicate'],
  ['object', 'Object / target entity ID'],
  ['statement', 'Source-reported statement'],
];

function buildProposal(fields: IntakeFields): GSAProposal {
  const missing = REQUIRED.filter(([key]) => !fields[key].trim());
  if (missing.length) {
    throw new Error(`INCOMPLETE_PROVENANCE / INCOMPLETE_INTAKE: ${missing.map(([, label]) => label).join(', ')}`);
  }

  const timestamp = new Date(fields.retrievedAt);
  if (Number.isNaN(timestamp.getTime()) || !/(Z|[+-]\\d{2}:?\\d{2})$/i.test(fields.retrievedAt.trim())) {
    throw new Error('Retrieved-at must be a valid ISO-8601 timestamp with an explicit timezone.');
  }

  const predicate = fields.predicate.trim().toUpperCase();
  if (PC001.has(predicate)) {
    throw new Error(`PC-001 FAIL-CLOSED: ${predicate} is prohibited. Reject and quarantine the original assertion; never downgrade or relabel it.`);
  }
  if (CAUSAL.has(predicate)) {
    throw new Error(`PC-001 FAIL-CLOSED: causal predicate ${predicate} is prohibited; no neutral relationship is inferred.`);
  }

  return {
    record_type: fields.recordType.trim() || 'GSA_SOURCE_OBSERVATION',
    epistemic_status: 'SOURCE_REPORTED',
    review_status: 'PENDING_HUMAN_REVIEW',
    source: {
      source_id: fields.sourceId.trim(),
      source_locator: fields.sourceLocator.trim(),
      retrieved_at: timestamp.toISOString(),
    },
    record_context: {
      agency: fields.agency.trim(),
      contract_vehicle: fields.contractVehicle.trim(),
      uei: fields.uei.trim(),
      piid: fields.piid.trim(),
      solicitation_number: fields.solicitationNumber.trim(),
      award_number: fields.awardNumber.trim(),
      record_date: fields.recordDate.trim(),
    },
    claim_candidate: {
      subject: fields.subject.trim(),
      predicate_candidate: predicate,
      object: fields.object.trim(),
      statement: fields.statement.trim(),
      notes: fields.notes.trim(),
    },
    governance: {
      pc001: 'FAIL_CLOSED',
      human_review_required: true,
      graph_mutation_authorized: false,
      gate_e3_status: 'NOT_REQUESTED',
      persistence: 'NONE',
      proposal_only: true,
    },
    disclaimer: 'Ephemeral intake preview only. Not a verified fact, GSA determination, award, endorsement, or graph write.',
  };
}

type Props = { onNavigate?: (path: string) => void };

export const GSAPage: React.FC<Props> = ({ onNavigate }) => {
  const [fields, setFields] = useState<IntakeFields>(EMPTY);
  const [proposal, setProposal] = useState<GSAProposal | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const update = (key: keyof IntakeFields, value: string) => {
    setFields(current => ({ ...current, [key]: value }));
    setProposal(null);
    setError('');
    setCopied(false);
  };

  const field = (key: keyof IntakeFields, label: string, required = false, placeholder = '') => (
    <label className="block space-y-1" key={key}>
      <span className="text-sm font-semibold text-slate-800">
        {label}{required && <span aria-hidden="true"> *</span>}
      </span>
      <input
        className="min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
        name={key}
        value={fields[key]}
        onChange={event => update(key, event.target.value)}
        placeholder={placeholder}
        required={required}
        maxLength={key === 'sourceLocator' ? 2000 : 500}
      />
    </label>
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setProposal(buildProposal(fields));
      setError('');
    } catch (err) {
      setProposal(null);
      setError(err instanceof Error ? err.message : 'Intake validation failed.');
    }
  };

  const json = useMemo(() => proposal ? JSON.stringify(proposal, null, 2) : '', [proposal]);

  const copyPreview = async () => {
    if (!json || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
    } catch {
      setCopied(false);
      setError('Clipboard access is unavailable in this browser. You can select and copy the preview text.');
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5 text-slate-900">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-600">MuseIntelligence · KGDEO · GSA</p>
          {onNavigate && <button type="button" onClick={() => onNavigate('/')} className="text-sm font-semibold text-blue-800 underline">Back to dashboard</button>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">GSA Evidence Intake</h1>
        <p className="max-w-3xl text-base text-slate-700">
          Capture a source-linked procurement observation and validate its provenance before human review.
          This page does not connect to GSA systems or certify procurement claims.
        </p>
      </header>

      <section role="note" className="rounded-lg border border-amber-400 bg-amber-50 p-4">
        <h2 className="font-bold text-amber-950">Fail-closed governance boundary</h2>
        <p className="mt-1 text-sm text-amber-950">
          This form creates an in-memory preview only: no persistence, no Neo4j write, no receipt,
          no automatic relationship downgrade, and no Gate E3 authorization. All accepted proposals
          remain SOURCE_REPORTED and PENDING_HUMAN_REVIEW.
        </p>
      </section>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field('recordType', 'Record type')}
          {field('sourceId', 'Source ID', true, 'SRC-GSA-…')}
          <div className="sm:col-span-2">{field('sourceLocator', 'Stable source locator (URL or immutable repository locator)', true, 'https://…')}</div>
          {field('retrievedAt', 'Retrieved at (ISO-8601 with timezone)', true, '2026-12-13T09:00:00Z')}
          {field('recordDate', 'Source record date (optional)', false, 'YYYY-MM-DD')}
          {field('agency', 'Agency')}
          {field('contractVehicle', 'Contract vehicle')}
          {field('uei', 'Unique Entity Identifier (UEI)')}
          {field('piid', 'PIID / contract identifier')}
          {field('solicitationNumber', 'Solicitation number')}
          {field('awardNumber', 'Award number')}
          {field('subject', 'Subject / entity ID', true)}
          {field('predicate', 'Candidate predicate', true, 'REFERENCES')}
          {field('object', 'Object / target entity ID', true)}
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-sm font-semibold text-slate-800">Source-reported statement *</span>
            <textarea className="min-h-28 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200" value={fields.statement} onChange={event => update('statement', event.target.value)} required maxLength={10000} />
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-sm font-semibold text-slate-800">Analyst notes (optional)</span>
            <textarea className="min-h-20 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200" value={fields.notes} onChange={event => update('notes', event.target.value)} maxLength={5000} />
          </label>
        </div>

        {error && <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">{error}</div>}

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="min-h-11 rounded-md bg-slate-900 px-5 py-2 font-semibold text-white hover:bg-slate-700">Validate and preview proposal</button>
          <button type="button" onClick={() => { setFields(EMPTY); setProposal(null); setError(''); setCopied(false); }} className="min-h-11 rounded-md border border-slate-300 px-5 py-2 font-semibold text-slate-800 hover:bg-slate-50">Clear form</button>
        </div>
        <p className="text-xs text-slate-600">Required provenance: source ID, stable source locator, and timezone-aware retrieval timestamp. Missing provenance blocks intake.</p>
      </form>

      {proposal && (
        <section aria-labelledby="proposal-preview-title" className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/50 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="proposal-preview-title" className="text-xl font-bold">Proposal preview</h2>
              <p className="text-sm text-slate-700">Validated structure · SOURCE_REPORTED · Pending human review</p>
            </div>
            <button type="button" onClick={copyPreview} className="min-h-10 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold">{copied ? 'Copied' : 'Copy JSON'}</button>
          </div>
          <pre className="max-h-[32rem] overflow-auto rounded-md border border-slate-200 bg-white p-4 text-xs leading-relaxed">{json}</pre>
          <p className="text-sm font-semibold text-emerald-950">No graph write or file persistence occurred. Gate E3 was not requested.</p>
        </section>
      )}
    </main>
  );
};

export default GSAPage;
