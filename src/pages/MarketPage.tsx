import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, ShieldAlert } from 'lucide-react';
import { EXAMPLE_MARKET_ENVELOPE, QuarantinedClaim } from '../data/appData';
import { EnvelopeValidationResult, validateMarketEnvelope } from '../utils/validators';

interface MarketPageProps {
  onNavigate: (path: string) => void;
  onQuarantineSubmission?: (claim: QuarantinedClaim) => void;
}

interface DefiSectionItem {
  id: string;
  title: string;
  badge?: string;
  content: React.ReactNode;
}

export const MarketPage: React.FC<MarketPageProps> = ({
  onNavigate,
  onQuarantineSubmission,
}) => {
  const examplePretty = useMemo(
    () => JSON.stringify(EXAMPLE_MARKET_ENVELOPE, null, 2),
    []
  );

  const exampleValidation = useMemo(
    () => validateMarketEnvelope(examplePretty),
    [examplePretty]
  );

  const [inputJson, setInputJson] = useState('');
  const [validationResult, setValidationResult] = useState<EnvelopeValidationResult | null>(null);

  // DeFi subsections: first expanded by default, others collapsed (§4.3)
  const [openDefi, setOpenDefi] = useState<Record<string, boolean>>({
    'chainlink-eye': true,
    'chainlink-dtcc': false,
    'polymarket-source': false,
    'governance-fit': false,
  });

  const toggleDefi = (id: string) => {
    setOpenDefi((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateMarketEnvelope(inputJson);
    setValidationResult(res);

    if (res.quarantined && onQuarantineSubmission) {
      const now = new Date().toISOString();
      const ms = String(Date.now() % 1000).padStart(3, '0');
      const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
      onQuarantineSubmission({
        claim_id: `CLAIM-SESSION-${now.slice(11, 19).replace(/:/g, '')}-${ms}-${rand}`,
        text: inputJson.slice(0, 260) + (inputJson.length > 260 ? '…' : ''),
        epistemic_state: 'QUARANTINED',
        confidence: 'SOURCE_REPORTED',
        reason: `Local validation interdiction (${res.triggers.join(', ')}): ${res.errors.join(' ')}`,
        temporal_reference: now.slice(0, 10),
        source_id: 'SRC-LOCAL-MARKET-VALIDATOR',
        source_locator: 'Market / Sentiment form input (session-local)',
        retrieval_timestamp: now,
      });
    }
  };

  const defiSections: DefiSectionItem[] = [
    {
      id: 'chainlink-eye',
      title: '1. Chainlink oracle eye (Libertas OODA)',
      content: (
        <ul className="m-0 list-disc space-y-2 pl-5 text-base leading-relaxed">
          <li>
            <strong>Role:</strong> Chainlink supplies the market data the tracker observes in the
            OODA Observe step (<code className="muse-code-inline">TOOL-MKT-01</code>,{' '}
            <code className="muse-code-inline">SENTIMENT_ONLY</code>). Observation only — never
            trades, never holds a key, never places an order.
          </li>
          <li>
            <strong>Price sources:</strong> <em>Data Feeds</em> (push, onchain) for lending and
            collateral valuation; <em>Data Streams</em> (pull, sub-second) for high-frequency and
            prediction-market resolution.
          </li>
          <li>
            <strong>Chainlink 24/7:</strong> Continuous pricing for equities, commodities, and
            real-world assets — weekday session data (pre-market, regular, post-market, overnight)
            plus an off-hours reference from multiple perpetual-futures venues (8:00pm ET Friday to
            8:00pm ET Sunday and holidays), with stale-data filtering, outlier limits, and
            session-aware stitching.
            <br />
            <span className="text-sm text-[#333]">
              <strong>Data partners:</strong> FTSE Russell, ICE, S&amp;P Global Ratings, Tradeweb,
              Deutsche Börse, SIX, SGX FX. <strong>Launch adopter:</strong> Aave (Horizon, starting
              with high-volume US equities).
            </span>
          </li>
          <li>
            <strong>Prediction-market resolution:</strong> The Polymarket pattern — resolve
            short-duration markets on Chainlink Data Streams (XAU/USD, XAG/USD for gold/silver) with
            a time-weighted average price (TWAP) reference and CRE orchestration. The tracker
            observes resolution feeds; it does not resolve markets and does not place bets.
          </li>
          <li>
            <strong>Proof of Reserve (PoR):</strong> Backing attestation input for tokenized assets
            and stablecoins, verified against the PoR feed. A price feed is not proof of backing and
            a PoR attestation is not a price.
            <br />
            <span className="text-sm text-[#555]">
              <strong>NOT STATED:</strong> PoR heartbeat, attestation cadence, reserve-audit
              frequency, and per-asset PoR parameters — source from Chainlink&apos;s Proof of
              Reserve documentation.
            </span>
          </li>
          <li>
            <strong>CCIP 2.0:</strong> Cross-chain interoperability layer (the only interoperability
            solution stated to meet ISO 27001 and SOC 2 Type 2). DTCC uses it across Ethereum and
            Solana.{' '}
            <span className="text-sm text-[#555]">
              <strong>NOT STATED:</strong> per-chain lane list, per-lane fees, transfer limits.
            </span>
          </li>
          <li>
            <strong>ACE (Automated Compliance Engine):</strong> Compliance layer.{' '}
            <span className="text-sm text-[#555]">
              <strong>NOT STATED:</strong> no ACE rule or parameter values were stated.
            </span>
          </li>
          <li>
            <strong>CRE (Chainlink Runtime Environment):</strong> Orchestrates transaction
            lifecycles and the golden record. The tracker observes CRE-orchestrated flows; it does
            not orchestrate them.
          </li>
          <li>
            <strong>Provenance triad:</strong> Every oracle data point records feed, session,
            timestamp, and source in the envelope&apos;s provenance triad.{' '}
            <span className="text-sm text-[#555]">
              <strong>NOT STATED:</strong> per-feed heartbeat intervals and deviation thresholds —
              source from Chainlink&apos;s Data Feed documentation.
            </span>
          </li>
        </ul>
      ),
    },
    {
      id: 'chainlink-dtcc',
      title: '2. Chainlink + DTCC — institutional collateral and the attestation model (§9.8)',
      badge: 'LIVE @ 15483396',
      content: (
        <div className="space-y-2.5 text-base leading-relaxed">
          <div className="rounded-[6px] border border-[#0a6e0a]/40 bg-[#f0faf0] p-2.5 text-sm text-[#0a4f0a]">
            <strong>Live repo content:</strong> §9.8 is live in{' '}
            <code className="muse-code-inline">skills/defi-tracker/SKILL.md</code> at commit{' '}
            <code className="muse-code-inline">15483396</code> (25,172 bytes, SHA{' '}
            <code className="muse-code-inline">b4be4806…</code>, pushed 2026-12-01 ~12:14 CST).
          </div>
          <ul className="m-0 list-disc space-y-2 pl-5">
            <li>
              <strong>DTCC Tokenization Service (DTS):</strong> Launched Oct 28, 2026 (SEC
              no-action letter Dec 2025; 30+ firms in live production trades July 2026). Same-CUSIP,
              same-entitlement digital twins of DTC-held assets — select Russell 1000 constituent
              stocks, major-index ETFs, and US Treasuries (34 tokenized securities). The token IS the
              asset, not a receipt. The same-CUSIP twin is the TradFi-side attestation (the
              equivalent of a PoR attestation on the DeFi side).
            </li>
            <li>
              <strong>Collateral AppChain (dual attributed timeline):</strong> DTCC&apos;s shared
              blockchain infrastructure for near-real-time movement, valuation, and settlement of
              tokenized collateral, built on Chainlink&apos;s data standard and CRE.
              <br />
              <span className="font-semibold text-[#1a1a2e]">
                Attributed timelines (both shown): Q4 2026 production target AND H1 2027 go-live.
              </span>
            </li>
            <li>
              <strong>Fulcrum:</strong> CRE + CCIP + Data Streams; mirror-asset + financing request
              contract. Worked example: a cash-lending transaction with tokenized Microsoft stock as
              collateral. BlackRock&apos;s <strong>BUIDL</strong> (launched March 2024, ~8
              blockchains expanding toward 12, &gt; $2.5B AUM; $100M 24/7 atomic-swap liquidity
              facility, $50M seed) is the live collateral-leg example.
            </li>
            <li>
              <strong>CCIP 2.0 interoperability:</strong> DTCC&apos;s interoperability layer
              (Ethereum and Solana; DTCC chose interoperability over building its own L1).
            </li>
            <li>
              <strong>Two oracle functions for collateral:</strong> (1) real-time valuation and (2)
              eligibility on-chain.
            </li>
            <li>
              <strong>Collateral &amp; repo economics (observed signal):</strong>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                <li>DTCC holds ~$115T and settles $20T/day</li>
                <li>$30T placed on-chain</li>
                <li>$114T in corporate assets is the untapped collateral source</li>
                <li>Tokenized repo can save 20–30% of balance-sheet capacity</li>
                <li>
                  Focus: collateral mobility (movement, valuation, eligibility, repo) — not token
                  issuance (&ldquo;Selling collateral mobility rather than the token.&rdquo;)
                </li>
              </ul>
            </li>
            <li>
              <strong>Open problem — gross-vs-net settlement:</strong> Blockchain settles gross;
              DTCC settles net (it nets down 98% of the trades it sees). This is an{' '}
              <strong>open problem</strong>, not a solved one. The tracker treats settlement as a
              risk dimension.
            </li>
            <li>
              <strong>NOT STATED:</strong> per-feed heartbeat/deviation thresholds, PoR numeric
              parameters, CCIP lane/fees, and ACE rule values.
            </li>
          </ul>
        </div>
      ),
    },
    {
      id: 'polymarket-source',
      title: '3. Polymarket data source (corrected)',
      content: (
        <ul className="m-0 list-disc space-y-2 pl-5 text-base leading-relaxed">
          <li>
            <strong>Read path:</strong> Official unified Python SDK (
            <code className="muse-code-inline">Polymarket/py-sdk</code>,{' '}
            <code className="muse-code-inline">pip install polymarket-client</code>), read-only via{' '}
            <code className="muse-code-inline">PublicClient</code>.
          </li>
          <li>
            <strong>Do NOT use archived SDK:</strong> Do NOT use{' '}
            <code className="muse-code-inline">Polymarket/py-clob-client</code> — it is archived and
            its README states it is &ldquo;no longer functional and should not be used for new or
            existing integrations.&rdquo;
          </li>
          <li>
            <strong>Method-name honesty:</strong> Exact public-data methods needed for order book /
            midpoint / price in <code className="muse-code-inline">py-sdk</code> are not yet
            verified from the SDK source; unverified method names are intentionally omitted.
          </li>
          <li>
            <strong>Autonomous trading off-limits:</strong>{' '}
            <code className="muse-code-inline">Polymarket/agents</code> is off-limits. The tracker
            observes; it does not trade.
          </li>
        </ul>
      ),
    },
    {
      id: 'governance-fit',
      title: '4. Governance fit',
      content: (
        <div className="space-y-2 text-base leading-relaxed">
          <p className="m-0">
            Oracle data is a market signal (
            <code className="muse-code-inline">SENTIMENT_ONLY</code>) unless it is a verified
            attestation (Proof of Reserve / DTCC same-CUSIP entitlement). A 24/7 reference price is
            a pricing input for risk management; the DTCC digital twin carries legal entitlements.
            The two are different kinds of evidence and must not be conflated.
          </p>
          <p className="m-0">
            All oracle parameters are <code className="muse-code-inline">SOURCE_REPORTED</code> from
            Link:NYC (Oct 29, 2026) and the Asset Manager&apos;s Playbook panel. Nothing is{' '}
            <code className="muse-code-inline">VERIFIED_FACT</code> until the Human Supervisor signs
            off at Gate E3.
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">Market / Sentiment</h1>

      <p className="m-0 text-base">
        Market-sentiment envelopes are crowd-sentiment snapshots — never event evidence.{' '}
        <span className="inline-block rounded border border-[#1a1a2e] bg-[#eef2f8] px-1.5 py-0.5 text-xs font-bold text-[#1a1a2e]">
          SENTIMENT_ONLY
        </span>
        , <code className="muse-code-inline">graph_mutation_authorized</code> is{' '}
        <strong>false</strong>, <code className="muse-code-inline">human_review_required</code> is{' '}
        <strong>true</strong>, <code className="muse-code-inline">confidence_weight</code> is{' '}
        <strong>0.0</strong>.
      </p>

      {/* Example Envelope */}
      <section className="muse-card space-y-2.5">
        <p
          className={`m-0 font-bold ${
            exampleValidation.valid ? 'text-[#0a6e0a]' : 'text-[#b00020]'
          }`}
        >
          {exampleValidation.valid ? 'Example envelope valid.' : 'Example envelope invalid.'}
        </p>
        <p className="m-0 text-sm text-[#444]">{exampleValidation.note}</p>
        <pre className="muse-pre m-0" tabIndex={0}>
          <code>{examplePretty}</code>
        </pre>
      </section>

      {/* Validate an Envelope Form (read-only validation + PC-001 fail-closed) */}
      <section className="muse-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="muse-h2 m-0">Validate an envelope</h2>
          <button
            type="button"
            onClick={() => {
              setInputJson(examplePretty);
              setValidationResult(null);
            }}
            className="min-h-[44px] rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#0f4c81]"
          >
            Load example JSON
          </button>
        </div>

        <p className="m-0 text-sm text-[#444]">
          Validation only against <code className="muse-code-inline">06_market_sentiment_envelope.json</code>{' '}
          with PC-001 fail-closed enforcement. Does not publish, trade, or write to the graph.
        </p>

        <form onSubmit={handleValidate} className="space-y-3">
          <div>
            <label htmlFor="envelope-textarea" className="mb-1 block text-sm font-bold text-[#1a1a2e]">
              Envelope JSON
            </label>
            <textarea
              id="envelope-textarea"
              rows={9}
              value={inputJson}
              onChange={(e) => setInputJson(e.target.value)}
              placeholder='{"market_id": "EXAMPLE-MARKET-002", ...}'
              className="w-full rounded-[6px] border border-[#ccc] bg-white p-3 font-mono text-base text-[#1a1a1a]"
            />
          </div>

          <button
            type="submit"
            className="min-h-[44px] w-full rounded-[6px] bg-[#1a1a2e] px-4 py-2.5 text-base font-semibold text-[#fdfdf8]"
          >
            Validate envelope
          </button>
        </form>

        {validationResult && (
          <div
            role="status"
            className={`rounded-[6px] border p-3 ${
              validationResult.valid
                ? 'border-[#0a6e0a] bg-[#eaf7ea] text-[#0a4f0a]'
                : 'border-[#b00020] bg-[#fdecec] text-[#7a0016]'
            }`}
          >
            <p className="m-0 font-bold">
              {validationResult.valid ? 'Envelope valid.' : 'Envelope invalid.'}
            </p>
            {validationResult.triggers.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold">Interdiction trigger(s):</span>
                {validationResult.triggers.map((t) => (
                  <code
                    key={t}
                    className="rounded bg-[#b00020] px-1.5 py-0.5 font-mono text-xs text-white"
                  >
                    {t}
                  </code>
                ))}
              </div>
            )}
            {validationResult.errors.length > 0 && (
              <ul className="mt-2 mb-0 list-disc space-y-1 pl-5 text-sm">
                {validationResult.errors.map((err, idx) => (
                  <li key={idx} className="break-words">
                    {err}
                  </li>
                ))}
              </ul>
            )}
            <p className="m-0 mt-2 text-xs">{validationResult.note}</p>
          </div>
        )}
      </section>

      {/* DeFi Tracker Section (§4.3) */}
      <section className="space-y-3 pt-2" aria-labelledby="defi-tracker-heading">
        <div className="muse-card border-[#1a1a2e] bg-[#f8f9fc]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="defi-tracker-heading" className="muse-h2 m-0">
              DeFi Tracker — Chainlink &amp; DTCC (§9 / §9.8)
            </h2>
            <span className="rounded border border-[#0a6e0a] bg-[#eaf7ea] px-2 py-0.5 text-xs font-bold text-[#0a6e0a]">
              LIVE @ 15483396
            </span>
          </div>
          <p className="m-0 mt-1.5 text-sm text-[#333]">
            Observation only (<code className="muse-code-inline">TOOL-MKT-01</code>,{' '}
            <code className="muse-code-inline">SENTIMENT_ONLY</code>). Does not trade, hold keys, or
            place orders. Authority:{' '}
            <code className="muse-code-inline">skills/defi-tracker/SKILL.md</code> (25,172 bytes).
          </p>
          <a
            href="/library/doc?id=app:skills/defi-tracker/SKILL.md"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/library/doc?id=app:skills/defi-tracker/SKILL.md');
            }}
            className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-between rounded-[6px] bg-[#1a1a2e] px-3.5 text-sm font-semibold text-[#9ecbff] no-underline sm:w-auto sm:gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              Read full skills/defi-tracker/SKILL.md in Library
            </span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>

        {/* 4 Collapsible Cards — First Open by Default, Others Collapsed (§4.3) */}
        <div className="space-y-2.5">
          {defiSections.map((sec) => {
            const isOpen = Boolean(openDefi[sec.id]);
            return (
              <div key={sec.id} className="muse-card">
                <button
                  type="button"
                  onClick={() => toggleDefi(sec.id)}
                  aria-expanded={isOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#1a1a2e]">{sec.title}</span>
                    {sec.badge && (
                      <span className="rounded border border-[#0a6e0a] bg-[#eaf7ea] px-1.5 py-0.5 text-[11px] font-bold text-[#0a6e0a]">
                        {sec.badge}
                      </span>
                    )}
                  </div>
                  {isOpen ? (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
                  )}
                </button>

                {isOpen && (
                  <div className="mt-3 border-t border-[#ddd] pt-3">{sec.content}</div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
