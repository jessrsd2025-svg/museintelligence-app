/**
 * Base path for the MuseIntelligence PWA when hosted on GitHub Pages.
 *
 * The PWA is deployed as a GitHub Pages *project site* at
 * https://jessrsd2025-svg.github.io/museintelligence-app/ — i.e. it lives
 * under the "/museintelligence-app" subpath, NOT at the domain root.
 * All in-app routes, asset fetches, the manifest and the service worker
 * must be prefixed with this base, or they resolve to the domain root
 * (jessrsd2025-svg.github.io) and 404.
 *
 * On a root-hosted origin (Cloudflare Pages, the AI Studio dev URL) the
 * base is "/" and these helpers are identity functions. Keep this file
 * as the single source of truth for the base; do not hard-code the
 * subpath anywhere else.
 */
export const APP_BASE = '/museintelligence-app';

/** Prefix a route/asset path with APP_BASE (idempotent). */
export function withBase(path: string): string {
  if (path.startsWith(APP_BASE)) return path;
  if (path === '/') return `${APP_BASE}/`;
  return `${APP_BASE}${path}`;
}

/** Strip APP_BASE from a location pathname before route matching. */
export function stripBase(pathname: string): string {
  if (pathname === APP_BASE || pathname === `${APP_BASE}/`) return '/';
  if (pathname.startsWith(`${APP_BASE}/`)) return pathname.slice(APP_BASE.length);
  return pathname;
}
