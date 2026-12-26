export interface LiveFeedGroup {
  id: string;
  title: string;
  items: string[];
}

export interface Stablecoin5W1HEntry {
  label: 'Who' | 'What' | 'When' | 'Where' | 'How' | 'Why';
  text: string;
}

export interface LiveFeedExternalLink {
  label: string;
  url: string;
}

export interface LiveFeedSnapshot {
  schema_version: string;
  epistemic_tag: string;
  tool_id: string;
  last_updated: string;
  next_refresh: string;
  snapshot_timestamp_utc: string;
  groups: LiveFeedGroup[];
  stablecoin_snapshot: {
    title: string;
    entries: Stablecoin5W1HEntry[];
  };
  scope_note: string;
  links: {
    blog: LiveFeedExternalLink[];
    documentation: LiveFeedExternalLink[];
  };
}

export interface LoadedLiveFeed {
  snapshot: LiveFeedSnapshot;
  source: 'network' | 'cache' | 'bundled';
  cachedAt: string | null;
}

const DATA_CACHE_NAME = 'museintelligence-data-v1';
const LIVE_FEED_URL = '/data/live-feed.json';
const CACHED_AT_STORAGE_KEY = 'museintelligence_live_feed_cached_at_v1';

export const BUNDLED_LIVE_FEED: LiveFeedSnapshot = {
  schema_version: '1.0',
  epistemic_tag: 'SENTIMENT_ONLY',
  tool_id: 'TOOL-MKT-01',
  last_updated: 'Last updated: Dec 7, 2026 — 09:00 CST daily tracker run',
  next_refresh: 'Dec 8, 2026 09:00 CST',
  snapshot_timestamp_utc: '2026-12-07T15:00:00Z',
  groups: [
    {
      id: 'chainlink-dtcc',
      title: 'Chainlink + DTCC',
      items: [
        "First 23/5 overnight session opened Sun Dec 6, 9:00pm ET — Nasdaq systems normal, no new halts (MLQ.ai check of Nasdaq status page, 9:38pm ET). Nvidia most active at ~2.76M shares by 9:39pm ET, $136.80 vs Friday's $138.63 close; spreads ~4x wider than regular hours. No exchange-published total overnight volume yet.",
        'Chainlink Data Streams added new feeds Dec 7, 08:07 CST (docs.chain.link changelog): XAU/USD, XAG/USD, GOOGL, AAPL, NVDA, TSLA, MSFT, MSTR, HOOD, CRCL and more, many with Regular / Extended / Overnight Hours variants; Early Access on Bob, Linea, Unichain.',
        "No new DTCC announcement. Collateral AppChain timeline unchanged: Q4 2026 production target vs 'early next year' vs H1 2027 (Pickett).",
      ],
    },
    {
      id: 'buidl-treasuries',
      title: 'BUIDL / tokenized Treasuries',
      items: [
        'BUIDL $1.66B, flat for a third straight day, 9 chains (Castle Labs, Dec 7). 12 largest tokenized Treasury/MM funds $12.00B, unchanged. USDY $2.36B, USYC $2.23B.',
        'Amundi SAFO $2.2B euro share class passed BUIDL in the tokenized-fund ranking — ranking context only, different product (overnight swap fund).',
      ],
    },
    {
      id: 'polymarket',
      title: 'Polymarket',
      items: ['No new Polymarket item in the last 24 hours.'],
    },
    {
      id: 'crypto-algorithms',
      title: 'Crypto algorithms',
      items: [
        "OpenAI + Anthropic joint statement Dec 5 (anthropic.com): researchers at both labs separately found weaknesses in some internet cryptography while testing unreleased models; the weaknesses do NOT affect NIST's post-quantum standards and are not an immediate threat; unrelated to Anthropic's Nov 30 lattice papers; no algorithm named; both labs accelerating their own PQC migrations to H1 2027.",
        'CIRG: still exactly one statement (verified live Dec 7). No FIPS 206/207 draft. EO 14412 clocks unchanged — FAR rule due Dec 19, 2026.',
      ],
    },
  ],
  stablecoin_snapshot: {
    title: 'Stablecoin snapshot',
    entries: [
      {
        label: 'Who',
        text: 'USDT ~59% and USDC ~24% of stablecoin supply (DefiLlama, Aug 13, 2026).',
      },
      {
        label: 'What',
        text: 'USD-pegged token, 100% reserve-backed; under the GENIUS Act (signed July 18, 2025; effective January 18, 2027) a payment stablecoin must hold 100% reserve backing, redeem daily at par, publish monthly attestations.',
      },
      {
        label: 'When',
        text: 'GENIUS Act signed July 18, 2025, effective Jan 18, 2027; market supply ~$308B (Aug 13, 2026, DefiLlama); Citi base case $1.9T by 2030.',
      },
      {
        label: 'Where',
        text: 'on-chain, exchanges, DeFi, tokenized-fund settlement.',
      },
      {
        label: 'How',
        text: 'exchange or on-chain acquisition, wallet holding, redemption at par — observed, never executed.',
      },
      {
        label: 'Why',
        text: 'stable value, 24/7 settlement, collateral use (only ~6% of $46B in tokenized assets used as collateral today — RedStone estimate, Dec 2, 2026, not DTCC data), DeFi access.',
      },
    ],
  },
  scope_note:
    'SENTIMENT_ONLY (TOOL-MKT-01). Observation only. Market signals, never event evidence, never a causal claim, never trading advice, never a trade. All claims SOURCE_REPORTED until Human Supervisor sign-off at Gate E3.',
  links: {
    blog: [
      {
        label: 'Blog Live Feed',
        url: 'https://jessrsdincyahoocom.wordpress.com/live-feed/',
      },
      {
        label: 'Buyer Tools',
        url: 'https://jessrsdincyahoocom.wordpress.com/buyer-tools/',
      },
      {
        label: 'Trading Tools',
        url: 'https://jessrsdincyahoocom.wordpress.com/trading-tools/',
      },
    ],
    documentation: [
      {
        label: 'Chainlink docs',
        url: 'https://docs.chain.link',
      },
      {
        label: 'Polymarket',
        url: 'https://polymarket.com',
      },
      {
        label: 'Castle Labs',
        url: 'https://castlelabs.io',
      },
      {
        label: 'Chronicle Labs',
        url: 'https://chroniclelabs.org',
      },
    ],
  },
};

