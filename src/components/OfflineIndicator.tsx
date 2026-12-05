import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../pwa/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      data-testid="offline-indicator"
      className="fixed bottom-2 left-2 z-[60] px-2.5 py-1.5 hoi-panel border-amber-500/70 text-[11px] font-mono-num font-semibold text-amber-200 flex items-center gap-1.5 pointer-events-none select-none"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Cached Assets Active</span>
    </div>
  );
};
