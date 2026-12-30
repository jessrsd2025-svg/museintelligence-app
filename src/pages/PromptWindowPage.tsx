import { readVenusPassage } from '../utils/venusPassage';
import { VeritasPromptEngine, type Landing } from '../components/VeritasPromptEngine';
import { DocumentsPage } from './DocumentsPage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  FilePlus2,
  HardDrive,
  Package,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { COMBINED_MARKDOWN_COUNT, QuarantinedClaim } from '../data/appData';
import {
  APP_REPO_DOCS,
  LIBRARY_NON_POST_DOCS,
  LibraryDocEntry,
  loadLibraryBlogPosts,
} from '../data/libraryCatalog';
import {
  formatStagedBytes,
  getStagedFiles,
  STAGED_LOCAL_LABEL,
  StagedFileRecord,
} from '../utils/stagedFiles';
import {
  ALLOWED_MODELS_BY_PROVIDER,
  CANONICAL_PROVENANCE_LABEL,
  DEFAULT_MODEL_BY_PROVIDER,
  GENERATED_OUTPUT_LABEL,
  MAX_PROMPT_CHARS,
  PromptProvider,
  retrieveCombinedContext,
  sanitizePromptDispatchInputs,
  scanPromptDispatchPC001,
} from '../utils/promptRetrieval';
import {
  clearCoordinationEntries,
  CoordinationLedgerEntry,
  DigitalTwinPreflightResult,
  getCoordinationEntries,
  recordCoordinationEntry,
  runDigitalTwinPreflightShadow,
  VERITAS_NATIVE_MCP_STATUS,
} from '../utils/coordinationRuntime';
import {
  McpZipPackagePlan,
  prepareMcpZipPackagePlan,
} from '../utils/step5PackageInterfaces';
import {
  generateStep5McpBundle,
  Step5GeneratedBundle,
} from '../utils/step5McpBundleGenerator';
import {
  clearDigitalTwinOrgStates,
  DIGITAL_TWIN_SCHEMA_VERSION,
  DigitalTwinPreflightReport,
  evaluateDigitalTwinWorkflow,
  getDigitalTwinOrgStates,
  PersistedDigitalTwinOrgState,
  saveDigitalTwinOrgState,
} from '../utils/digitalTwinWorkflow';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

import { EarthboundIdeas } from '../components/EarthboundIdeas';
import { Earthbound, Plate } from '../components/Earthbound';

interface PromptWindowPageProps {
  home?: boolean;
  plate?: Plate;
  landing?: Landing;
  onNavigate: (path: string) => void;
  onQuarantineSubmission?: (claim: QuarantinedClaim) => void;
  isOnline: boolean;
  initialQuery?: string | null;
}

interface ProviderReceipt {
  canonicalization?: string;
  dispatch_id: string;
  utc_timestamp: string;
  provider: PromptProvider;
  requested_model: string;
  model_id: string | null;
  http_status: number | null;
  request_id: string | null;
  response_id: string | null;
  finish_reason: string | null;
  usage_metadata: Record<string, number | null> | null;
  prompt_sha256: string;
  context_sha256: string;
  assembled_input_sha256: string;
  output_sha256: string;
  receipt_canonical_sha256?: string;
}

interface PromptDispatchSuccess {
  status: 'PASS';
  output_label: string;
  epistemic_tag: string;
  output_text: string;
  canonical_writes: number;
  verified_fact_stripped?: boolean;
  quarantine_events?: Array<{
    code: string;
    count: number;
    locations: string[];
    note: string;
  }>;
  receipt: ProviderReceipt;
  provenance: {
    canonical_refs: Array<{
      provenance_label: string;
      epistemic_tag: string;
      id: string;
      title: string;
      repoFullName: string;
      commitSha: string;
      path: string;
      sourceId: string | null;
    }>;
    staged_refs: Array<{
      provenance_label: string;
      epistemic_tag: string;
      id: string;
      source_id: string;
      source_locator: string;
      filename: string;
      sha256: string;
      stagedAt: string;
      bytes: number;
    }>;
  };
}

interface DispatchHoldError {
  http_status: number | null;
  reason_code: string;
  message: string;
  quarantined?: boolean;
  prohibited_predicates?: string[];
  dispatch_id?: string;
}

// Read server-issued ephemeral session token once into module memory and remove from DOM.
// Held strictly in JS module memory (never browser web storage).
let cachedPromptSessionToken: string | null = null;
function consumePromptSessionToken(): string {
  if (cachedPromptSessionToken !== null) {
    return cachedPromptSessionToken;
  }
  if (typeof document === 'undefined') {
    return '';
  }
  const meta = document.querySelector('meta[name="muse-prompt-session"]');
  const token = meta?.getAttribute('content')?.trim() || '';
  if (meta) {
    meta.remove();
  }
  cachedPromptSessionToken = token;
  return token;
}

