import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronRight, Clock, ExternalLink, ShieldAlert } from 'lucide-react';
import {
  BUNDLED_LIVE_FEED,
  LoadedLiveFeed,
  loadLiveFeedSnapshot,
} from '../data/liveFeedData';

interface LiveFeedSectionProps {
  onNavigate: (path: string) => void;
  isOnline: boolean;
}

function formatCachedTimestamp(iso: string | null): string {
  if (!iso) return 'previously cached';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const LiveFeedSection: React.FC<LiveFeedSectionProps> = ({
  onNavigate,
  isOnline,
}) => {
  const [feedState, setFeedState] = useState<LoadedLiveFeed>({
    snapshot: BUNDLED_LIVE_FEED,
    source: isOnline ? 'network' : 'bundled',
    cachedAt: null,
  });

  useEffect(() => {
    let active = true;
    loadLiveFeedSnapshot().then((result) => {
      if (active) {
        setFeedState(result);
      }
    });
    return () => {
      active = false;
    };
  }, [isOnline]);

  const { snapshot, source, cachedAt } = feedState;
  const showCacheLabel = source === 'cache' || source === 'bundled' || !isOnline;

  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section
      className="mb-4 space-y-3"
      aria-labelledby="live-feed-heading"
    >
      {/* Header card */}
      <div className="muse-card border-[#1a1a2e] bg-[#f8f9fc]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="live-feed-heading" className="muse-h2 m-0">
            Live Feed — Daily Snapshot
          </h2>
          <span className="inline-block rounded border border-[#1a1a2e] bg-[#eef2f8] px-2 py-0.5 text-xs font-bold text-[#1a1a2e]">
            SENTIMENT_ONLY · DAILY
          </span>
        </div>

        <p className="m-0 mt-1.5 text-sm font-semibold text-[#1a1a2e]">
          {snapshot.last_updated}
        </p>
        <p className="m-0 mt-0.5 text-xs text-[#444]">
          Next refresh: {snapshot.next_refresh} · Refreshed once a day (never a live tick or price
          widget). Read-only observation.
        </p>

        {showCacheLabel && (
          <div
            role="status"
            className="mt-2 flex items-start gap-1.5 rounded-[6px] border border-[#8a6d00]/50 bg-[#fffdf2] px-2.5 py-1.5 text-xs font-semibold text-[#5c4800]"
          >
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a6d00]" aria-hidden="true" />
            <span>
              {source === 'bundled'
                ? `Served from offline bundled snapshot (${formatCachedTimestamp(
                    cachedAt || snapshot.snapshot_timestamp_utc
                  )}).`
                : `Served from offline cache (cached ${formatCachedTimestamp(cachedAt)}).`}
            </span>
          </div>
        )}
      </div>

      {/* Snapshot group cards (single-column, one per group) */}
      {snapshot.groups.map((group) => (
        <article
          key={group.id}
          className="muse-card"
          aria-labelledby={`feed-card-${group.id}`}
        >
          <h3
            id={`feed-card-${group.id}`}
            className="m-0 mb-2 text-base font-bold text-[#1a1a2e]"
          >
            {group.title}
          </h3>
          {group.items.length === 1 ? (
            <p className="m-0 text-base leading-relaxed text-[#1a1a1a]">
              {group.items[0]}
            </p>
          ) : (
            <ul className="m-0 list-disc space-y-2 pl-5 text-base leading-relaxed text-[#1a1a1a]">
              {group.items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </article>
      ))}

      {/* Card 5 — Stablecoin snapshot (compact 5W1H list, not a wide table) */}
      <article className="muse-card" aria-labelledby="feed-card-stablecoin">
        <h3
          id="feed-card-stablecoin"
          className="m-0 mb-2 text-base font-bold text-[#1a1a2e]"
        >
          {snapshot.stablecoin_snapshot.title}
        </h3>
        <dl className="m-0 space-y-2 text-base leading-relaxed text-[#1a1a1a]">
          {snapshot.stablecoin_snapshot.entries.map((entry) => (
            <div
              key={entry.label}
              className="border-b border-[#ecece4] pb-2 last:border-b-0 last:pb-0"
            >
              <dt className="inline font-bold text-[#1a1a2e]">{entry.label}: </dt>
              <dd className="m-0 inline text-[#1a1a1a]">{entry.text}</dd>
            </div>
          ))}
        </dl>
      </article>

      {/* Scope note */}
      <div
        className="muse-card border-[#8a6d00]/50 bg-[#fffdf2] text-sm text-[#1a1a1a]"
        role="note"
        aria-label="Live Feed scope note"
      >
        <div className="flex items-start gap-2">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6d00]"
            aria-hidden="true"
          />
          <p className="m-0 leading-relaxed">{snapshot.scope_note}</p>
        </div>
      </div>

      {/* Links out */}
      <div className="muse-card space-y-3" aria-labelledby="live-feed-links-heading">
        <h3
          id="live-feed-links-heading"
          className="m-0 text-sm font-bold uppercase tracking-wide text-[#1a1a2e]"
        >
          Links &amp; Public Documentation
        </h3>

        <a
          href="/library"
          onClick={(e) => go(e, '/library')}
          className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-base font-semibold text-[#9ecbff] no-underline"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            App Library (all 605 documents)
          </span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>

        <div>
          <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[#555]">
            MuseIntelligence Blog
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {snapshot.links.blog.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center justify-between rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#0f4c81] no-underline"
              >
                <span>{link.label}</span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>

        <div>
          <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[#555]">
            Public documentation
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {snapshot.links.documentation.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center justify-between rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#0f4c81] no-underline"
              >
                <span>{link.label}</span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
