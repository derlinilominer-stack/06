import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../pwa/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => {
          void handleClick();
        }}
        title={
          isInstallable
            ? 'Install Iron Horizon App on this device'
            : isIOS
              ? 'How to install on iPhone / iPad'
              : 'Install Android App / Offline PWA'
        }
        className={
          className ||
          `hoi-btn px-2.5 py-1.5 sm:px-3 sm:py-2 min-h-[38px] sm:min-h-0 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider text-sky-300 border-sky-500/60 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : isInstallable ? 'Install App' : isIOS ? 'Install iOS' : 'Android App'}</span>
      </button>

      {showGuideModal && (
        <div
          data-testid="pwa-install-guide-modal"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 bg-black/80"
        >
          <div className="w-full max-w-md hoi-panel-brass rounded-none overflow-hidden text-xs">
            <div className="px-4 py-3 hoi-header flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-base font-bold uppercase tracking-wider text-slate-100">
                  Install Iron Horizon App
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Install Guide"
                onClick={() => setShowGuideModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-slate-300 leading-relaxed">
              {isIOS ? (
                <div className="hoi-well p-3 space-y-1.5">
                  <div className="font-display text-xs font-bold uppercase text-amber-300">
                    iPhone / iPad (Safari)
                  </div>
                  <p>1. Tap the <strong>Share</strong> button in the Safari toolbar.</p>
                  <p>2. Scroll down and tap <strong>Add to Home Screen</strong> to launch fullscreen offline.</p>
                </div>
              ) : (
                <div className="hoi-well p-3 space-y-1.5">
                  <div className="font-display text-xs font-bold uppercase text-emerald-300">
                    {isAndroid ? 'Android Chrome / WebAPK Standalone' : 'Android & Desktop Standalone App'}
                  </div>
                  <p>
                    1. Open the app in a standalone browser tab (Chrome / Edge on Android or desktop).
                  </p>
                  <p>
                    2. Tap browser menu <strong>(&#8942;) &rarr; Install app / Add to Home screen</strong> to package an Android WebAPK with offline map caching.
                  </p>
                </div>
              )}

              <div className="hoi-well p-3 space-y-1 text-[11px] text-slate-400">
                <div className="font-semibold text-slate-200 uppercase">Offline &amp; Galaxy A06 Ready</div>
                <p>
                  Map borders, textures, and icons cache locally via Service Worker. Enable <strong>Android Touch</strong> + <strong>Potato / A06</strong> preset for maximum battery life and smooth FPS.
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="hoi-btn-brass px-4 py-2 min-h-[40px] font-display font-bold uppercase tracking-wider cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
