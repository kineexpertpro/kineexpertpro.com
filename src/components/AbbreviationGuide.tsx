import React, { useState } from 'react';
import { BookOpenCheck, X } from 'lucide-react';
import { CLINICAL_ABBREVIATIONS } from '../lib/reportUtils';

interface AbbreviationGuideProps {
  compact?: boolean;
}

export const AbbreviationGuide: React.FC<AbbreviationGuideProps> = ({ compact = false }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-medium text-[#0B132B] hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <BookOpenCheck className="h-3.5 w-3.5 text-teal-600" />
        Légende / Abréviations Cliniques
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B132B]">
                  Glossaire & Explication des Abréviations Cliniques
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Référentiel intégré automatiquement en bas de vos rapports PDF et Word.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CLINICAL_ABBREVIATIONS.map((item) => (
                <div
                  key={item.code}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700">
                      {item.code}
                    </span>
                    <span className="text-xs font-semibold text-[#0B132B]">
                      {item.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172554] cursor-pointer"
              >
                Fermer le glossaire
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
