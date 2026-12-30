/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { MainRouteKey, NavigationShell } from './components/NavigationShell';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { RenderingsPage } from './pages/RenderingsPage';
import { ProvenancePage } from './pages/ProvenancePage';
import { QuarantinePage } from './pages/QuarantinePage';
import { GatesPage } from './pages/GatesPage';
import { MarketPage } from './pages/MarketPage';
import { GitHubPage } from './pages/GitHubPage';
import { LibraryPage } from './pages/LibraryPage';
import { PromptWindowPage } from './pages/PromptWindowPage';
import { QUARANTINED_CLAIMS, QuarantinedClaim } from './data/appData';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';

import { landingFor } from './components/Earthbound';

interface ParsedLocation {
  route: MainRouteKey;
  selectedDocId: string | null;
  initialPromptQuery: string | null;
}

function parseLocation(pathname: string, search: string): ParsedLocation {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/') return { route: 'dashboard', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/documents') return { route: 'documents', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/renderings') return { route: 'renderings', selectedDocId: null, initialPromptQuery: null };
  if (clean.startsWith('/renderings/')) {
    const rawName = clean.slice('/renderings/'.length);
    let fileName = rawName;
    try {
      fileName = decodeURIComponent(rawName);
    } catch {
      fileName = rawName;
    }
    return {
      route: 'library',
      selectedDocId: `app:data/renderings/${fileName}`,
      initialPromptQuery: null,
    };
  }
  if (clean === '/provenance') return { route: 'provenance', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/quarantine') return { route: 'quarantine', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/gates') return { route: 'gates', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/market') return { route: 'market', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/github') return { route: 'github', selectedDocId: null, initialPromptQuery: null };
  if (clean === '/prompt') {
    return {
      route: 'prompt',
      selectedDocId: null,
      initialPromptQuery: params.get('q'),
    };
  }
  if (clean === '/library' || clean === '/library/doc') {
    return {
      route: 'library',
      selectedDocId: params.get('id'),
      initialPromptQuery: null,
    };
  }

  return { route: 'dashboard', selectedDocId: null, initialPromptQuery: null };
}

export default function App() {
  const [loc, setLoc] = useState<ParsedLocation>(() =>
    parseLocation(window.location.pathname, window.location.search)
  );
  const [swRegistered, setSwRegistered] = useState(false);
  const [sessionQuarantined, setSessionQuarantined] = useState<QuarantinedClaim[]>([]);

  const plate = loc.selectedDocId ? undefined : landingFor(loc.route);
  const landing = (loc.route === 'documents' || loc.route === 'gates' ||
    loc.route === 'market' || loc.route === 'github') ? loc.route : undefined;
  const isOnline = useOnlineStatus();
  const { isInstallable, showIOSHint, install, dismissIOSHint } = usePWAInstall();

  // Register Service Worker from app root (/sw.js, scope: '/') per §3.2
  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      console.warn('[MuseIntelligence PWA] Service Worker not supported in this browser.');
      return;
    }

    let active = true;
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        console.info(
          '[MuseIntelligence PWA] Service Worker registered successfully. Scope:',
          registration.scope
        );
        if (active) setSwRegistered(true);
      })
      .catch((error) => {
        console.warn(
          '[MuseIntelligence PWA] Service Worker registration failed; degrading gracefully to normal web mode:',
          error
        );
        if (active) setSwRegistered(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Listen for browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setLoc(parseLocation(window.location.pathname, window.location.search));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((targetPath: string) => {
    const url = new URL(targetPath, window.location.origin);
    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setLoc(parseLocation(url.pathname, url.search));
    window.scrollTo({ top: 0 });
  }, []);

  const handleQuarantineSubmission = useCallback((claim: QuarantinedClaim) => {
    setSessionQuarantined((prev) => [claim, ...prev]);
  }, []);

  return (
    <NavigationShell
      activeRoute={loc.route}
      onNavigate={navigate}
      isOnline={isOnline}
      isInstallable={isInstallable}
      swRegistered={swRegistered}
      onInstall={install}
    >
      {(plate || landing) && (
        <PromptWindowPage key={loc.route} home plate={plate} landing={landing}
          onNavigate={navigate} onQuarantineSubmission={handleQuarantineSubmission}
          isOnline={isOnline} />
      )}
      {loc.route === 'dashboard' && (
        <>
        <PromptWindowPage
          home
          onNavigate={navigate}
          onQuarantineSubmission={handleQuarantineSubmission}
          isOnline={isOnline}
        />
        <DashboardPage
          onNavigate={navigate}
          isOnline={isOnline}
          quarantinedCount={QUARANTINED_CLAIMS.length + sessionQuarantined.length}
          isInstallable={isInstallable}
          showIOSHint={showIOSHint}
          swRegistered={swRegistered}
          onInstall={install}
          onDismissIOSHint={dismissIOSHint}
        />
        </>
      )}
      {loc.route === 'documents' && (
        <DocumentsPage
          onNavigate={navigate}
          onQuarantineSubmission={handleQuarantineSubmission}
        />
      )}
      {loc.route === 'renderings' && <RenderingsPage onNavigate={navigate} />}
      {loc.route === 'provenance' && <ProvenancePage />}
      {loc.route === 'quarantine' && (
        <QuarantinePage sessionQuarantined={sessionQuarantined} />
      )}
      {loc.route === 'gates' && <GatesPage isOnline={isOnline} />}
      {loc.route === 'market' && (
        <MarketPage
          onNavigate={navigate}
          onQuarantineSubmission={handleQuarantineSubmission}
        />
      )}
      {loc.route === 'github' && <GitHubPage isOnline={isOnline} />}
      {loc.route === 'library' && (
        <LibraryPage
          selectedDocId={loc.selectedDocId}
          onNavigate={navigate}
          isOnline={isOnline}
        />
      )}
      {loc.route === 'prompt' && (
        <PromptWindowPage
          onNavigate={navigate}
          onQuarantineSubmission={handleQuarantineSubmission}
          isOnline={isOnline}
          initialQuery={loc.initialPromptQuery}
        />
      )}
    </NavigationShell>
  );
}
