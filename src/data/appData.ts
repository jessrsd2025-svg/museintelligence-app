export const APP_REPO = {
  owner: 'jessrsd2025-svg',
  name: 'museintelligence-app',
  fullName: 'jessrsd2025-svg/museintelligence-app',
  commitSha: '1548339638ef88b1cb6ad501dc661d4d936587a9',
  shortSha: '15483396',
  commitTimestamp: '2026-12-01T18:14:27Z',
  markdownCount: 21,
  totalBytes: 14235948,
} as const;

export const LIBRARY_REPO = {
  owner: 'jessrsd2025-svg',
  name: 'museintelligence-library',
  fullName: 'jessrsd2025-svg/museintelligence-library',
  commitSha: 'e274753ccc97520ed345a4b03789d8a667dc14d4',
  shortSha: 'e274753',
  retrievalTimestamp: '2026-11-27T16:42:05Z',
  markdownCount: 584,
  postCount: 580,
  nonPostCount: 4,
  totalBytes: 13599258,
} as const;

export const COMBINED_MARKDOWN_COUNT = APP_REPO.markdownCount + LIBRARY_REPO.markdownCount; // 605
export const COMBINED_MARKDOWN_BYTES = APP_REPO.totalBytes + LIBRARY_REPO.totalBytes; // 27,835,206

export const EPISTEMIC_FOOTER =
  'All claims are SOURCE_REPORTED until a human reviews the source. Nothing here assigns VERIFIED_FACT.';

export const MODEL_STATUS_TEXT =
  "Unavailable — model commit SHA is not pinned: the configuration holds the placeholder 'to be pinned at build time'. Resolve and pin the SHA at build time via the TOOL-GH-01 flow (pin_commit_sha / verify_ref) before the model can load.";

export const GOVERNANCE_PRECEDENCE = [
  'Human-Approved Policy',
  'AGENTS.md',
  'AEQUITAS Gate',
  'Task Contract',
  'CHAIN.md Dispatch',
  'Model Preference',
] as const;

export const REASONING_MODES = ['Spatial', 'Convergent'] as const;

export interface RegisteredSource {
  source_id: string;
  source_locator: string;
  retrieval_timestamp: string;
  kind: string;
  human_reviewed: boolean;
  sha256: string;
}

export const REGISTERED_SOURCES: RegisteredSource[] = [
  {
    source_id: 'SRC-GEMINI-ICD203-2026-11-23',
    source_locator: 'https://share.gemini.google/gPK7Vf1HHMx6',
    retrieval_timestamp: '2026-11-23T00:00:00Z',
    kind: 'conversation',
    human_reviewed: false,
    sha256: '',
  },
  {
    source_id: 'SRC-ICD203-RENDERING-2026-11-23',
    source_locator: 'notes/muse-intelligence-icd203-renderings.md',
    retrieval_timestamp: '2026-11-23T00:00:00Z',
    kind: 'document',
    human_reviewed: false,
    sha256: 'b5f1efb7cbcd8ea11e7ae07f53a3b30b96a69cfa492a7ebd7520ef2be9b48563',
  },
];

export const STORED_FILES = ['.gitkeep'] as const;

export interface BuiltRendering {
  name: string;
  repoPath: string;
  bytes: number;
  description: string;
}

export const BUILT_RENDERINGS: BuiltRendering[] = [
  {
    name: 'museintelligence-icd203-gemini-spec.md',
    repoPath: 'data/renderings/museintelligence-icd203-gemini-spec.md',
    bytes: 15200,
    description: 'MuseIntelligence ICD203 Gemini app creation specification in Renderings.md canonical format.',
  },
  {
    name: 'museintelligence-icd203-gemini.md',
    repoPath: 'data/renderings/museintelligence-icd203-gemini.md',
    bytes: 2965,
    description: 'MuseIntelligence ICD203 canonical rendering with anchors, entity/link indexes, and rendering notes.',
  },
];

export interface QuarantinedClaim {
  claim_id: string;
  text: string;
  epistemic_state: string;
  confidence: string;
  reason: string;
  temporal_reference: string;
  source_id: string;
  source_locator: string;
  retrieval_timestamp: string;
  notes?: string;
}

