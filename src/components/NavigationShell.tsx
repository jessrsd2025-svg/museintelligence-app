import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  CheckSquare,
  Download,
  FileCode2,
  FileText,
  GitBranch,
  LayoutDashboard,
  Link2,
  ShieldAlert,
  Terminal,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { EPISTEMIC_FOOTER } from '../data/appData';

export type MainRouteKey =
  | 'dashboard'
  | 'documents'
  | 'renderings'
  | 'provenance'
  | 'quarantine'
  | 'gates'
  | 'market'
  | 'github'
  | 'library'
  | 'prompt';

export const BOTTOM_TABS: Array<{
  key: Exclude<MainRouteKey, 'library' | 'prompt'>;
  path: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { key: 'dashboard', path: '/', label: 'Dashboard', Icon: LayoutDashboard },
  { key: 'documents', path: '/documents', label: 'Documents', Icon: FileText },
  { key: 'renderings', path: '/renderings', label: 'Renderings', Icon: FileCode2 },
  { key: 'provenance', path: '/provenance', label: 'Provenance', Icon: Link2 },
  { key: 'quarantine', path: '/quarantine', label: 'Quarantine', Icon: ShieldAlert },
  { key: 'gates', path: '/gates', label: 'Gates', Icon: CheckSquare },
  { key: 'market', path: '/market', label: 'Market', Icon: TrendingUp },
  { key: 'github', path: '/github', label: 'GitHub', Icon: GitBranch },
];

interface NavigationShellProps {
  activeRoute: MainRouteKey;
  onNavigate: (path: string) => void;
  isOnline: boolean;
  isInstallable: boolean;
  swRegistered: boolean;
  onInstall: () => Promise<boolean>;
  children: React.ReactNode;
}

export const NavigationShell: React.FC<NavigationShellProps> = ({
  activeRoute,
  onNavigate,
  isOnline,
  isInstallable,
  swRegistered,
  onInstall,
  children,
}) => {
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    if (activeTabRef.current) {
      activeTabRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeRoute]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="min-h-dvh bg-[#fdfdf8] text-[#1a1a1a]">
      {/* Fixed/Sticky Top Bar */}
      <header className="muse-top-bar sticky top-0 z-30 border-b border-[#2c2c4a]">
        <div className="mx-auto flex max-w-[900px] items-center justify-between gap-2 px-4 py-1.5">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="inline-flex min-h-[44px] items-center text-[17px] font-bold tracking-tight text-[#fdfdf8] no-underline"
          >
            MuseIntelligence ICD203
          </a>

          <div className="flex items-center gap-2">
            {isInstallable && swRegistered && (
              <button
                type="button"
                onClick={() => void onInstall()}
                aria-label="Install MuseIntelligence"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-[#9ecbff] px-2.5 text-sm font-semibold text-[#9ecbff]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <a
              href="/prompt"
              onClick={(e) => handleLinkClick(e, '/prompt')}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-[6px] px-3 text-sm font-semibold no-underline ${
                activeRoute === 'prompt'
                  ? 'bg-[#9ecbff] text-[#1a1a2e]'
                  : 'border border-[#9ecbff]/50 text-[#9ecbff]'
              }`}
            >
              <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Prompt</span>
            </a>

            <a
              href="/library"
              onClick={(e) => handleLinkClick(e, '/library')}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-[6px] px-3 text-sm font-semibold no-underline ${
                activeRoute === 'library'
                  ? 'bg-[#9ecbff] text-[#1a1a2e]'
                  : 'border border-[#9ecbff]/50 text-[#9ecbff]'
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Library</span>
            </a>
          </div>
        </div>
      </header>

      {/* Global Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          className="border-b border-[#8a6d00] bg-[#fff8dc] px-4 py-2 text-sm font-medium text-[#5c4800]"
        >
          <div className="mx-auto flex max-w-[900px] items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-[#8a6d00]" aria-hidden="true" />
            <span>
              Offline mode — app shell, Library index, and previously opened documents remain available.
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="muse-main-pad mx-auto max-w-[900px] px-4 pt-4">
        {children}

        {/* Epistemic Footer on every page (§5) */}
        <footer className="mt-6 border-t border-[#ccc] pt-3 pb-2 text-sm text-[#444]">
          <p className="m-0">{EPISTEMIC_FOOTER}</p>
        </footer>
      </main>

      {/* Fixed Thumb-Reach Bottom Tab Bar — 8 pages in exact order (§2.9) */}
      <nav
        aria-label="Primary 8-page navigation"
        className="muse-bottom-nav fixed right-0 bottom-0 left-0 z-30 border-t border-[#2c2c4a]"
      >
        <div className="muse-tab-strip mx-auto flex max-w-[900px] items-center gap-2 overflow-x-auto px-2 py-1.5 sm:justify-between">
          {BOTTOM_TABS.map(({ key, path, label, Icon }) => {
            const isActive = activeRoute === key;
            return (
              <a
                key={key}
                ref={isActive ? activeTabRef : undefined}
                href={path}
                onClick={(e) => handleLinkClick(e, path)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[48px] min-w-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[6px] px-2 py-1 text-[11px] font-semibold no-underline transition-colors ${
                  isActive
                    ? 'bg-[#9ecbff] text-[#1a1a2e]'
                    : 'text-[#9ecbff] hover:bg-[#262645]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
