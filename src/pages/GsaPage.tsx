import React from 'react';
import {
  BookOpen,
  ChevronRight,
  Landmark,
  Mail,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { APP_BASE } from '../utils/basePath';
import { McpReadPanel, McpWritePanel } from '../components/McpReadWritePanel';
import { JustAskMusePanel } from '../components/JustAskMusePanel';
import { MuseIntelligenceDataEntryPanel } from '../components/MuseIntelligenceDataEntryPanel';

interface GsaPageProps {
  onNavigate: (path: string) => void;
}

/**
 * GSA landing page (2026-12-08): entry point for GSA visitors following the
 * Vendor Fraud Risk Indicator RFI response (Notice ID 47QACA_VFRI, submitted
 * Dec 8, 2026). All figures are SOURCE_REPORTED from the Dec 8, 2026 live
 * Neo4j AuraDB load and the submitted white paper; page framing is
 * GENERATED_ANALYSIS. Nothing here is labeled VERIFIED_FACT.
 */
export const GsaPage: React.FC<GsaPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="space-y-4">
      {/* Hero */}
      <section className="muse-card border-[#1a1a2e] bg-[#f8f9fc]" aria-labelledby="gsa-hero">
        <div className="flex items-center gap-2">
          <Landmark className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
          <h1 id="gsa-hero" className="muse-h1 m-0">
            Where Open Language, Living Graphs, and Blockchain Meet Human Judgment
          </h1>
        </div>
        <p className="m-0 mt-2 text-sm font-bold uppercase tracking-wide text-[#555]">
          Renderings of Strategic Dynamics
        </p>
        <p className="m-0 mt-2 text-base text-[#1a1a1a]">
          Hugging Face and Neo4j innovation in blockchain for General Services
          Administration (GSA) reviewers: white sheets, Request for Information
          (RFI) Portable Document Format files (PDFs), the live Neo4j knowledge
          graph, the same Procurement Instrument Identifier (PIID) digital twin,
          and the blockchain notary. <strong>Humans decide.</strong>
        </p>
      </section>

      {/* MCP READ entry point — above the SVG */}
      <McpReadPanel />

      {/* Configured-platform diagram */}
      <figure className="muse-card m-0 space-y-2.5">
        <img
          src={`${APP_BASE}/gsa-neo4j.svg`}
          alt="Diagram of MuseIntelligence as a configured platform on Neo4j: data sources flow through ingestion and provenance into the live Neo4j AuraDB graph (1,807 nodes, 7,764 relationships), producing a risk indicator with evidence path for analyst review, under a fail-closed discipline strip and five-act demonstration."
          className="block h-auto w-full rounded-[6px]"
          loading="lazy"
        />
        <figcaption className="text-sm text-[#555]">
          Configured platform on Neo4j — pipeline, discipline, and five-act
          demonstration, mapped to RFI sections 3.1–3.4 and 5.
        </figcaption>
      </figure>

      {/* MCP WRITE entry point — below the SVG */}
      <McpWritePanel />
      <JustAskMusePanel />
      <MuseIntelligenceDataEntryPanel />

      {/* VFRI response */}
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-vfri">
        <h2 id="gsa-vfri" className="muse-h2">
          Vendor Fraud Risk Indicator — RFI response submitted
        </h2>
        <p className="m-0 text-base text-[#1a1a1a]">
          On <strong>December 8–9, 2026</strong>, ahead of the December 10 deadline, we submitted a white paper in response to the GSA Request for Information (RFI) on the
          proposed <strong>Vendor Fraud Risk Indicator (VFRI)</strong>, Notice ID{' '}
          <code className="muse-code-inline">47QACA_VFRI</code> (Office of
          Government-wide Policy and Federal Acquisition Service).
        </p>
        <p className="m-0 text-base text-[#1a1a1a]">
          The response addressed all six RFI topics — design and methodology, utility
          and presentation, impact on vendors, implementation considerations, risk
          mitigation and governance, and other feedback — grounded in the working
          reference implementation described below. We welcome the planned industry
          day and vendor demonstrations.
        </p>
      </section>

      {/* Live graph */}
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-graph">
        <div className="flex items-center gap-2">
          <Network className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
          <h2 id="gsa-graph" className="muse-h2 m-0">
            Live graph — December 10, 2026
          </h2>
        </div>
        <p className="m-0 text-base text-[#1a1a1a]">
          The three graph layers are loaded and queryable on a live{' '}
          <strong>Neo4j AuraDB</strong> instance:{' '}
          <strong>1,807 nodes, 7,764 relationships</strong>, counts verified against
          the committed migrations.
        </p>
        <ul className="m-0 list-disc space-y-1.5 pl-5 text-base text-[#1a1a1a]">
          <li>
            <strong>Layer 1 — repository map:</strong> files, modules, tools, sources,
            claims, and the 18-gate checklist (<strong>16 PASS / 2 MANUAL</strong>,
            human sign-off by design).
          </li>
          <li>
            <strong>Layer 2 — blog ontology:</strong> <strong>591 posts</strong> with
            content-hash verification.
          </li>
          <li>
            <strong>Layer 3 — knowledge graph:</strong> <strong>5 entry points</strong>{' '}
            (library, readingroom, defi-tracker, live-feed, claims-evidence),{' '}
            <strong>1,045 keywords</strong>, <strong>16 converged keyphrases</strong>,
            allowlist-only evidence edges.
          </li>
          <li>
            Prohibited predicates{' '}
            <code className="muse-code-inline">CONTROLS</code>,{' '}
            <code className="muse-code-inline">OWNS</code>,{' '}
            <code className="muse-code-inline">FINANCES</code>,{' '}
            <code className="muse-code-inline">EXECUTES_C2</code> ={' '}
            <strong>0</strong> in the live data — unrepresentable, not downgraded.
          </li>
        </ul>
      </section>

      {/* Discipline */}
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-discipline">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
          <h2 id="gsa-discipline" className="muse-h2 m-0">
            The discipline
          </h2>
        </div>
        <ul className="m-0 list-disc space-y-1.5 pl-5 text-base text-[#1a1a1a]">
          <li>
            <strong>Provenance precedes promotion</strong> — every signal carries its
            source, date, and content hash.
          </li>
          <li>
            <strong>Similarity is not corroboration</strong> — two independent records
            before an affiliation flag surfaces to a contracting officer, with the
            records displayed. <strong>868 single-source signals</strong> exist in the
            graph and are held back: one source is a lead, not corroboration.
          </li>
          <li>
            <strong>Quarantine emits no signals</strong> — unverified material never
            enters the shared graph.
          </li>
          <li>
            <strong>Fail-closed allowlist</strong> — prohibited inferences are refused
            outright rather than softened into weaker claims; the build fails closed.
          </li>
          <li>
            <strong>Dated snapshots and delta accounting</strong> — refreshed data
            creates a new dated snapshot rather than overwriting provenance (8
            snapshots, Dec 2–8, 2026); the 580-post snapshot vs 591 Post nodes delta
            is explicit, counted, never stubbed or silently dropped.
          </li>
        </ul>
      </section>

      {/* Five-act demo */}
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-demo">
        <h2 id="gsa-demo" className="muse-h2">
          Five-act demo
        </h2>
        <p className="m-0 text-base text-[#1a1a1a]">
          A rehearsed, live-query demonstration — no slide assertions:
        </p>
        <ol className="m-0 list-decimal space-y-1.5 pl-5 text-base text-[#1a1a1a]">
          <li>
            <strong>The flag</strong> — a tiered flag with its signals visible, not a
            bare score.
          </li>
          <li>
            <strong>Evidence path</strong> — keyphrase to terms to the exact records;
            if the evidence path cannot be shown, the flag is not shown.
          </li>
          <li>
            <strong>Corroboration</strong> — signals across independent entry points
            vs single-source signals held back.
          </li>
          <li>
            <strong>Refusals</strong> — prohibited predicates absent from the schema;
            analysis labeled GENERATED_ANALYSIS, confidence 0.0.
          </li>
          <li>
            <strong>Currency</strong> — dated, hash-stamped snapshots and explicit
            delta accounting.
          </li>
        </ol>
      </section>

      {/* Pilot */}
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-pilot">
        <h2 id="gsa-pilot" className="muse-h2">
          Proposed pilot
        </h2>
        <ol className="m-0 list-decimal space-y-1.5 pl-5 text-base text-[#1a1a1a]">
          <li>
            <strong>Bounded public data</strong> — SAM.gov entity/exclusion records,
            USAspending award data, published integrity records.
          </li>
          <li>
            <strong>Retrospective validation</strong> against already-adjudicated cases,
            measuring flag precision without affecting live procurements.
          </li>
          <li>
            <strong>Shadow mode</strong> — flags visible only to evaluators, compared
            against contracting-officer due-diligence outcomes.
          </li>
          <li>
            <strong>Limited live deployment</strong> with the vendor
            challenge-and-correction process operational from day one.
          </li>
        </ol>
        <p className="m-0 text-base text-[#1a1a1a]">
          Evaluation metrics: flag precision against confirmed due-diligence findings,
          correction-upheld false positives, correction turnaround time, evidence-path
          completeness, reproducibility, and disparate-impact ratios across vendor
          categories. <strong>Flag volume is not a success metric.</strong>
        </p>
      </section>

      <section className="muse-card space-y-2.5" aria-labelledby="gsa-pillars">
        <h2 id="gsa-pillars" className="muse-h2">Hugging Face Finds. Neo4j Connects. Blockchain Seals. Humans Decide.</h2>
        <ul className="m-0 list-disc space-y-1.5 pl-5 text-base">
          <li><strong>Hugging Face</strong> — open models read the language and surface the signals.</li>
          <li><strong>Neo4j</strong> — the living graph connects vendors, records, keywords, and evidence paths: 1,807 nodes, 7,764 relationships.</li>
          <li><strong>Same-PIID digital twin</strong> — one Procurement Instrument Identifier (PIID) line across task orders, modifications, and filings.</li>
          <li><strong>Blockchain notary</strong> — tamper-evident seals on the evidence, Chainlink attestation alongside.</li>
          <li><strong>Human Judgment</strong> — 16 PASS / 2 MANUAL gates; people make the call.</li>
        </ul>
      </section>
      <section className="muse-card space-y-2.5" aria-labelledby="gsa-docs">
        <h2 id="gsa-docs" className="muse-h2">White Sheets, RFI PDFs, and Podcast</h2>
        <ul className="m-0 list-disc space-y-1.5 pl-5 text-base">
          <li><a href={'https://drive.google.com/file/d/148Gd2AYou1-Aez0IlhPpKPn7TwQDPRcP/view'} target="_blank" rel="noreferrer">VFRI Response PDF</a></li>
          <li><a href={'https://drive.google.com/file/d/1TSnmRVt3ZpUDBLxpeNlDzibm0BnbYQnR/view'} target="_blank" rel="noreferrer">White Paper PDF</a></li>
          <li><a href={'https://drive.google.com/file/d/1smPfSwCw7qhrfidKr_n3y9HHZcmBXaC1/view'} target="_blank" rel="noreferrer">Architecture PDF</a></li>
          <li><a href={'https://drive.google.com/file/d/1mctrHYifDkmzzCSHNb35acGbkG96iIf8/view'} target="_blank" rel="noreferrer">Supplement PDF</a></li>
          <li><a href={'https://drive.google.com/file/d/1VwcNvrp96QUi8_RSmN1xbHLnlN4baOCH/view'} target="_blank" rel="noreferrer">Addendum PDF</a></li>
          <li><a href={'https://drive.google.com/file/d/1dHWOmuOdACY0X6P9OAiHB5VmEiRYq3Xr/view'} target="_blank" rel="noreferrer">GSA RFI PDF</a></li>
        </ul>
        <p className="m-0 text-base"><strong>Podcast:</strong> Unmanned_News ReadingRoom — GSA Vendor Fraud Risk Indicator HuggingFace White Paper: MuseIntelligence as a Configured Platform on Neo4j</p>
        <p className="m-0 text-base"><a href="https://jessrsdincyahoocom.wordpress.com/2026/12/09/unmanned_news-readingroom-aequitas-rulechain-quarantine-held-single-panel-1-96b-buidl-unreconciled-chainlink-data-streams-por-catalog-batch-and-eo-14412-far-dec-19-t-10/" target="_blank" rel="noreferrer">Listen via the ReadingRoom podcast section</a></p>
      </section>
      {/* Contact / links */}
      <section className="muse-card space-y-3" aria-labelledby="gsa-contact">
        <h2 id="gsa-contact" className="muse-h2">
          Contact
        </h2>
        <p className="m-0 text-base text-[#1a1a1a]">
          <strong>Jesse A. Marshall</strong>, Founder, Renderings of Strategic
          Dynamics
          <br />
          <a
            href="mailto:jessrsd2025@gmail.com"
            className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[#0f4c81] underline underline-offset-2"
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
            jessrsd2025@gmail.com
          </a>
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={`${APP_BASE}/library`}
            onClick={(e) => go(e, '/library')}
            className="flex min-h-[44px] flex-1 items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-base font-semibold text-[#9ecbff] no-underline"
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              Library
            </span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
          <a
            href="https://github.com/jessrsd2025-svg/museintelligence-app"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] flex-1 items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#fdfdf8] px-3.5 text-base font-semibold text-[#1a1a2e] no-underline"
          >
            <span>GitHub repository</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
          <a
            href="https://jessrsdincyahoocom.wordpress.com"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[44px] flex-1 items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#fdfdf8] px-3.5 text-base font-semibold text-[#1a1a2e] no-underline"
          >
            <span>Blog</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
};
