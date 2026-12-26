import { APP_REPO, LIBRARY_REPO } from './appData';

export type DocRepoId = 'app' | 'library';

export type AppDocGroup =
  | 'Start here'
  | 'Specs & renderings'
  | 'Papers'
  | 'Docs'
  | 'Governance'
  | 'Skills'
  | 'Wiki & roadmap'
  | 'Archive';

export interface LibraryDocEntry {
  id: string;
  repo: DocRepoId;
  repoFullName: string;
  commitSha: string;
  shortSha: string;
  path: string;
  title: string;
  bytes?: number;
  lines?: number;
  group: string;
  date?: string;
  year?: string;
  yearMonth?: string;
  sourceId?: string;
  sourceLocator?: string;
  retrievalTimestamp?: string;
  url?: string;
  pinnedStartHere?: boolean;
  isArchiveOnly?: boolean;
  isAgentsConstitution?: boolean;
  isLiveDefiSkill?: boolean;
  summary?: string;
}

export interface LibraryPostIndexRaw {
  title: string;
  date: string;
  url: string;
  source_id: string;
  source_locator: string;
  path: string;
  retrieval_timestamp: string;
}

/**
 * All 21 markdown files from museintelligence-app (exact inventory match).
 * Pinned to commit 1548339638ef88b1cb6ad501dc661d4d936587a9 (includes live §9.8 DeFi skill at 25,172 bytes).
 */
export const APP_REPO_DOCS: LibraryDocEntry[] = [
  // Start here (pinned first, in exact order: README.md then AGENTS.md)
  {
    id: 'app:README.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'README.md',
    title: 'README.md — MuseIntelligence Entry Point & Overview',
    bytes: 10172,
    lines: 215,
    group: 'Start here',
    pinnedStartHere: true,
    summary: 'Primary entry point and architectural overview of the MuseIntelligence ICD203 workspace.',
  },
  {
    id: 'app:AGENTS.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'AGENTS.md',
    title: 'AGENTS.md — MuseIntelligence Constitution (Tier 2 Governance)',
    bytes: 207745,
    lines: 838,
    group: 'Start here',
    pinnedStartHere: true,
    isAgentsConstitution: true,
    summary: 'Tier 2 governance constitution (838 lines) with TOC, collapsible sections, search, and paginated §15 580-row source index.',
  },

  // Specs & renderings (3)
  {
    id: 'app:data/renderings/museintelligence-icd203-gemini-spec.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'data/renderings/museintelligence-icd203-gemini-spec.md',
    title: 'MuseIntelligence ICD203 Gemini App Specification',
    bytes: 15200,
    group: 'Specs & renderings',
  },
  {
    id: 'app:data/renderings/museintelligence-icd203-gemini.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'data/renderings/museintelligence-icd203-gemini.md',
    title: 'MuseIntelligence ICD203 Canonical Rendering',
    bytes: 2965,
    group: 'Specs & renderings',
  },
  {
    id: 'app:agents.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'agents.md',
    title: 'agents.md — Five-Agent Runtime Specification',
    bytes: 53962,
    group: 'Specs & renderings',
  },

  // Papers (3)
  {
    id: 'app:docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md',
    title: 'AEQUITAS Rulechain Interdiction Gate (arXiv Paper)',
    bytes: 35648,
    group: 'Papers',
  },
  {
    id: 'app:docs/crypto-policy-tracker-arxiv-paper.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/crypto-policy-tracker-arxiv-paper.md',
    title: 'Crypto Policy Tracker (arXiv Paper)',
    bytes: 35753,
    group: 'Papers',
  },
  {
    id: 'app:docs/langchain_deep_agents_subagents.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/langchain_deep_agents_subagents.md',
    title: 'LangChain Deep Agents & Subagent Orchestration',
    bytes: 35868,
    group: 'Papers',
  },

  // Docs (6)
  {
    id: 'app:docs/neo4j-migration.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/neo4j-migration.md',
    title: 'Neo4j Migration Specification',
    bytes: 13765,
    group: 'Docs',
  },
  {
    id: 'app:docs/blog-ontology.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/blog-ontology.md',
    title: 'Blog Ontology Specification',
    bytes: 18804,
    group: 'Docs',
  },
  {
    id: 'app:docs/neo4j-agents-md-section17.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/neo4j-agents-md-section17.md',
    title: 'Neo4j AGENTS.md Section 17 Reference',
    bytes: 2158,
    group: 'Docs',
  },
  {
    id: 'app:docs/governance-reconciliation.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/governance-reconciliation.md',
    title: 'Governance Reconciliation',
    bytes: 12949,
    group: 'Docs',
  },
  {
    id: 'app:docs/deepagents-acceptance-report.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/deepagents-acceptance-report.md',
    title: 'DeepAgents Acceptance Report',
    bytes: 10348,
    group: 'Docs',
  },
  {
    id: 'app:docs/repository-mcp-map-gemini-review.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/repository-mcp-map-gemini-review.md',
    title: 'Repository MCP Map — Review',
    bytes: 6568,
    group: 'Docs',
  },

  // Governance (2)
  {
    id: 'app:governance/PC-001-amendment.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'governance/PC-001-amendment.md',
    title: 'PC-001 Amendment (Fail-Closed Prohibited Causal Predicates)',
    bytes: 8942,
    group: 'Governance',
  },
  {
    id: 'app:governance/policy_conflict_register.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'governance/policy_conflict_register.md',
    title: 'Policy Conflict Register',
    bytes: 15742,
    group: 'Governance',
  },

  // Skills (1)
  {
    id: 'app:skills/defi-tracker/SKILL.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'skills/defi-tracker/SKILL.md',
    title: 'DeFi Tracker Skill (§9 Chainlink Oracle Eye + §9.8 Chainlink & DTCC — LIVE)',
    bytes: 25172,
    group: 'Skills',
    isLiveDefiSkill: true,
    summary: 'Live at commit 15483396 (25,172 bytes, SHA b4be4806…), including §9.8 Chainlink + DTCC.',
  },

  // Wiki & roadmap (3)
  {
    id: 'app:wiki/index.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'wiki/index.md',
    title: 'Wiki Index',
    bytes: 29616,
    group: 'Wiki & roadmap',
  },
  {
    id: 'app:ROADMAP.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'ROADMAP.md',
    title: 'ROADMAP.md — Project Roadmap',
    bytes: 4224,
    group: 'Wiki & roadmap',
  },
  {
    id: 'app:quarantine.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'quarantine.md',
    title: 'quarantine.md — Quarantine Ledger',
    bytes: 966,
    group: 'Wiki & roadmap',
  },

  // Verbatim blog archive (1 — listed, not rendered as a single giant page per §2.10 & §4.5)
  {
    id: 'app:docs/wordpress-posts.md',
    repo: 'app',
    repoFullName: APP_REPO.fullName,
    commitSha: APP_REPO.commitSha,
    shortSha: APP_REPO.shortSha,
    path: 'docs/wordpress-posts.md',
    title: 'docs/wordpress-posts.md — Verbatim Blog Archive (13.69 MB)',
    bytes: 13689381,
    group: 'Archive',
    isArchiveOnly: true,
    summary: 'Listed for inventory completeness (13,689,381 bytes). Not rendered as one page; read the 580 individual blog post files in the Library repo below.',
  },
];