export const PromptWindowPage: React.FC<PromptWindowPageProps> = ({
  onNavigate,
  onQuarantineSubmission,
  isOnline,
  home = false,
  landing,
  plate,
  initialQuery,
}) => {
  const [blogPosts, setBlogPosts] = useState<LibraryDocEntry[]>([]);
  const [stagedFiles, setStagedFiles] = useState<ReadonlyArray<Readonly<StagedFileRecord>>>([]);
  const [stagedLoading, setStagedLoading] = useState(true);
  const [stagedLoadError, setStagedLoadError] = useState<string | null>(null);
  const [selectedStagedIds, setSelectedStagedIds] = useState<Record<string, boolean>>({});

  const [provider, setProvider] = useState<PromptProvider>(plate ? 'openai' : 'gemini');
  const [model, setModel] = useState<string>(DEFAULT_MODEL_BY_PROVIDER[provider]);
  const [promptText, setPromptText] = useState('');
  const [retrievalQuery, setRetrievalQuery] = useState(() => (initialQuery || '').trim());
  const [includeCanonical, setIncludeCanonical] = useState(true);

  const fileDialog = useRef<HTMLDialogElement>(null);
  const [editingFiles, setEditingFiles] = useState(false);
  const dispatchInFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [holdError, setHoldError] = useState<DispatchHoldError | null>(null);
  const [stripNotice, setStripNotice] = useState<string | null>(null);
  const [result, setResult] = useState<PromptDispatchSuccess | null>(null);

  // Step 4 persistent coordination runtime (IndexedDB below boundary), preflight shadow, Step 5 interface plan
  const [coordinationEntries, setCoordinationEntries] = useState<
    ReadonlyArray<Readonly<CoordinationLedgerEntry>>
  >([]);
  const [preflightShadow, setPreflightShadow] = useState<DigitalTwinPreflightResult | null>(null);
  const [step5Plan, setStep5Plan] = useState<McpZipPackagePlan | null>(null);
  const [step5Bundle, setStep5Bundle] = useState<Step5GeneratedBundle | null>(null);
  const [includeJessrsdSvg, setIncludeJessrsdSvg] = useState(true);
  const [fixedSnapshotUtc, setFixedSnapshotUtc] = useState('2026-12-24T20:00:00.000Z');
  const [step4Error, setStep4Error] = useState<string | null>(null);

  // Step 7 Digital Twin Workflow Layer state (validate & recommend only, can_sign=false)
  const [orgId, setOrgId] = useState('museintelligence-customer-org');
  const [maxSnapshotAgeHours, setMaxSnapshotAgeHours] = useState(24);
  const [twinReport, setTwinReport] = useState<DigitalTwinPreflightReport | null>(null);
  const [savedOrgStates, setSavedOrgStates] = useState<
    ReadonlyArray<Readonly<PersistedDigitalTwinOrgState>>
  >([]);

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setRetrievalQuery(initialQuery.trim());
    }
  }, [initialQuery]);

  const refreshCoordination = useCallback(async () => {
    try {
      const entries = await getCoordinationEntries();
      setCoordinationEntries(entries);
    } catch {
      setCoordinationEntries([]);
    }
  }, []);

  const refreshOrgStates = useCallback(async () => {
    try {
      const states = await getDigitalTwinOrgStates();
      setSavedOrgStates(states);
    } catch {
      setSavedOrgStates([]);
    }
  }, []);

  const refreshStaged = useCallback(async () => {
    setStagedLoading(true);
    setStagedLoadError(null);
    try {
      const records = await getStagedFiles();
      setStagedFiles(records);
      setSelectedStagedIds((prev) => {
        const next: Record<string, boolean> = {};
        for (const rec of records) {
          next[rec.id] = prev[rec.id] ?? false;
        }
        return next;
      });
    } catch (err) {
      setStagedLoadError(
        err instanceof Error ? err.message : 'Unable to read IndexedDB staged files.'
      );
      setStagedFiles([]);
    } finally {
      setStagedLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStaged();
    void refreshCoordination();
    void refreshOrgStates();
    // Capture ephemeral token into JS memory on mount
    consumePromptSessionToken();
  }, [refreshStaged, refreshCoordination, refreshOrgStates]);

  useEffect(() => {
    let active = true;
    loadLibraryBlogPosts()
      .then((posts) => {
        if (active) setBlogPosts(posts);
      })
      .catch(() => {
        // Offline / index fallback — APP_REPO_DOCS + LIBRARY_NON_POST_DOCS remain available
      });
    return () => {
      active = false;
    };
  }, []);

  const allCanonicalDocs = useMemo(
    () => [...APP_REPO_DOCS, ...LIBRARY_NON_POST_DOCS, ...blogPosts],
    [blogPosts]
  );

  const selectedStagedIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const [id, checked] of Object.entries(selectedStagedIds)) {
      if (checked) set.add(id);
    }
    return set;
  }, [selectedStagedIds]);

  const effectiveQuery = retrievalQuery.trim() || promptText.trim();

  // Capture this local retrieval version when its inputs change, never on retry.
  // This clock describes the context assembled here, not the age of its sources.
  const combinedRetrieval = useMemo(
    () => ({
      ...retrieveCombinedContext({
        query: effectiveQuery,
        canonicalDocs: includeCanonical ? allCanonicalDocs : [],
        stagedFiles: stagedFiles.filter(file => selectedStagedIdSet.has(file.id)),
        selectedStagedIds: selectedStagedIdSet,
        maxCanonical: 5,
        maxStaged: 5,
      }),
      capturedUtc: new Date().toISOString(),
    }),
    [effectiveQuery, includeCanonical, allCanonicalDocs, stagedFiles, selectedStagedIdSet]
  );

  const handleProviderChange = (nextProvider: PromptProvider) => {
    setProvider(nextProvider);
    setModel(DEFAULT_MODEL_BY_PROVIDER[nextProvider]);
  };

  const recordQuarantine = useCallback(
    (reason: string, predicates: string[] | undefined) => {
      if (!onQuarantineSubmission) return;
      const nowIso = new Date().toISOString();
      onQuarantineSubmission({
        claim_id: `CLAIM-PROMPT-${Date.now().toString(36).toUpperCase()}`,
        text: `Prompt Window dispatch refused fail-closed (${(predicates || []).join(', ') || 'PC-001'}): ${reason}`,
        epistemic_state: 'QUARANTINED',
        confidence: 'GENERATED_ANALYSIS',
        reason,
        temporal_reference: nowIso.slice(0, 10),
        source_id: 'PROMPT-WINDOW-PC001-GATE',
        source_locator: 'app://prompt-window',
        retrieval_timestamp: nowIso,
        notes: 'PC-001 fail-closed pre-dispatch gate aborted request before provider call. Zero canonical writes.',
      });
    },
    [onQuarantineSubmission]
  );

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey ||
        e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    e.preventDefault();
    if (!e.repeat && !dispatchInFlight.current && isOnline) {
      e.currentTarget.form?.requestSubmit();
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || dispatchInFlight.current) return;
    // Lock before the first asynchronous preflight, including same-tick submits.
    dispatchInFlight.current = true;
    setSubmitting(true);
    try {
      await dispatchPrompt();
    } catch {
      setHoldError({
        http_status: null,
        reason_code: 'PREFLIGHT_ERROR',
        message: 'Prompt preflight failed. Dispatch held.',
      });
    } finally {
      dispatchInFlight.current = false;
      setSubmitting(false);
    }
  };

  const dispatchPrompt = async () => {
    if (stagedLoading || stagedLoadError || editingFiles) {
      setHoldError({ http_status: null, reason_code: 'CONTEXT_UNAVAILABLE',
        message: 'Local attachments are unavailable. Refresh attachments before sending.' });
      return;
    }
    if (selectedStagedIdSet.size > 5) {
      setHoldError({ http_status: null, reason_code: 'ATTACHMENT_LIMIT',
        message: 'Select at most five attachments before sending.' });
      return;
    }
    const cleanedPrompt = promptText.trim();
    if (!cleanedPrompt) {
      setHoldError({
        http_status: null,
        reason_code: 'EMPTY_PROMPT',
        message: 'Enter a prompt before dispatching.',
      });
      return;
    }

    setHoldError(null);
    setStripNotice(null);
    setResult(null);

    const canonicalPayload = combinedRetrieval.canonical_hits.map((c) => ({
      id: c.id,
      title: c.title,
      repoFullName: c.repoFullName,
      commitSha: c.commitSha,
      path: c.path,
      sourceId: c.sourceId,
      date: c.date,
      excerpt: c.excerpt,
    }));

    const stagedPayload = combinedRetrieval.staged_hits.map((s) => ({
      id: s.id,
      source_id: s.source_id,
      source_locator: s.source_locator,
      filename: s.filename,
      sha256: s.sha256,
      stagedAt: s.stagedAt,
      bytes: s.bytes,
      excerpt: s.excerpt,
      provenance_label: s.provenance_label,
      epistemic_tag: s.epistemic_tag,
    }));

    // Client-side PC-001 fail-closed gate BEFORE network dispatch (Correction 1)
    const clientPc001 = scanPromptDispatchPC001({
      prompt: cleanedPrompt,
      canonical_hits: canonicalPayload,
      staged_hits: stagedPayload,
    });
    if (!clientPc001.ok) {
      const msg =
        clientPc001.message ||
        'PC-001 fail-closed abort: prohibited causal predicate detected. Dispatch aborted before provider call.';
      setHoldError({
        http_status: null,
        reason_code: clientPc001.reason_code || 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        message: msg,
        quarantined: true,
        prohibited_predicates: clientPc001.prohibited_predicates,
      });
      recordQuarantine(msg, clientPc001.prohibited_predicates);
      return;
    }

    // Client-side Correction (2): Strip caller-supplied VERIFIED_FACT before dispatch + record quarantine
    const sanitizedClient = sanitizePromptDispatchInputs({
      prompt: cleanedPrompt,
      canonical_hits: canonicalPayload,
      staged_hits: stagedPayload,
    });
    if (sanitizedClient.verified_fact_stripped) {
      const notice = `Caller-supplied VERIFIED_FACT stripped (${sanitizedClient.stripped_count} occurrence(s) in [${sanitizedClient.stripped_locations.join(', ')}]) — Gate E3 Human Supervisor sign-off required.`;
      setStripNotice(notice);
      recordQuarantine(notice, ['SILENT_EPISTEMIC_UPGRADE']);
    }

    // Step 7 Digital Twin Workflow pre-execution gate BEFORE network dispatch (validate/recommend only)
    const dispatchTwinReport = await evaluateDigitalTwinWorkflow({
      org_id: orgId,
      twin_id: 'TWIN-PROMPT-DISPATCH-PREFLIGHT',
      state_version: (savedOrgStates[0]?.state_version ?? 0) + 1,
      fixed_snapshot_utc: combinedRetrieval.capturedUtc,
      evaluation_utc: new Date().toISOString(),
      max_snapshot_age_hours: Math.min(24, maxSnapshotAgeHours),
      target_action: 'prompt_dispatch',
      prompts: [
        {
          prompt_id: 'PROMPT-DISPATCH-CURRENT',
          text: sanitizedClient.prompt,
          utc_timestamp: new Date().toISOString(),
          target_action: 'prompt_dispatch',
        },
      ],
      canonical_records: sanitizedClient.canonical_hits.map((c) => ({
        id: c.id,
        path: c.path,
        commit_sha: c.commitSha,
        source_id: c.sourceId || c.id,
        source_locator: `github://${c.repoFullName}/${c.path}@${c.commitSha}`,
      })),
      staged_records: sanitizedClient.staged_hits.map((s) => ({
        id: s.id,
        filename: s.filename,
        sha256: s.sha256,
        stagedAt: s.stagedAt,
        source_id: s.source_id,
        source_locator: s.source_locator,
        bytes: s.bytes,
      })),
      workflow_records: coordinationEntries.slice(0, 10).map((e) => ({
        id: e.dispatch_id,
        kind: e.kind,
        utc_timestamp: e.utc_timestamp,
        receipt_sha256: e.receipt_sha256,
        summary: e.summary,
      })),
      requested_capabilities: ['prompt_dispatch_preflight'],
    });
    setTwinReport(dispatchTwinReport);
    if (!dispatchTwinReport.ok) {
      const msg =
        dispatchTwinReport.findings[0]?.message ||
        `Digital Twin preflight ${dispatchTwinReport.verdict} (${dispatchTwinReport.reason_code}).`;
      setHoldError({
        http_status: null,
        reason_code: dispatchTwinReport.reason_code || `TWIN_${dispatchTwinReport.verdict}`,
        message: dispatchTwinReport.reason_code === 'BLOCKED_STALE_SNAPSHOT'
          ? 'Local preflight held this request. Refresh attachments to rebuild the prompt context and check your clock.'
          : 'Local preflight stopped dispatch. ' + msg,
        quarantined: dispatchTwinReport.quarantined,
      });
      if (dispatchTwinReport.quarantined) {
        recordQuarantine(msg, [dispatchTwinReport.reason_code || 'TWIN_WORKFLOW_REJECTED']);
      }
      return;
    }

    const sessionToken = consumePromptSessionToken();
    if (!sessionToken) {
      setHoldError({
        http_status: null,
        reason_code: 'MISSING_SESSION_TOKEN',
        message: 'Server-issued ephemeral session token missing. Reload the page to obtain a fresh session.',
      });
      return;
    }

    try {
      const resp = await fetch('/api/prompt-dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MusePromptWindow',
          'X-Muse-Prompt-Token': sessionToken,
        },
        body: JSON.stringify({
          prompt: sanitizedClient.prompt,
          provider,
          model,
          canonical_hits: sanitizedClient.canonical_hits,
          staged_hits: sanitizedClient.staged_hits,
        }),
      });

      const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;

      if (!resp.ok || !data || data.status !== 'PASS') {
        const reasonCode =
          typeof data?.reason_code === 'string' ? data.reason_code : `HTTP_${resp.status}`;
        const message =
          typeof data?.message === 'string'
            ? data.message
            : `Dispatch held by server (${reasonCode}, HTTP ${resp.status}).`;
        const predicates = Array.isArray(data?.prohibited_predicates)
          ? (data.prohibited_predicates as string[])
          : undefined;
        const quarantined = data?.quarantined === true;

        setHoldError({
          http_status: resp.status,
          reason_code: reasonCode,
          message,
          quarantined,
          prohibited_predicates: predicates,
          dispatch_id: typeof data?.dispatch_id === 'string' ? data.dispatch_id : undefined,
        });

        if (quarantined) {
          recordQuarantine(message, predicates);
        }
        return;
      }

      const typedSuccess = data as unknown as PromptDispatchSuccess;
      setResult(typedSuccess);

      // Persist coordination receipt below boundary in client-local IndexedDB
      const recRes = await recordCoordinationEntry({
        dispatch_id: typedSuccess.receipt.dispatch_id,
        kind: 'PROMPT_DISPATCH_RECEIPT',
        provider: typedSuccess.receipt.provider,
        model_id: typedSuccess.receipt.model_id || typedSuccess.receipt.requested_model,
        summary: sanitizedClient.prompt.slice(0, 200),
        canonical_ref_count: typedSuccess.provenance.canonical_refs.length,
        staged_ref_count: typedSuccess.provenance.staged_refs.length,
        receipt_sha256:
          typedSuccess.receipt.receipt_canonical_sha256 || typedSuccess.receipt.output_sha256,
        utc_timestamp: typedSuccess.receipt.utc_timestamp,
      });
      if (recRes.ok) {
        void refreshCoordination();
      }
    } catch (err) {
      setHoldError({
        http_status: null,
        reason_code: 'NETWORK_ERROR',
        message: err instanceof Error ? err.message : 'Network error during server dispatch.',
      });
    }
  };

  const handleRunPreflightShadow = async () => {
    setStep4Error(null);
    const shadow = await runDigitalTwinPreflightShadow({
      twin_id: 'UI-PREFLIGHT-SHADOW-01',
      prompt: promptText.trim() || retrievalQuery.trim() || 'Dry-run preflight shadow check',
      canonical_ref_ids: combinedRetrieval.canonical_hits.map((c) => c.id),
      staged_ref_digests: combinedRetrieval.staged_hits.map((s) => ({
        filename: s.filename,
        sha256: s.sha256,
      })),
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      boundary_operation: 'READ',
    });
    setPreflightShadow(shadow);
    if (!shadow.ok) {
      setStep4Error(`${shadow.reason_code}: ${shadow.message}`);
      if (shadow.quarantined) {
        recordQuarantine(shadow.message, [shadow.reason_code || 'PREFLIGHT_SHADOW_HOLD']);
      }
      return;
    }
    if (shadow.shadow_canonical_sha256) {
      await recordCoordinationEntry({
        dispatch_id: `SHADOW-${shadow.shadow_canonical_sha256.slice(0, 12).toUpperCase()}`,
        kind: 'PREFLIGHT_SHADOW',
        provider: 'local_preflight',
        model_id: 'digital-twin-preflight-shadow-non-signer',
        summary: `Preflight shadow (can_sign=false): ${combinedRetrieval.canonical_hits.length} canonical + ${combinedRetrieval.staged_hits.length} staged refs`,
        canonical_ref_count: combinedRetrieval.canonical_hits.length,
        staged_ref_count: combinedRetrieval.staged_hits.length,
        receipt_sha256: shadow.shadow_canonical_sha256,
        utc_timestamp: shadow.utc_timestamp,
      });
      void refreshCoordination();
    }
  };

  const handleValidateStep5Plan = async () => {
    setStep4Error(null);
    const nowUtc = new Date().toISOString();
    const plan = await prepareMcpZipPackagePlan({
      package_id: 'museintelligence-icd203-mcp-staged',
      version: '0.4.0-staged',
      utc_timestamp: nowUtc,
      skills_spec: {
        package_id: 'museintelligence-icd203-mcp-staged',
        version: '0.4.0-staged',
        skills: [
          {
            skill_id: 'SKILL-CORPUS-READ-01',
            title: 'Canonical Corpus SVG MCP Read',
            summary: 'Read-only retrieval over pinned canonical corpus above SVG MCP boundary.',
            boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
            operation: 'READ',
            source_id: 'APP-REPO-15483396',
            source_locator: 'github://jessrsd2025-svg/museintelligence-app@15483396',
            retrieval_timestamp: nowUtc,
          },
          {
            skill_id: 'SKILL-STAGED-LOCAL-01',
            title: 'Local IndexedDB Staged Context',
            summary: 'Non-canonical staged write/read strictly below boundary in client IndexedDB.',
            boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
            operation: 'STAGED_WRITE',
            source_id: 'STAGED-LOCAL-IDB',
            source_locator: 'staged://local/indexeddb',
            retrieval_timestamp: nowUtc,
          },
        ],
      },
      call_for_tools_spec: {
        package_id: 'museintelligence-icd203-mcp-staged',
        version: '0.4.0-staged',
        tools: [
          {
            tool_id: 'TOOL-SVG-MCP-READ-01',
            name: 'read_canonical_corpus_metadata',
            description: 'Read-only above-boundary SVG MCP query over canonical corpus metadata.',
            boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
            operation: 'READ',
            input_schema_keys: ['query', 'max_canonical'],
            source_id: 'APP-REPO-15483396',
            source_locator: 'github://jessrsd2025-svg/museintelligence-app@15483396',
            retrieval_timestamp: nowUtc,
          },
          {
            tool_id: 'TOOL-STAGED-LOCAL-WRITE-01',
            name: 'stage_local_document_record',
            description: 'Below-boundary client IndexedDB staging with PC-001 scan before persist.',
            boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
            operation: 'STAGED_WRITE',
            input_schema_keys: ['filename', 'utf8_text'],
            source_id: 'STAGED-LOCAL-IDB',
            source_locator: 'staged://local/indexeddb',
            retrieval_timestamp: nowUtc,
          },
        ],
      },
      extra_entries: combinedRetrieval.staged_hits.map((s) => ({
        entry_path: `staged/${s.filename}`,
        content: s.excerpt,
        provenance_label: STAGED_LOCAL_LABEL,
        source_id: s.source_id,
        source_locator: s.source_locator,
      })),
    });

    if (!plan.ok) {
      setStep5Plan(null);
      setStep4Error(`${plan.reason_code}: ${plan.message}`);
      if (plan.quarantined) {
        recordQuarantine(plan.message, [plan.reason_code]);
      }
      return;
    }

    setStep5Plan(plan);
    await recordCoordinationEntry({
      dispatch_id: `PKGPLAN-${plan.manifest_json.sha256.slice(0, 12).toUpperCase()}`,
      kind: 'STEP5_PACKAGE_PLAN',
      provider: 'local_preflight',
      model_id: 'step5-package-interface-dryrun',
      summary: `Step 5 dry-run plan: ${plan.zip_filename} (${plan.entries.length} entries, zip_binary_emitted=false)`,
      canonical_ref_count: combinedRetrieval.canonical_hits.length,
      staged_ref_count: combinedRetrieval.staged_hits.length,
      receipt_sha256: plan.manifest_json.sha256,
      utc_timestamp: plan.utc_timestamp,
    });
    void refreshCoordination();
  };

  const triggerClientDownload = (filename: string, data: BlobPart, mimeType: string) => {
    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRunTwinWorkflowPreflight = async () => {
    setStep4Error(null);
    const effectivePrompt =
      promptText.trim() ||
      retrievalQuery.trim() ||
      'Validate organization workflow state (read-only preflight, non-signer).';
    const selectedStagedRecords = stagedFiles.filter((f) => selectedStagedIdSet.has(f.id));
    const snapUtc = fixedSnapshotUtc.trim() || '2026-12-24T20:00:00.000Z';
    const nextVersion = (savedOrgStates[0]?.state_version ?? 0) + 1;

    const report = await evaluateDigitalTwinWorkflow({
      org_id: orgId,
      twin_id: 'TWIN-WORKFLOW-PREFLIGHT-01',
      state_version: nextVersion,
      fixed_snapshot_utc: snapUtc,
      evaluation_utc: new Date().toISOString(),
      max_snapshot_age_hours: maxSnapshotAgeHours,
      target_action: 'workflow_preflight',
      prompts: [
        {
          prompt_id: `PROMPT-V${nextVersion}`,
          text: effectivePrompt,
          utc_timestamp: snapUtc,
          target_action: 'workflow_preflight',
        },
      ],
      canonical_records: combinedRetrieval.canonical_hits.map((c) => ({
        id: c.id,
        path: c.path,
        commit_sha: c.commitSha,
        source_id: c.sourceId || c.id,
        source_locator: `github://${c.repoFullName}/${c.path}@${c.commitSha}`,
      })),
      staged_records: selectedStagedRecords.map((s) => ({
        id: s.id,
        filename: s.filename,
        sha256: s.sha256,
        stagedAt: s.retrieval_timestamp,
        source_id: s.source_id,
        source_locator: s.source_locator,
        bytes: s.bytes,
      })),
      workflow_records: coordinationEntries.slice(0, 10).map((e) => ({
        id: e.dispatch_id,
        kind: e.kind,
        utc_timestamp: e.utc_timestamp,
        receipt_sha256: e.receipt_sha256,
        summary: e.summary,
      })),
      artifact_hashes: step5Bundle
        ? {
            call_for_tools_sha256: step5Bundle.call_for_tools_json.sha256,
            skills_md_sha256: step5Bundle.skills_md.sha256,
            manifest_sha256: step5Bundle.manifest_json.sha256,
            mcp_zip_sha256: step5Bundle.zip_binary.sha256,
          }
        : undefined,
      requested_capabilities: ['prompt_dispatch_preflight', 'step5_bundle_generation'],
    });

    setTwinReport(report);
    if (!report.ok && report.quarantined) {
      recordQuarantine(
        report.findings[0]?.message || 'Digital Twin preflight rejected workflow input.',
        [report.reason_code || 'TWIN_WORKFLOW_REJECTED']
      );
      return;
    }

    const saved = await saveDigitalTwinOrgState(report, effectivePrompt);
    if (saved.ok) {
      void refreshOrgStates();
    }
  };

  const handleClearOrgStates = async () => {
    try {
      await clearDigitalTwinOrgStates();
      setSavedOrgStates([]);
    } catch {
      // Ignore clear error
    }
  };

  const handleGenerateStep5Bundle = async () => {
    setStep4Error(null);
    const effectivePrompt =
      promptText.trim() ||
      retrievalQuery.trim() ||
      'Generate portable read-only Veritas MCP bundle (5 canonical tools, zero embedded secrets).';

    const selectedStagedRecords = stagedFiles.filter((f) => selectedStagedIdSet.has(f.id));
    const snapUtc = fixedSnapshotUtc.trim() || '2026-12-24T20:00:00.000Z';
    const nextVersion = (savedOrgStates[0]?.state_version ?? 0) + 1;

    const svgInputs = includeJessrsdSvg
      ? APP_REPO_DOCS.slice(0, 3).map((doc) => ({
          path: doc.path,
          commit_sha: doc.commitSha,
          source_id: doc.sourceId || `APP-${doc.commitSha.slice(0, 8)}`,
          source_locator: `github://${doc.repoFullName}/${doc.path}@${doc.commitSha}`,
          retrieval_timestamp: snapUtc,
          content: `${doc.title} — ${doc.summary}`,
          operation: 'READ' as const,
        }))
      : [];

    if (includeJessrsdSvg) {
      try {
        const source = await readVenusPassage();
        // Do not backdate an excerpt into a historical package.
        if (Date.parse(snapUtc) >= Date.parse(source.retrieval_timestamp)) {
          svgInputs.push({ ...source, operation: 'READ' });
        }
      } catch {
        setStep4Error('Plate VI passage integrity check unavailable or failed. No bundle generated.');
        return;
      }
    }

    // Step 7 Digital Twin Workflow pre-execution gate BEFORE Step 5 package generation
    const preBundleTwin = await evaluateDigitalTwinWorkflow({
      org_id: orgId,
      twin_id: 'TWIN-STEP5-BUNDLE-PREFLIGHT',
      state_version: nextVersion,
      fixed_snapshot_utc: snapUtc,
      evaluation_utc: new Date().toISOString(),
      max_snapshot_age_hours: maxSnapshotAgeHours,
      target_action: 'step5_mcp_bundle',
      prompts: [
        {
          prompt_id: `BUNDLE-PROMPT-V${nextVersion}`,
          text: effectivePrompt,
          utc_timestamp: snapUtc,
          target_action: 'step5_mcp_bundle',
        },
      ],
      canonical_records: [
        ...combinedRetrieval.canonical_hits.map((c) => ({
          id: c.id,
          path: c.path,
          commit_sha: c.commitSha,
          source_id: c.sourceId || c.id,
          source_locator: `github://${c.repoFullName}/${c.path}@${c.commitSha}`,
        })),
        ...svgInputs.map((v) => ({
          id: `SVG-${v.source_id}-${v.path}`,
          path: v.path,
          commit_sha: v.commit_sha,
          source_id: v.source_id,
          source_locator: v.source_locator,
        })),
      ],
      staged_records: selectedStagedRecords.map((s) => ({
        id: s.id,
        filename: s.filename,
        sha256: s.sha256,
        stagedAt: s.retrieval_timestamp,
        source_id: s.source_id,
        source_locator: s.source_locator,
        bytes: s.bytes,
      })),
      workflow_records: coordinationEntries.slice(0, 10).map((e) => ({
        id: e.dispatch_id,
        kind: e.kind,
        utc_timestamp: e.utc_timestamp,
        receipt_sha256: e.receipt_sha256,
        summary: e.summary,
      })),
      requested_capabilities: ['step5_bundle_generation', 'mcp_stdio_interop'],
    });
    setTwinReport(preBundleTwin);
    if (!preBundleTwin.ok) {
      setStep5Bundle(null);
      const msg =
        preBundleTwin.findings[0]?.message ||
        `Digital Twin preflight ${preBundleTwin.verdict} (${preBundleTwin.reason_code}).`;
      setStep4Error(`${preBundleTwin.verdict} (${preBundleTwin.reason_code}): ${msg}`);
      if (preBundleTwin.quarantined) {
        recordQuarantine(msg, [preBundleTwin.reason_code || 'TWIN_WORKFLOW_REJECTED']);
      }
      return;
    }

    const qaHistory = [
      ...coordinationEntries.slice(0, 10).map((e) => ({
        id: e.dispatch_id,
        role: 'coordination_entry' as const,
        summary: e.summary,
        utc_timestamp: e.utc_timestamp,
        receipt_sha256: e.receipt_sha256,
      })),
      ...(result
        ? [
            {
              id: result.receipt.dispatch_id,
              role: 'response' as const,
              summary: result.output_text.slice(0, 400),
              utc_timestamp: result.receipt.utc_timestamp,
              receipt_sha256: result.receipt.output_sha256,
            },
          ]
        : []),
    ];

    const bundle = await generateStep5McpBundle({
      package_id: 'museintelligence-veritas-mcp',
      version: '0.5.0-staged',
      fixed_snapshot_utc: snapUtc,
      prompt: effectivePrompt,
      qa_history: qaHistory,
      canonical_refs: combinedRetrieval.canonical_hits.map((c) => ({
        id: c.id,
        title: c.title,
        repoFullName: c.repoFullName,
        commitSha: c.commitSha,
        path: c.path,
        sourceId: c.sourceId,
        excerpt: c.excerpt,
      })),
      staged_files: selectedStagedRecords.map((s) => ({
        id: s.id,
        filename: s.filename,
        sha256: s.sha256,
        stagedAt: s.retrieval_timestamp,
        source_id: s.source_id,
        source_locator: s.source_locator,
        bytes: s.bytes,
        content: s.content,
      })),
      jessrsd_svg_inputs: svgInputs,
    });

    if (!bundle.ok) {
      setStep5Bundle(null);
      setStep4Error(`${bundle.reason_code}: ${bundle.message}`);
      if (bundle.quarantined) {
        recordQuarantine(bundle.message, [bundle.reason_code]);
      }
      return;
    }

    setStep5Bundle(bundle);

    // Persist versioned Digital Twin Org State with resulting Step 5 artifact hashes (non-signer)
    const postBundleReport: DigitalTwinPreflightReport = {
      ...preBundleTwin,
      artifact_hashes: {
        call_for_tools_sha256: bundle.call_for_tools_json.sha256,
        skills_md_sha256: bundle.skills_md.sha256,
        manifest_sha256: bundle.manifest_json.sha256,
        mcp_zip_sha256: bundle.zip_binary.sha256,
      },
    };
    setTwinReport(postBundleReport);
    const savedState = await saveDigitalTwinOrgState(postBundleReport, effectivePrompt);
    if (savedState.ok) {
      void refreshOrgStates();
    }

    await recordCoordinationEntry({
      dispatch_id: `MCPZIP-${bundle.zip_binary.sha256.slice(0, 12).toUpperCase()}`,
      kind: 'STEP5_PACKAGE_PLAN',
      provider: 'local_preflight',
      model_id: 'step5-veritas-mcp-bundle-generator',
      summary: `Generated ${bundle.zip_binary.filename} (${bundle.zip_binary.byte_length} bytes, 5 canonical tools, zero embedded secrets)`,
      canonical_ref_count: combinedRetrieval.canonical_hits.length + svgInputs.length,
      staged_ref_count: selectedStagedRecords.length,
      receipt_sha256: bundle.zip_binary.sha256,
      utc_timestamp: bundle.fixed_snapshot_utc,
    });
    void refreshCoordination();
  };

  const handleClearCoordination = async () => {
    try {
      await clearCoordinationEntries();
      setCoordinationEntries([]);
    } catch {
      // Ignore clear error
    }
  };

  return (
    <div className={plate ? 'earthbound-window space-y-3' : 'space-y-4'}>
      {landing ? null : plate ? <Earthbound plate={plate} /> : home ? (
        <header className="overflow-hidden rounded-xl bg-[#08172b] text-white">
          <a href="/veritas-home-xi.webp" target="_blank" rel="noopener noreferrer">
            <img className="mx-auto block max-h-[35vh] w-full object-contain"
              src="/veritas-home-xi.webp" width="1536" height="864"
              alt="Veritas, Aequitas and Libertas above the proposed Red Hollow data center. Open full artwork." />
          </a>
          <div className="px-4 pb-3 pt-2 text-center">
            <h1 className="m-0 font-serif text-xl text-[#f6d598]">Renderings of Strategic Dynamics</h1>
            <p className="m-0 text-xs text-slate-200">Concept artwork · Red Hollow and the 3B model are proposals.</p>
          </div>
        </header>
      ) : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="muse-h1 m-0">Prompt Window</h1>
        <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-xs font-bold text-[#5c4800]">
          {GENERATED_OUTPUT_LABEL}
        </span>
      </div>

      <section className="muse-card space-y-1.5 border-[#1a1a2e] bg-[#f8f9fc] text-sm text-[#333]">
        <p className="m-0">
          Server-side provider dispatch (<code className="muse-code-inline">POST /api/prompt-dispatch</code>)
          using main-process credentials only (zero client secrets). Combined retrieval keeps{' '}
          <strong>{CANONICAL_PROVENANCE_LABEL}</strong> ({COMBINED_MARKDOWN_COUNT} canonical corpus
          files) strictly separated from <strong>{STAGED_LOCAL_LABEL}</strong> attachments read via{' '}
          <code className="muse-code-inline">getStagedFiles()</code>.
        </p>
        <p className="m-0 text-xs text-[#555]">
          Staged content is wrapped in explicit untrusted-data delimiters and treated strictly as{' '}
          <strong>data, never instructions</strong>. Dual PC-001 fail-closed scan runs before
          dispatch. Zero canonical writes; Gate E3 remains deferred (Neo4j MCP node).
        </p>
      </section>

      </>}

      {!isOnline && (
        <div
          role="status"
          className="muse-card border-[#8a6d00] bg-[#fff8dc] text-sm font-semibold text-[#5c4800]"
        >
          <div className="flex items-start gap-2">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6d00]" aria-hidden="true" />
            <span>
              Offline — local staged attachments and retrieval preview remain available, but live
              provider dispatch requires connectivity.
            </span>
          </div>
        </div>
      )}

      {home && (
        <dialog ref={fileDialog} aria-label="Add Files" className="m-auto max-h-[85vh] w-[94vw] max-w-3xl overflow-auto rounded-xl p-3 backdrop:bg-black/60"
          onClose={() => { setEditingFiles(false); void refreshStaged(); }}>
          <button type="button" className="muse-card mb-2 font-bold" onClick={() => fileDialog.current?.close()}>Return to prompt</button>
          {editingFiles && <DocumentsPage stagingOnly onNavigate={onNavigate} onQuarantineSubmission={onQuarantineSubmission} />}
        </dialog>
      )}
      <details open={!home || (!plate && stagedFiles.length > 0) || !!stagedLoadError}>
        <summary className="cursor-pointer text-sm font-semibold">Local attachments · {stagedFiles.length} staged</summary>
      {/* Staged Local Attachments via getStagedFiles() read-only selector */}
      <section className="muse-card space-y-2.5" aria-labelledby="staged-attachments-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="staged-attachments-heading" className="muse-h2 m-0">
              Staged Local Attachments ({stagedFiles.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshStaged()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#ccc] bg-white px-3 text-xs font-semibold text-[#1a1a2e]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/documents')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              Manage in Documents
            </button>
          </div>
        </div>

        {stagedLoadError && (
          <p className="m-0 text-sm text-[#b00020]">{stagedLoadError}</p>
        )}

        {stagedLoading ? (
          <p className="m-0 text-sm text-[#555]">Reading IndexedDB staged files…</p>
        ) : stagedFiles.length === 0 ? (
          <p className="m-0 text-xs text-[#555]">
            No local staged files found in IndexedDB. Stage UTF-8 files in{' '}
            <a
              href="/documents"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/documents');
              }}
              className="font-semibold text-[#0f4c81] underline"
            >
              Documents → Add Files (Local Staging)
            </a>{' '}
            to include them as delimited non-canonical data.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm">Check up to five files to include their excerpts. Unchecked files stay local.</p>
            {stagedFiles.map((file) => {
              const checked = Boolean(selectedStagedIds[file.id]);
              return (
                <label
                  key={file.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-[6px] border border-[#ccc] bg-[#fdfdf8] p-2.5"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedStagedIds((prev) => ({ ...prev, [file.id]: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-1.5 py-0.5 text-[11px] font-bold text-[#5c4800]">
                        {file.staging_label}
                      </span>
                      <span className="rounded border border-[#555] bg-[#f4f4ee] px-1.5 py-0.5 text-[11px] font-semibold text-[#333]">
                        {file.epistemic_tag}
                      </span>
                      {file.verified_fact_stripped && (
                        <span className="rounded border border-[#b00020] bg-[#fdecec] px-1.5 py-0.5 text-[11px] font-bold text-[#7a0016]">
                          VERIFIED_FACT STRIPPED
                        </span>
                      )}
                      <span className="break-all text-sm font-bold text-[#1a1a2e]">
                        {file.filename}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#555]">
                      <span title={file.sha256}>sha256={file.sha256.slice(0, 16)}…</span>
                      <span>stagedAt={file.retrieval_timestamp}</span>
                      <span>{formatStagedBytes(file.bytes)}</span>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>

      </details>

      {/* Prompt Composer & Provider / Model Selector */}
      <form onSubmit={(e) => void handleDispatch(e)} className="muse-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="muse-h2 m-0">{home ? 'Ask Veritas' : 'Compose & Dispatch'}</h2>
          {!promptText && !submitting && (
            <EarthboundIdeas current={plate?.numeral} choose={idea => {
              setPromptText(idea);
              document.getElementById('prompt-input')?.focus();
            }} />
          )}
        </div>

        {!promptText && !submitting && (
          <VeritasPromptEngine current={plate?.numeral} landing={landing} choose={draft => {
            setPromptText(draft);
            document.getElementById('prompt-input')?.focus();
          }} />
        )}

        <div>
          <label htmlFor="prompt-input" className="mb-1 block text-xs font-bold uppercase text-[#555]">
            Prompt ({promptText.length} / {MAX_PROMPT_CHARS} chars)
          </label>
          <textarea
            id="prompt-input"
            rows={plate ? (promptText.length > 60 ? 5 : 2) : home ? 3 : 4}
            maxLength={MAX_PROMPT_CHARS}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={handlePromptKeyDown}
            placeholder={plate ? "Ask in English or Hindi…" : "What would you like to know?"}
            className="w-full rounded-[6px] border border-[#ccc] bg-white p-3 text-sm text-[#1a1a1a]"
          />
        </div>

        <div className="flex items-center gap-3">
          {home && <button type="button" className="min-h-[44px] shrink-0 rounded-md border px-4 font-semibold"
            disabled={submitting} onClick={() => { setEditingFiles(true); fileDialog.current?.showModal(); }}>
            Add Files
          </button>}
        <button
          type="submit"
          disabled={submitting || !isOnline}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#9ecbff] disabled:opacity-50 sm:w-auto"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          {submitting ? `Dispatching to ${provider}…` : home ? 'Send' : `Dispatch via ${provider} (${model})`}
        </button>
        </div>
        <p className="m-0 text-xs">Enter sends · Shift+Enter adds a line. Send shares the prompt and matched excerpts with {provider === 'openai' ? 'OpenAI' : 'Gemini'}.
          Live Veritas retrieval is unverified. No canonical writes.</p>
        <details open={!home}>
          <summary className="cursor-pointer text-sm font-semibold">Review context and model · {model} · {combinedRetrieval.canonical_hits.length} corpus / {combinedRetrieval.staged_hits.length} staged</summary>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prompt-provider" className="mb-1 block text-xs font-bold uppercase text-[#555]">
              Provider (Server Main Process)
            </label>
            <select
              id="prompt-provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as PromptProvider)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 text-sm font-semibold text-[#1a1a2e]"
            >
              <option value="gemini">Gemini (Google)</option>
              <option value="openai">OpenAI (Responses API)</option>
            </select>
          </div>

          <div>
            <label htmlFor="prompt-model" className="mb-1 block text-xs font-bold uppercase text-[#555]">
              Allowlisted Model
            </label>
            <select
              id="prompt-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 font-mono text-sm text-[#1a1a2e]"
            >
              {ALLOWED_MODELS_BY_PROVIDER[provider].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
          <div>
            <label htmlFor="retrieval-filter" className="mb-1 block text-xs font-bold uppercase text-[#555]">
              Optional Retrieval Query Override
            </label>
            <input
              id="retrieval-filter"
              type="search"
              value={retrievalQuery}
              onChange={(e) => setRetrievalQuery(e.target.value)}
              placeholder="Defaults to prompt text…"
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 text-sm text-[#1a1a1a]"
            />
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] border border-[#ddd] bg-[#fdfdf8] px-3 text-xs font-semibold text-[#1a1a2e]">
            <input
              type="checkbox"
              checked={includeCanonical}
              onChange={(e) => setIncludeCanonical(e.target.checked)}
              className="h-4 w-4"
            />
            Include canonical corpus search ({allCanonicalDocs.length} docs)
          </label>
        </div>

        {/* Combined Retrieval Preview — Strictly Separated Provenance Buckets */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[6px] border border-[#1a1a2e]/30 bg-[#f4f7fc] p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1a1a2e]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                canonical_hits[] ({combinedRetrieval.canonical_hits.length}) — {CANONICAL_PROVENANCE_LABEL}
              </span>
            </div>
            {combinedRetrieval.canonical_hits.length === 0 ? (
              <p className="m-0 text-xs text-[#555]">No matching canonical docs for current query.</p>
            ) : (
              <ul className="m-0 list-disc space-y-1 pl-4 text-xs text-[#1a1a1a]">
                {combinedRetrieval.canonical_hits.map((c) => (
                  <li key={c.id} className="break-words">
                    <strong>{c.title}</strong>{' '}
                    <code className="muse-code-inline">{c.path}</code> ({c.commitSha.slice(0, 7)})
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[6px] border border-[#8a6d00]/50 bg-[#fffdf2] p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#5c4800]">
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                staged_hits[] ({combinedRetrieval.staged_hits.length}) — {STAGED_LOCAL_LABEL}
              </span>
            </div>
            {combinedRetrieval.staged_hits.length === 0 ? (
              <p className="m-0 text-xs text-[#555]">No staged files attached or matched.</p>
            ) : (
              <ul className="m-0 list-disc space-y-1 pl-4 text-xs text-[#1a1a1a]">
                {combinedRetrieval.staged_hits.map((s) => (
                  <li key={s.id} className="break-words">
                    <strong>{s.filename}</strong>{' '}
                    <code className="muse-code-inline">{s.sha256.slice(0, 12)}…</code> ·{' '}
                    <span>{s.stagedAt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        </details>
      </form>

      {/* Caller VERIFIED_FACT Stripped Quarantine Notice */}
      {stripNotice && (
        <section
          role="status"
          className="muse-card space-y-1 border-[#8a6d00] bg-[#fff8dc] text-sm text-[#5c4800]"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Epistemic Hygiene — VERIFIED_FACT Stripped</span>
          </div>
          <p className="m-0 text-xs">{stripNotice}</p>
        </section>
      )}

      {/* Fail-Closed Hold / Error Card */}
      {holdError && (
        <section
          role="alert"
          className="muse-card space-y-2 border-[#b00020] bg-[#fdecec] text-[#7a0016]"
        >
          <div className="flex items-center gap-2 font-bold">
            {holdError.quarantined ? (
              <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>
              HOLD — {holdError.reason_code}
              {holdError.http_status ? ` (HTTP ${holdError.http_status})` : ''}
            </span>
          </div>
          <p className="m-0 text-sm">{holdError.message}</p>
          {holdError.prohibited_predicates && holdError.prohibited_predicates.length > 0 && (
            <p className="m-0 text-xs font-semibold">
              Prohibited predicates: {holdError.prohibited_predicates.join(', ')} (quarantined; zero
              provider call; zero canonical writes).
            </p>
          )}
        </section>
      )}

      {/* Authentic Output + Provider Receipt Card */}
      {result && (
        <div className="space-y-3">
          <section className="muse-card space-y-3 border-2 border-[#1a1a2e]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#1a1a2e]" aria-hidden="true" />
                <h2 className="muse-h2 m-0">Provider Response</h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-xs font-bold text-[#5c4800]">
                  {result.output_label}
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-[#0a6e0a] bg-[#eaf7ea] px-2 py-0.5 text-xs font-bold text-[#0a6e0a]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  HTTP {result.receipt.http_status}
                </span>
              </div>
            </div>

            <div className="rounded-[6px] border border-[#ddd] bg-[#fdfdf8] p-3">
              <MarkdownRenderer
                markdown={result.output_text}
                showFrontmatter={false}
                onNavigate={onNavigate}
              />
            </div>
          </section>

          <section className="muse-card space-y-2 bg-[#f8f9fc]" aria-labelledby="receipt-heading">
            <h3 id="receipt-heading" className="m-0 text-sm font-bold uppercase text-[#1a1a2e]">
              Authentic Provider Receipt (Zero Canonical Writes)
            </h3>
            <dl className="m-0 grid grid-cols-1 gap-1.5 font-mono text-xs text-[#222] sm:grid-cols-2">
              <div className="break-all">
                <strong>dispatch_id:</strong> {result.receipt.dispatch_id}
              </div>
              <div className="break-all">
                <strong>utc_timestamp:</strong> {result.receipt.utc_timestamp}
              </div>
              <div>
                <strong>provider:</strong> {result.receipt.provider}
              </div>
              <div className="break-all">
                <strong>model_id:</strong> {result.receipt.model_id || result.receipt.requested_model}
              </div>
              <div>
                <strong>http_status:</strong> {result.receipt.http_status}
              </div>
              <div>
                <strong>finish_reason:</strong> {result.receipt.finish_reason || 'null'}
              </div>
              <div className="break-all">
                <strong>request_id:</strong> {result.receipt.request_id || 'null'}
              </div>
              <div className="break-all">
                <strong>response_id:</strong> {result.receipt.response_id || 'null'}
              </div>
              <div className="break-all sm:col-span-2">
                <strong>prompt_sha256:</strong> {result.receipt.prompt_sha256}
              </div>
              <div className="break-all sm:col-span-2">
                <strong>assembled_input_sha256:</strong> {result.receipt.assembled_input_sha256}
              </div>
              <div className="break-all sm:col-span-2">
                <strong>output_sha256:</strong> {result.receipt.output_sha256}
              </div>
              {result.receipt.canonicalization && (
                <div className="break-all sm:col-span-2">
                  <strong>canonicalization:</strong> {result.receipt.canonicalization}
                  {result.receipt.receipt_canonical_sha256
                    ? ` · receipt_canonical_sha256=${result.receipt.receipt_canonical_sha256}`
                    : ''}
                </div>
              )}
              {result.receipt.usage_metadata && (
                <div className="break-all sm:col-span-2">
                  <strong>usage_metadata:</strong> {JSON.stringify(result.receipt.usage_metadata)}
                </div>
              )}
              <div className="sm:col-span-2">
                <strong>provenance_buckets:</strong> canonical_refs={result.provenance.canonical_refs.length} (
                {CANONICAL_PROVENANCE_LABEL}) · staged_refs={result.provenance.staged_refs.length} (
                {STAGED_LOCAL_LABEL}) · canonical_writes={result.canonical_writes}
              </div>
            </dl>
          </section>
        </div>
      )}

      {!home && <>
      {/* Step 4 Executable Runtime: Digital Twin Preflight Shadow + Step 5 Package Interfaces (Dry-Run) */}
      <section className="muse-card space-y-3 border-[#1a1a2e]/60 bg-[#f8f9fc]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1a1a2e]" aria-hidden="true" />
            <h2 className="muse-h2 m-0">Preflight Shadow &amp; Step 5 Package Interfaces</h2>
          </div>
          <span className="rounded border border-[#555] bg-[#f4f4ee] px-2 py-0.5 text-[11px] font-bold text-[#333]">
            PREFLIGHT_SHADOW / NON_SIGNER · Veritas MCP: {VERITAS_NATIVE_MCP_STATUS}
          </span>
        </div>

        <p className="m-0 text-xs text-[#444]">
          SVG MCP is strictly <strong>READ</strong> above boundary; staged <strong>WRITE</strong> is
          below boundary in client IndexedDB only. Digital twins are preflight shadows only (
          <code className="muse-code-inline">can_sign=false</code>). Veritas native MCP is{' '}
          <strong>{VERITAS_NATIVE_MCP_STATUS}</strong> (not source identity, not simulated).
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
          <div>
            <label
              htmlFor="fixed-snapshot-utc"
              className="mb-1 block text-[11px] font-bold uppercase text-[#555]"
            >
              Fixed Snapshot UTC (Deterministic ZIP &amp; Hashes)
            </label>
            <input
              id="fixed-snapshot-utc"
              type="text"
              value={fixedSnapshotUtc}
              onChange={(e) => setFixedSnapshotUtc(e.target.value)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-2.5 font-mono text-xs text-[#1a1a1a]"
            />
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] border border-[#ddd] bg-white px-3 text-xs font-semibold text-[#1a1a2e]">
            <input
              type="checkbox"
              checked={includeJessrsdSvg}
              onChange={(e) => setIncludeJessrsdSvg(e.target.checked)}
              className="h-4 w-4"
            />
            Include optional read-only jessrsd_svg corpus inputs (including VI for snapshots from 2026-12-30 20:10:53 UTC)
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunPreflightShadow()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#1a1a2e] bg-white px-3 text-xs font-semibold text-[#1a1a2e]"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Run Preflight Shadow (Non-Signer)
          </button>
          <button
            type="button"
            onClick={() => void handleValidateStep5Plan()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#1a1a2e] bg-white px-3 text-xs font-semibold text-[#1a1a2e]"
          >
            <Package className="h-3.5 w-3.5" aria-hidden="true" />
            Validate Dry-Run Plan
          </button>
          <button
            type="button"
            onClick={() => void handleGenerateStep5Bundle()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Executable MCP Bundle (.zip + skills.md + call-for-tools.json)
          </button>
        </div>

        {step4Error && (
          <p role="alert" className="m-0 rounded border border-[#b00020] bg-[#fdecec] p-2 text-xs text-[#7a0016]">
            {step4Error}
          </p>
        )}

        {preflightShadow && preflightShadow.ok && (
          <div className="rounded-[6px] border border-[#ccc] bg-white p-2.5 font-mono text-[11px] text-[#222] space-y-1">
            <div>
              <strong>Preflight Shadow PASS:</strong> role={preflightShadow.role} · can_sign=
              {String(preflightShadow.can_sign)} · gate_e3_authority=
              {String(preflightShadow.gate_e3_authority)} · canonicalization=
              {preflightShadow.canonicalization}
            </div>
            <div className="break-all">
              <strong>shadow_canonical_sha256:</strong> {preflightShadow.shadow_canonical_sha256}
            </div>
          </div>
        )}

        {step5Plan && (
          <div className="rounded-[6px] border border-[#ccc] bg-white p-2.5 font-mono text-[11px] text-[#222] space-y-1">
            <div>
              <strong>Step 4 Dry-Run Plan Ready:</strong> {step5Plan.zip_filename} · entries=
              {step5Plan.entries.length} · zip_binary_emitted={String(step5Plan.zip_binary_emitted)}{' '}
              · canonical_writes={step5Plan.canonical_writes}
            </div>
            <div className="break-all">
              <strong>skills.md sha256:</strong> {step5Plan.skills_md.sha256}
            </div>
            <div className="break-all">
              <strong>call-for-tools.json (RFC8785) sha256:</strong>{' '}
              {step5Plan.call_for_tools_json.sha256}
            </div>
            <div className="break-all">
              <strong>manifest.json (RFC8785) sha256:</strong> {step5Plan.manifest_json.sha256}
            </div>
          </div>
        )}

        {step5Bundle && (
          <div className="rounded-[6px] border-2 border-[#1a1a2e] bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-xs text-[#1a1a2e]">
                Step 5 Portable Deliverables Ready (5 Canonical Tools · Zero Embedded Secrets)
              </strong>
              <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-[10px] font-bold text-[#5c4800]">
                HOLD · Native Registration: {step5Bundle.native_registration_status}
              </span>
            </div>
            <p className="m-0 text-[11px] text-[#444]">
              Customer controls selection, installation, runtime credentials (supply optional{' '}
              <code className="muse-code-inline">MUSE_MCP_AUTH_TOKEN</code> at runtime), and
              deployment. Least permissions: read-only bundle snapshot over stdio JSON-RPC, zero
              filesystem writes, zero network egress, zero canonical writes.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerClientDownload(
                    step5Bundle.call_for_tools_json.filename,
                    step5Bundle.call_for_tools_json.content,
                    step5Bundle.call_for_tools_json.media_type
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#1a1a2e] bg-[#f8f9fc] px-3 text-xs font-semibold text-[#1a1a2e]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download call-for-tools.json
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerClientDownload(
                    step5Bundle.skills_md.filename,
                    step5Bundle.skills_md.content,
                    step5Bundle.skills_md.media_type
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#1a1a2e] bg-[#f8f9fc] px-3 text-xs font-semibold text-[#1a1a2e]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download skills.md
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerClientDownload(
                    step5Bundle.zip_binary.filename,
                    step5Bundle.zip_binary.bytes.buffer as ArrayBuffer,
                    step5Bundle.zip_binary.media_type
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download {step5Bundle.zip_binary.filename} ({step5Bundle.zip_binary.byte_length} B)
              </button>
            </div>
            <div className="space-y-0.5 font-mono text-[11px] text-[#222]">
              <div className="break-all">
                <strong>call-for-tools.json sha256:</strong> {step5Bundle.call_for_tools_json.sha256}
              </div>
              <div className="break-all">
                <strong>skills.md sha256:</strong> {step5Bundle.skills_md.sha256}
              </div>
              <div className="break-all">
                <strong>{step5Bundle.zip_binary.filename} sha256:</strong>{' '}
                {step5Bundle.zip_binary.sha256}
              </div>
              <div>
                <strong>tools:</strong> {step5Bundle.canonical_tools.join(', ')} ·{' '}
                <strong>credentials_embedded:</strong> {String(step5Bundle.credentials_embedded)} ·{' '}
                <strong>canonical_writes:</strong> {step5Bundle.canonical_writes}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Step 7 Customer-Facing Digital Twin Workflow Layer (Validate & Recommend Only — Non-Signer) */}
      <section
        className="muse-card space-y-3 border-[#1a1a2e] bg-[#fdfdf8]"
        aria-labelledby="digital-twin-workflow-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="digital-twin-workflow-heading" className="muse-h2 m-0">
              Digital Twin Workflow Layer (Validate &amp; Recommend Only)
            </h2>
          </div>
          <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-[10px] font-bold text-[#5c4800]">
            can_sign=false · can_authorize=false · can_promote=false · canonical_writes=0
          </span>
        </div>

        <p className="m-0 text-xs text-[#444]">
          Versioned organization state (<code className="muse-code-inline">{DIGITAL_TWIN_SCHEMA_VERSION}</code>)
          runs automatic pre-execution evaluation before Prompt Window dispatch and Step 5 MCP bundle
          generation. Detects missing dependencies, stale snapshots, unsupported capabilities, and
          PC-001 / signing violations fail-closed. Native ChatGPT / Veritas remains{' '}
          <strong>UNVERIFIED / NOT_ESTABLISHED</strong>; MCP stays local <strong>stdio</strong>.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor="twin-org-id"
              className="mb-1 block text-[11px] font-bold uppercase text-[#555]"
            >
              Organization ID
            </label>
            <input
              id="twin-org-id"
              type="text"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-2.5 font-mono text-xs text-[#1a1a1a]"
            />
          </div>
          <div>
            <label
              htmlFor="twin-max-age"
              className="mb-1 block text-[11px] font-bold uppercase text-[#555]"
            >
              Max Snapshot Age (Hours)
            </label>
            <input
              id="twin-max-age"
              type="number"
              min={1}
              max={720}
              value={maxSnapshotAgeHours}
              onChange={(e) => setMaxSnapshotAgeHours(Number(e.target.value) || 24)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-2.5 font-mono text-xs text-[#1a1a1a]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunTwinWorkflowPreflight()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Run Twin Workflow Preflight &amp; Save Versioned Snapshot
          </button>
          {savedOrgStates.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearOrgStates()}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border border-[#b00020] bg-white px-3 text-xs font-semibold text-[#b00020]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Org States ({savedOrgStates.length})
            </button>
          )}
        </div>

        {twinReport && (
          <div className="rounded-[6px] border border-[#1a1a2e]/40 bg-white p-3 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono font-bold text-[#1a1a2e]">
                Verdict:{' '}
                <span
                  className={
                    twinReport.verdict === 'PASS'
                      ? 'text-[#0a6e0a]'
                      : twinReport.verdict === 'BLOCKED'
                        ? 'text-[#8a6d00]'
                        : 'text-[#b00020]'
                  }
                >
                  {twinReport.verdict}
                </span>
                {twinReport.reason_code ? ` (${twinReport.reason_code})` : ''} · state_v
                {twinReport.state_version}
              </div>
              <span className="font-mono text-[10px] text-[#555]">
                action={twinReport.target_action} · canonical_writes={twinReport.canonical_writes} ·
                can_sign={String(twinReport.can_sign)}
              </span>
            </div>

            <div className="space-y-0.5 font-mono text-[11px] text-[#222]">
              <div className="break-all">
                <strong>state_rfc8785_sha256:</strong> {twinReport.state_rfc8785_sha256}
              </div>
              <div className="break-all">
                <strong>report_rfc8785_sha256:</strong> {twinReport.report_rfc8785_sha256}
              </div>
              {twinReport.shadow_canonical_sha256 && (
                <div className="break-all">
                  <strong>shadow_canonical_sha256:</strong> {twinReport.shadow_canonical_sha256}
                </div>
              )}
              <div>
                <strong>snapshot_age_hours:</strong> {String(twinReport.snapshot_age_hours)} /{' '}
                {twinReport.max_snapshot_age_hours}h · <strong>mcp_transport:</strong>{' '}
                {twinReport.mcp_transport}
              </div>
            </div>

            {twinReport.findings.length > 0 && (
              <div className="space-y-1">
                <div className="font-bold text-[#7a0016]">Findings &amp; Remediations</div>
                <ul className="m-0 list-disc space-y-1 pl-4 text-[11px] text-[#333]">
                  {twinReport.findings.map((f, idx) => (
                    <li key={`${f.code}-${idx}`}>
                      <strong>[{f.severity}] {f.code}:</strong> {f.message}{' '}
                      <span className="text-[#555]">Remediation: {f.remediation}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded border border-[#ddd] bg-[#f8f9fc] p-2">
                <div className="mb-1 text-[11px] font-bold text-[#1a1a2e]">
                  Dependencies ({twinReport.dependencies.length})
                </div>
                <ul className="m-0 space-y-0.5 pl-3 font-mono text-[10px] text-[#333]">
                  {twinReport.dependencies.map((d) => (
                    <li key={d.dep_id}>
                      <strong>{d.dep_id}</strong> [{d.status}]
                      {d.required ? ' (required)' : ' (optional)'}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded border border-[#ddd] bg-[#f8f9fc] p-2">
                <div className="mb-1 text-[11px] font-bold text-[#1a1a2e]">
                  Acceptance Criteria ({twinReport.acceptance_criteria.filter((a) => a.passed).length}
                  /{twinReport.acceptance_criteria.length} PASS)
                </div>
                <ul className="m-0 space-y-0.5 pl-3 font-mono text-[10px] text-[#333]">
                  {twinReport.acceptance_criteria.map((ac) => (
                    <li key={ac.criterion_id}>
                      <strong>{ac.criterion_id}</strong>: {ac.passed ? 'PASS' : 'FAIL'}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {twinReport.recommendations.length > 0 && (
              <div className="rounded border border-[#1a1a2e]/20 bg-[#f4f7fc] p-2 text-[11px] text-[#1a1a2e]">
                <strong>Recommendation:</strong> {twinReport.recommendations[0]}
              </div>
            )}
          </div>
        )}

        {savedOrgStates.length > 0 && (
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase text-[#555]">
              Versioned Organization States (Client IndexedDB · {STAGED_LOCAL_LABEL})
            </div>
            {savedOrgStates.slice(0, 5).map((st) => (
              <div
                key={st.id}
                className="rounded border border-[#ddd] bg-white p-2 font-mono text-[10px] text-[#333]"
              >
                <div>
                  <strong>v{st.state_version}</strong> · {st.verdict} · {st.target_action} ·{' '}
                  {st.fixed_snapshot_utc} · can_sign={String(st.can_sign)}
                </div>
                <div className="break-all text-[#555]">
                  state_sha256={st.state_rfc8785_sha256.slice(0, 20)}… · report_sha256=
                  {st.report_rfc8785_sha256.slice(0, 20)}…
                  {st.artifact_hashes.mcp_zip_sha256
                    ? ` · zip_sha256=${st.artifact_hashes.mcp_zip_sha256.slice(0, 16)}…`
                    : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 4 Persistent Coordination Ledger (Client-Local IndexedDB Below Boundary) */}
      <section className="muse-card space-y-2.5" aria-labelledby="coordination-ledger-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="coordination-ledger-heading" className="muse-h2 m-0">
              Persistent Coordination Ledger ({coordinationEntries.length})
            </h2>
          </div>
          {coordinationEntries.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearCoordination()}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border border-[#b00020] bg-white px-3 text-xs font-semibold text-[#b00020]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Ledger
            </button>
          )}
        </div>
        <p className="m-0 text-xs text-[#555]">
          Client-local IndexedDB coordination runtime ({STAGED_LOCAL_LABEL}, below boundary, zero
          canonical writes; re-validated on load).
        </p>
        {coordinationEntries.length === 0 ? (
          <p className="m-0 text-xs text-[#555]">
            No local coordination records yet. Run a preflight shadow, Step 5 package plan check, or
            prompt dispatch to log an RFC 8785 hashed entry locally.
          </p>
        ) : (
          <div className="space-y-1.5">
            {coordinationEntries.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="rounded-[6px] border border-[#ddd] bg-[#fdfdf8] p-2 font-mono text-[11px] text-[#222]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-1.5 py-0.5 text-[10px] font-bold text-[#5c4800]">
                    {entry.kind}
                  </span>
                  <strong>{entry.dispatch_id}</strong>
                  <span>· {entry.model_id}</span>
                  <span>· {entry.utc_timestamp}</span>
                </div>
                <div className="mt-1 break-words text-[#444]">{entry.summary}</div>
                <div className="mt-0.5 break-all text-[10px] text-[#555]">
                  entry_rfc8785_sha256={entry.entry_canonical_sha256.slice(0, 20)}… · refs(can=
                  {entry.canonical_ref_count}, staged={entry.staged_ref_count}) · can_sign=
                  {String(entry.can_sign)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </>}
    </div>
  );
};
