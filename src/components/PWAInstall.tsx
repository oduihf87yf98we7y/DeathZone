import { useEffect, useState } from 'react';
import { Check, Download, ExternalLink, WifiOff } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __dzInstallPrompt?: Event | null;
  }
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const ios = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return mq || ios;
}

function checkIsEmbedded(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return (window.__dzInstallPrompt as BeforeInstallPromptEvent | null) ?? null;
  });
  const [isStandalone, setIsStandalone] = useState<boolean>(checkIsStandalone);
  const [isEmbedded] = useState<boolean>(checkIsEmbedded);

  useEffect(() => {
    const syncPrompt = () => {
      const p = (window.__dzInstallPrompt as BeforeInstallPromptEvent | null) ?? null;
      setDeferredPrompt(p);
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__dzInstallPrompt = e;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      window.__dzInstallPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
    };
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsStandalone(true);
    };

    syncPrompt();
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('dz:install-ready', syncPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('dz:app-installed', onAppInstalled);
    mq?.addEventListener?.('change', onModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('dz:install-ready', syncPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('dz:app-installed', onAppInstalled);
      mq?.removeEventListener?.('change', onModeChange);
    };
  }, []);

  const triggerInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent =
      deferredPrompt ?? (window.__dzInstallPrompt as BeforeInstallPromptEvent | null) ?? null;
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    window.__dzInstallPrompt = null;
    setDeferredPrompt(null);
    if (outcome === 'accepted') {
      setIsStandalone(true);
    }
    return outcome;
  };

  return {
    canNativeInstall: Boolean(deferredPrompt),
    isStandalone,
    isEmbedded,
    triggerInstall,
  };
}

export function PWAInstallButton({ onHover }: { onHover?: () => void }) {
  const { canNativeInstall, isStandalone, isEmbedded, triggerInstall } = usePWAInstall();
  const [status, setStatus] = useState<'idle' | 'installing' | 'installed' | 'unavailable'>('idle');

  // Hide automatically when already running as an installed standalone app
  if (isStandalone) return null;

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.blur();
    if (canNativeInstall || (typeof window !== 'undefined' && window.__dzInstallPrompt)) {
      setStatus('installing');
      const outcome = await triggerInstall();
      if (outcome === 'accepted') {
        setStatus('installed');
      } else if (outcome === 'dismissed') {
        setStatus('idle');
      } else {
        setStatus('unavailable');
      }
      return;
    }
    setStatus('unavailable');
  };

  // If embedded inside an iframe where browsers block beforeinstallprompt, offer direct open in own tab
  if (isEmbedded && !canNativeInstall) {
    return (
      <a
        href={typeof window !== 'undefined' ? window.location.href : '/'}
        target="_blank"
        rel="noopener noreferrer"
        data-install-app="true"
        onMouseEnter={onHover}
        onClick={(e) => e.stopPropagation()}
        className="dz-menu-btn flex w-full items-center justify-center gap-2 rounded border border-emerald-900/80 bg-[#08120E]/95 px-6 py-2.5 text-xs font-black tracking-[0.2em] text-emerald-400 uppercase shadow-[0_6px_18px_rgba(0,0,0,0.85)] transition-all hover:border-emerald-500 hover:bg-[#0C1F17] hover:text-emerald-200 active:translate-y-px"
      >
        <ExternalLink className="h-3.5 w-3.5" />
        <span>Instalar App</span>
      </a>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1">
      <button
        type="button"
        data-install-app="true"
        disabled={status === 'installing'}
        onMouseEnter={onHover}
        onClick={handleClick}
        className="dz-menu-btn flex w-full items-center justify-center gap-2 rounded border border-emerald-900/80 bg-[#08120E]/95 px-6 py-2.5 text-xs font-black tracking-[0.2em] text-emerald-400 uppercase shadow-[0_6px_18px_rgba(0,0,0,0.85)] transition-all hover:border-emerald-500 hover:bg-[#0C1F17] hover:text-emerald-200 active:translate-y-px disabled:opacity-60"
      >
        {status === 'installed' ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        <span>{status === 'installed' ? 'Instalada' : 'Instalar App'}</span>
      </button>

      {status === 'unavailable' && (
        <div
          role="status"
          aria-live="polite"
          className="text-center text-[10px] font-bold tracking-wide text-amber-400"
        >
          Tu navegador no habilitó la instalación directa aquí.
        </div>
      )}
    </div>
  );
}

export function OfflineIndicator() {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-500/80 bg-[#1A1205]/95 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-300 uppercase shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Modo sin conexión</span>
    </div>
  );
}