function readStoredCachedAt(): string | null {
  try {
    return localStorage.getItem(CACHED_AT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredCachedAt(ts: string): void {
  try {
    localStorage.setItem(CACHED_AT_STORAGE_KEY, ts);
  } catch {
    // Ignore storage quota errors (e.g. private browsing)
  }
}

function isValidSnapshot(value: unknown): value is LiveFeedSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<LiveFeedSnapshot>;
  return (
    typeof obj.last_updated === 'string' &&
    typeof obj.next_refresh === 'string' &&
    Array.isArray(obj.groups) &&
    Boolean(obj.stablecoin_snapshot && Array.isArray(obj.stablecoin_snapshot.entries)) &&
    typeof obj.scope_note === 'string'
  );
}

export async function loadLiveFeedSnapshot(): Promise<LoadedLiveFeed> {
  const nowIso = new Date().toISOString();

  try {
    const response = await fetch(LIVE_FEED_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading live feed`);
    }
    const rawText = await response.text();
    const parsed = JSON.parse(rawText) as unknown;
    if (!isValidSnapshot(parsed)) {
      throw new Error('Malformed live-feed.json payload');
    }

    const swFromCache = response.headers.get('X-Muse-From-Cache') === 'true';
    const swCachedAt = response.headers.get('X-Muse-Cached-At');
    const cachedAt = swCachedAt || (swFromCache ? readStoredCachedAt() : nowIso) || nowIso;

    if (!swFromCache) {
      writeStoredCachedAt(cachedAt);
      // Persist directly in DATA_CACHE so offline reads still work before SW claims control
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(DATA_CACHE_NAME);
          const headers = new Headers({
            'Content-Type': 'application/json; charset=utf-8',
            'X-Muse-Cached-At': cachedAt,
          });
          await cache.put(LIVE_FEED_URL, new Response(rawText, { status: 200, headers }));
        } catch {
          // Ignore Cache Storage errors
        }
      }
    }

    const servedFromCache = swFromCache || !navigator.onLine;
    return {
      snapshot: parsed,
      source: servedFromCache ? 'cache' : 'network',
      cachedAt,
    };
  } catch {
    // Direct Cache Storage check before falling back to bundled copy
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(DATA_CACHE_NAME);
        const cached = await cache.match(LIVE_FEED_URL);
        if (cached) {
          const parsed = (await cached.json()) as unknown;
          if (isValidSnapshot(parsed)) {
            const cachedAt =
              cached.headers.get('X-Muse-Cached-At') || readStoredCachedAt() || null;
            return {
              snapshot: parsed,
              source: 'cache',
              cachedAt,
            };
          }
        }
      } catch {
        // Ignore Cache Storage read errors
      }
    }

    return {
      snapshot: BUNDLED_LIVE_FEED,
      source: 'bundled',
      cachedAt: readStoredCachedAt() || BUNDLED_LIVE_FEED.snapshot_timestamp_utc,
    };
  }
}