/**
 * 4 non-post markdown documents in museintelligence-library @ e274753.
 */
export const LIBRARY_NON_POST_DOCS: LibraryDocEntry[] = [
  {
    id: 'library:AGENTS.md',
    repo: 'library',
    repoFullName: LIBRARY_REPO.fullName,
    commitSha: LIBRARY_REPO.commitSha,
    shortSha: LIBRARY_REPO.shortSha,
    path: 'AGENTS.md',
    title: 'Library AGENTS.md',
    bytes: 24508,
    group: 'Library governance & docs',
  },
  {
    id: 'library:README.md',
    repo: 'library',
    repoFullName: LIBRARY_REPO.fullName,
    commitSha: LIBRARY_REPO.commitSha,
    shortSha: LIBRARY_REPO.shortSha,
    path: 'README.md',
    title: 'Library README.md',
    bytes: 4454,
    group: 'Library governance & docs',
  },
  {
    id: 'library:MODEL_CONTEXT_PROTOCOL.md',
    repo: 'library',
    repoFullName: LIBRARY_REPO.fullName,
    commitSha: LIBRARY_REPO.commitSha,
    shortSha: LIBRARY_REPO.shortSha,
    path: 'MODEL_CONTEXT_PROTOCOL.md',
    title: 'MODEL_CONTEXT_PROTOCOL.md',
    bytes: 12364,
    group: 'Library governance & docs',
  },
  {
    id: 'library:COLLABORATION.md',
    repo: 'library',
    repoFullName: LIBRARY_REPO.fullName,
    commitSha: LIBRARY_REPO.commitSha,
    shortSha: LIBRARY_REPO.shortSha,
    path: 'COLLABORATION.md',
    title: 'COLLABORATION.md',
    bytes: 8806,
    group: 'Library governance & docs',
  },
];

export function buildRawGitHubUrl(doc: Pick<LibraryDocEntry, 'repoFullName' | 'commitSha' | 'path'>): string {
  const encodedPath = doc.path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://raw.githubusercontent.com/${doc.repoFullName}/${doc.commitSha}/${encodedPath}`;
}

export function buildPinnedGitHubViewUrl(doc: Pick<LibraryDocEntry, 'repoFullName' | 'commitSha' | 'path'>): string {
  const encodedPath = doc.path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `https://github.com/${doc.repoFullName}/blob/${doc.commitSha}/${encodedPath}`;
}

export function convertRawIndexToDocs(rawPosts: LibraryPostIndexRaw[]): LibraryDocEntry[] {
  return rawPosts.map((post) => {
    const datePart = (post.date || '').slice(0, 10);
    const year = datePart.slice(0, 4) || 'Unknown';
    const yearMonth = datePart.slice(0, 7) || 'Unknown';
    return {
      id: `library:${post.path}`,
      repo: 'library',
      repoFullName: LIBRARY_REPO.fullName,
      commitSha: LIBRARY_REPO.commitSha,
      shortSha: LIBRARY_REPO.shortSha,
      path: post.path,
      title: post.title || post.path,
      group: 'Blog posts',
      date: datePart,
      year,
      yearMonth,
      sourceId: post.source_id,
      sourceLocator: post.source_locator,
      retrievalTimestamp: post.retrieval_timestamp,
      url: post.url,
    };
  });
}

let cachedBlogPosts: LibraryDocEntry[] | null = null;

export async function loadLibraryBlogPosts(): Promise<LibraryDocEntry[]> {
  if (cachedBlogPosts) return cachedBlogPosts;
  const response = await fetch('/data/library-index.json');
  if (!response.ok) {
    throw new Error(`Failed to load library index (${response.status})`);
  }
  const raw = (await response.json()) as LibraryPostIndexRaw[];
  cachedBlogPosts = convertRawIndexToDocs(raw);
  return cachedBlogPosts;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
