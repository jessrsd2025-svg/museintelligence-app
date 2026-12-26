import React from 'react';
import { Download, Share, X } from 'lucide-react';

interface PWAInstallBannerProps {
  isInstallable: boolean;
  showIOSHint: boolean;
  swRegistered: boolean;
  onInstall: () => Promise<boolean>;
  onDismissIOSHint: () => void;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  isInstallable,
  showIOSHint,
  swRegistered,
  onInstall,
  onDismissIOSHint,
}) => {
  // Android / Chromium native beforeinstallprompt — never show a broken prompt if SW failed
  if (isInstallable && swRegistered) {
    return (
      <div className="muse-card mb-4 border-[#1a1a2e] bg-[#f4f7fc]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="m-0 font-bold text-[#1a1a2e]">Install MuseIntelligence</p>
            <p className="m-0 mt-1 text-sm text-[#333]">
              Add to your home screen for standalone full-screen launch and offline reading. Free, no account required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onInstall()}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[#1a1a2e] px-4 py-2.5 text-base font-semibold text-[#fdfdf8] hover:opacity-95 active:opacity-90"
          >
            <Download className="h-5 w-5 text-[#9ecbff]" aria-hidden="true" />
            Install MuseIntelligence
          </button>
        </div>
      </div>
    );
  }

  // iPhone / iPad Safari — no fake install button; dismissible Share > Add to Home Screen card
  if (showIOSHint) {
    return (
      <div className="muse-card mb-4 border-[#1a1a2e] bg-[#f4f7fc]" role="region" aria-label="iOS install instructions">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Share className="mt-1 h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
            <div>
              <p className="m-0 font-bold text-[#1a1a2e]">Install on iPhone / iPad</p>
              <p className="m-0 mt-1 text-sm text-[#1a1a1a]">
                To install: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissIOSHint}
            aria-label="Dismiss iOS install hint"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[6px] border border-[#ccc] bg-white text-[#1a1a1a]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