export const QUARANTINED_CLAIMS: QuarantinedClaim[] = [
  {
    claim_id: 'CLAIM-RUBYGEMS-AI-SWARM-2026',
    text: 'Autonomous agents uploaded 2,000 malicious packages, bypassed email verification, probed CDN caching, and achieved RCE via RubyDoc.',
    epistemic_state: 'QUARANTINED',
    confidence: 'SOURCE_REPORTED',
    reason:
      'Non-evidentiary narrative quarantined: speculative involvement claims and breach assertions are not source evidence. The verified grounding is kept separate: automated agent scripts interacted with the RubyGems platform, bypassed email verification with disposable accounts, manipulated RubyDoc pipelines, and probed CDN caching headers.',
    temporal_reference: 'May 2026',
    source_id: 'SRC-YOUTUBE-TRANSCRIPT',
    source_locator: 'YouTube transcript – Emma Explains AI',
    retrieval_timestamp: '2026-09-20T11:57:00Z',
    notes: 'Source printed retrieval time as 2026-09-20T06:57:00-05:00; normalized to UTC 2026-09-20T11:57:00Z.',
  },
];

export type GateStatus = 'PASS' | 'FAIL' | 'MANUAL';

export interface GateRecord {
  gate: string;
  name: string;
  status: GateStatus;
  note: string;
  findingCount: number;
  findings: string[];
}

export const GATE_RUN_TIMESTAMP = '2026-12-01T18:14:27Z';

export const GATE_RUN_SUMMARY = {
  passed: 11,
  failed: 6,
  manual: 1,
  total: 18,
  exitCode: 1,
  summaryLine: '11 passed, 6 failed, 1 manual — 18 gates total (exit 1)',
  archiveNote:
    'The 6 failures are findings inside docs/wordpress-posts.md (the verbatim blog archive). The repo\'s own linter run with --exclude docs gives 17 passed / 0 failed / 1 manual (D2).',
} as const;

