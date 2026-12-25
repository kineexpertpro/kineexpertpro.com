import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  QrCode,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';

interface ShareAppModalProps {
  onClose: () => void;
  inviteCode?: string;
  trialLabel?: string;
  note?: string;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({
  onClose,
  inviteCode,
  trialLabel,
  note,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://kineexpert.pro';
    if (inviteCode) {
      return `${origin}/?invite=${encodeURIComponent(inviteCode)}`;
    }
    return origin;
  }, [inviteCode]);

  const shareMessage = useMemo(() => {
    if (inviteCode) {
      const duration = trialLabel ? ` (${trialLabel})` : '';
      return `Bonjour,\n\nJe vous invite à rejoindre KinéExpert Pro${duration}, notre plateforme clinique complète de kinésithérapie (bilan en 7 étapes, goniométrie, Daniels, rapports PDF/Word et suivi des séances).\n\nLien d’accès direct : ${shareUrl}\nCode d’invitation : ${inviteCode}\n\nVous pouvez aussi l’installer directement sur votre téléphone depuis le menu du navigateur.`;
    }
    return `Bonjour,\n\nJe vous partage KinéExpert Pro, notre plateforme clinique complète de kinésithérapie accessible sur ordinateur, tablette et smartphone.\n\nOuvrir l’application : ${shareUrl}\n\nAstuce : ouvrez le lien sur votre téléphone puis choisissez « Sur l’écran d’accueil » pour l’installer comme une application mobile.`;
  }, [shareUrl, inviteCode, trialLabel]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0B132B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const input = document.getElementById('share-app-url-input') as HTMLInputElement | null;
      input?.select();
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = inviteCode ? `kineexpert-qr-${inviteCode}.png` : 'kineexpert-pro-qr.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleWhatsApp = () => {
    const a = document.createElement('a');
    a.href = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleEmail = () => {
    const subject = inviteCode
      ? 'Invitation à KinéExpert Pro — Espace Praticien'
      : 'Découvrez KinéExpert Pro — Plateforme Clinique';
    const a = document.createElement('a');
    a.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      shareMessage
    )}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B132B] text-white shrink-0">
              <Share2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#0B132B] truncate">
                Inviter un Kinésithérapeute
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {inviteCode
                  ? `Invitation ${inviteCode}${note ? ` · ${note}` : ''}`
                  : 'Centre de Partage & Diffusion immédiate'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Dynamic QR Code */}
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-5 text-center">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code d’accès direct à KinéExpert Pro"
                  className="h-44 w-44 sm:h-48 sm:w-48 block"
                />
              ) : (
                <div className="flex h-44 w-44 sm:h-48 sm:w-48 items-center justify-center text-slate-400">
                  <QrCode className="h-10 w-10" />
                </div>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0B132B] flex items-center justify-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-[#0D9488]" />
                Scannez avec l’appareil photo d’un téléphone
              </p>
              <p className="text-[11px] text-slate-500 max-w-xs">
                Vos confrères ouvrent instantanément l’application et peuvent l’installer sur Android
                ou iPhone en un geste.
              </p>
            </div>
            {qrDataUrl && (
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Télécharger le QR Code (PNG)
              </button>
            )}
          </div>

          {/* Live Link + 1-Click Copy */}
          <div>
            <label
              htmlFor="share-app-url-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Lien d’accès direct en ligne
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="share-app-url-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-mono text-slate-800 outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 min-h-[44px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0B132B] text-white hover:bg-[#1E293B]'
                }`}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Lien copié' : 'Copier le lien'}
              </button>
            </div>
          </div>

          {/* 1-Click WhatsApp & Email Broadcast */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleWhatsApp}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 min-h-[46px] text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
            >
              <MessageCircle className="h-4 w-4 text-emerald-700 shrink-0" />
              Envoyer par WhatsApp
            </button>
            <button
              type="button"
              onClick={handleEmail}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 min-h-[46px] text-xs font-semibold text-[#0B132B] hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Mail className="h-4 w-4 text-slate-600 shrink-0" />
              Envoyer par Email
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
