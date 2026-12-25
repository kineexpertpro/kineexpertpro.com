import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'full'
            ? 'inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163A5D] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="h-3.5 w-3.5" />
        Installer l’application
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Smartphone className="h-3.5 w-3.5" />
          Installer sur iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-base font-semibold text-[#0F2942]">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Fermer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
                <li>Appuyez sur le bouton Partager dans la barre Safari.</li>
                <li>Faites défiler puis sélectionnez Sur l’écran d’accueil.</li>
                <li>Validez en appuyant sur Ajouter.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0F2942] py-2 text-sm font-medium text-white hover:bg-[#163A5D] transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm">
      <WifiOff className="h-3.5 w-3.5 text-amber-700" />
      Mode hors ligne — Données en cache utilisées.
    </div>
  );
};

const INSTALL_BANNER_DISMISSED_KEY = 'kine_install_banner_dismissed';

export const MobileInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY);
      if (saved === '1') {
        setDismissed(true);
        return;
      }
    } catch {
      // ignore storage errors
    }
    const isMobileViewport = window.matchMedia('(max-width: 767px)').matches;
    if (isMobileViewport) {
      setDismissed(false);
    }
  }, []);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="no-print md:hidden fixed bottom-[72px] inset-x-3 z-40 rounded-xl border border-teal-200 bg-[#0B132B] text-white p-3.5 shadow-xl flex items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/20 text-teal-300 shrink-0 mt-0.5">
          <Smartphone className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">
            Installer KinéExpert Pro
          </p>
          <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
            {isIOS
              ? 'Safari : appuyez sur Partager puis « Sur l’écran d’accueil ».'
              : 'Ajoutez l’application sur votre écran d’accueil pour un accès direct.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isInstallable && (
          <button
            type="button"
            onClick={async () => {
              const ok = await install();
              if (ok) handleDismiss();
            }}
            className="rounded-lg bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            Installer
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Fermer la bannière"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