export const EIGHTEEN_GATES: GateRecord[] = [
  {
    gate: 'A1',
    name: 'Immutable Identifiers',
    status: 'PASS',
    note: '5 source object(s) checked; 5 unique source_id(s).',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'A2',
    name: 'Deterministic Canonicalization (RFC 8785)',
    status: 'PASS',
    note: '4 JSON file(s) checked for duplicate keys and canonical stability.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'A3',
    name: 'Pinned Dependencies',
    status: 'FAIL',
    note: '69 text file(s) scanned for floating repository or model references. All 7 findings are in the verbatim blog archive.',
    findingCount: 7,
    findings: [
      'docs/wordpress-posts.md:656 — floating branch reference in verbatim blog archive (2 occurrences; pin to commit SHA)',
      'docs/wordpress-posts.md:1977 — floating branch reference in verbatim blog archive (pin to commit SHA)',
      'docs/wordpress-posts.md:48420 — floating branch reference in verbatim blog archive (pin to commit SHA)',
      'docs/wordpress-posts.md:144159 — floating branch reference in verbatim blog archive (3 occurrences; pin to commit SHA)',
    ],
  },
  {
    gate: 'A4',
    name: 'Source Decomposition',
    status: 'PASS',
    note: '22 JSON object(s) checked; heuristic only — a PASS means no merged node of the checkable shape was found.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'B1',
    name: 'No Silent Upgrades',
    status: 'FAIL',
    note: 'All 3 findings are historical text passages inside docs/wordpress-posts.md, not executable app code.',
    findingCount: 3,
    findings: [
      'docs/wordpress-posts.md:36831 — epistemic-transition phrasing matched in verbatim blog archive',
      'docs/wordpress-posts.md:50300 — epistemic-transition phrasing matched in verbatim blog archive',
      'docs/wordpress-posts.md:50584 — epistemic-transition phrasing matched in verbatim blog archive',
    ],
  },
  {
    gate: 'B2',
    name: 'Market & Oracle Containment',
    status: 'PASS',
    note: '2 market envelope(s) checked against SENTIMENT_ONLY containment invariants.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'B3',
    name: 'OCR & Schema Hygiene',
    status: 'FAIL',
    note: '58 historical OCR spelling artifacts found inside docs/wordpress-posts.md (verbatim blog archive).',
    findingCount: 58,
    findings: [
      'docs/wordpress-posts.md:24511 — OCR-corrupted token in verbatim blog archive',
      'docs/wordpress-posts.md:24733, 24734, 24735 — OCR-corrupted tokens in verbatim blog archive',
      'docs/wordpress-posts.md:25856–25860 — OCR-corrupted tokens in verbatim blog archive (5 occurrences)',
      'docs/wordpress-posts.md:33595, 33812, 33854, 33928, 34120, 34194 — additional occurrences (58 total across archive)',
    ],
  },
  {
    gate: 'B4',
    name: 'Summary Isolation',
    status: 'FAIL',
    note: '25 generated-summary passages without inline GENERATED_ANALYSIS tag inside docs/wordpress-posts.md.',
    findingCount: 25,
    findings: [
      'docs/wordpress-posts.md:7445 — unlabeled summary passage in verbatim blog archive',
      'docs/wordpress-posts.md:12626 — unlabeled summary passage in verbatim blog archive (2 occurrences)',
      'docs/wordpress-posts.md:13222, 18375, 21117, 26394, 30393 — unlabeled summary passages in archive',
      'docs/wordpress-posts.md:36965, 40477, 40490, 42284–43155 — additional occurrences (25 total across archive)',
    ],
  },
  {
    gate: 'C1',
    name: 'Zero Autonomous Mutations',
    status: 'FAIL',
    note: '4 historical JSON/prose snippets inside docs/wordpress-posts.md mention mutation-enabled flag; zero findings in app code.',
    findingCount: 4,
    findings: [
      'docs/wordpress-posts.md:8550 — mutation-authorization snippet in verbatim blog archive',
      'docs/wordpress-posts.md:14327 — mutation-authorization snippet in verbatim blog archive',
      'docs/wordpress-posts.md:27499 — mutation-authorization snippet in verbatim blog archive',
      'docs/wordpress-posts.md:29894 — mutation-authorization snippet in verbatim blog archive',
    ],
  },
  {
    gate: 'C2',
    name: 'Non-Causal Edges Only',
    status: 'FAIL',
    note: '19 legacy Cypher examples inside docs/wordpress-posts.md use prohibited PC-001 causal predicates; zero findings in app code.',
    findingCount: 19,
    findings: [
      'docs/wordpress-posts.md:9605, 9611 — legacy causal edge example in verbatim blog archive',
      'docs/wordpress-posts.md:15382, 15388 — legacy causal edge example in verbatim blog archive',
      'docs/wordpress-posts.md:19309, 20532, 28554, 28560 — legacy causal edge examples in verbatim blog archive',
      'docs/wordpress-posts.md:101488, 110508, 110980, 116598–118626 — additional occurrences (19 total across archive)',
    ],
  },
  {
    gate: 'C3',
    name: 'Spatial Non-Navigability',
    status: 'PASS',
    note: '0 GeoJSON file(s) checked.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'C4',
    name: 'Visual Grammar Alignment',
    status: 'PASS',
    note: 'Heuristic only — solid-marker occurrences co-occur with a human-review marker.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'D1',
    name: 'No Skill Smells',
    status: 'PASS',
    note: '1 SKILL.md file(s) checked (skills/defi-tracker/SKILL.md); heuristic only.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'D2',
    name: 'Context vs. Authorization Separation',
    status: 'MANUAL',
    note: 'MANUAL by design (Human Supervisor adjudication): confirm no skill/MCP context is used as an authorization token (e.g. a token, credential, or approval read from loaded context).',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'D3',
    name: 'Air-Gap & Telemetry Safety',
    status: 'PASS',
    note: '34 Python file(s) scanned; heuristic only — a PASS means no outbound call site of the checkable shape.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'E1',
    name: 'Deterministic Routing',
    status: 'PASS',
    note: 'No incomplete-provenance payload found, so routing was not exercised.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'E2',
    name: 'Audit Trail Completeness',
    status: 'PASS',
    note: 'Quarantine audit records verified.',
    findingCount: 0,
    findings: [],
  },
  {
    gate: 'E3',
    name: 'Human Sign-Off',
    status: 'PASS',
    note: 'Signed review record found in agents/registry.yaml — signature presence only; E3 is a manual gate in principle and requires Human Supervisor sign-off before any promotion.',
    findingCount: 0,
    findings: [],
  },
];

export const EXAMPLE_MARKET_ENVELOPE = {
  confidence_weight: 0.0,
  epistemic_tag: 'SENTIMENT_ONLY',
  graph_mutation_authorized: false,
  human_review_required: true,
  implied_probability_float: 0.62,
  liquidity_depth_usd: 125000.0,
  market_id: 'EXAMPLE-MARKET-002',
  provider_locator: 'https://example.invalid/markets/EXAMPLE-MARKET-002',
  retrieval_timestamp: '2026-11-25T12:00:00Z',
  snapshot_timestamp_utc: '2026-11-25T12:00:00Z',
  source_id: 'SRC-EXAMPLE-MKT-002',
  source_locator: 'https://example.invalid/markets/EXAMPLE-MARKET-002',
  tool_id: 'TOOL-MKT-01',
} as const;
