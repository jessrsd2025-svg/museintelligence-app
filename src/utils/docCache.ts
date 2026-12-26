import { buildRawGitHubUrl, LibraryDocEntry } from '../data/libraryCatalog';
import { parseStrictJsonFailClosed, stripCallerVerifiedFact } from './canonicalJson';

const DOCS_CACHE_NAME = 'museintelligence-docs-v1';
const META_STORAGE_KEY = 'museintelligence_cached_docs_v1';

export interface CachedDocMeta {
  docId: string;
  cachedAt: string;
  bytes: number;
}

export interface FetchedDocumentResult {
  content: string;
  fromCache: boolean;
  cachedAt: string;
  bytes: number;
}

export function getCachedDocsIndex(): Record<string, CachedDocMeta> {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = parseStrictJsonFailClosed(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const cleaned: Record<string, CachedDocMeta> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const entry = val as Record<string, unknown>;
      if (
        typeof entry.docId === 'string' &&
        typeof entry.cachedAt === 'string' &&
        typeof entry.bytes === 'number' &&
        Number.isFinite(entry.bytes) &&
        entry.bytes >= 0
      ) {
        cleaned[key] = {
          docId: stripCallerVerifiedFact(entry.docId).cleaned,
          cachedAt: stripCallerVerifiedFact(entry.cachedAt).cleaned,
          bytes: entry.bytes,
        };
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function recordCachedDoc(docId: string, cachedAt: string, bytes: number): void {
  try {
    const current = getCachedDocsIndex();
    current[docId] = { docId, cachedAt, bytes };
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors (e.g. private browsing)
  }
}

export async function fetchDocumentWithCacheOnOpen(
  doc: LibraryDocEntry
): Promise<FetchedDocumentResult> {
  const url = buildRawGitHubUrl(doc);
  const nowIso = new Date().toISOString();

  // Attempt network fetch first when online; service worker also intercepts & caches on open
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${doc.path}`);
    }
    const content = await response.text();
    const bytes = new TextEncoder().encode(content).byteLength;
    const swFromCache = response.headers.get('X-Muse-From-Cache') === 'true';
    const swCachedAt = response.headers.get('X-Muse-Cached-At');
    const cachedAt = swCachedAt || nowIso;

    // Also persist in Cache Storage directly so offline reads work even on first visit before SW claims control
    if (!swFromCache) {
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(DOCS_CACHE_NAME);
          const headers = new Headers({
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Muse-Cached-At': cachedAt,
          });
          await cache.put(url, new Response(content, { status: 200, headers }));
        } catch {
          // Cache Storage unavailable or quota exceeded
        }
      }

      recordCachedDoc(doc.id, cachedAt, bytes);
    }

    return {
      content,
      fromCache: swFromCache || !navigator.onLine,
      cachedAt,
      bytes,
    };
  } catch (networkErr) {
    // Offline fallback: read from Cache Storage if previously opened
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(DOCS_CACHE_NAME);
        const cached = await cache.match(url);
        if (cached) {
          const content = await cached.text();
          const bytes = new TextEncoder().encode(content).byteLength;
          const meta = getCachedDocsIndex()[doc.id];
          const cachedAt = cached.headers.get('X-Muse-Cached-At') || meta?.cachedAt || 'Unknown time';
          return {
            content,
            fromCache: true,
            cachedAt,
            bytes,
          };
        }
      } catch {
        // Ignore cache read error
      }
    }
    throw networkErr instanceof Error
      ? networkErr
      : new Error('Unable to load document while offline.');
  }
}
