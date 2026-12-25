import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Languages,
  Loader2,
  Mail,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  buildShareSummary,
  downloadReportDocx,
  downloadReportPdf,
  shareReportEmail,
  shareReportWhatsApp,
} from '../lib/reportExport';
import {
  ABBREVIATION_LEGEND_TEXT,
  danielsToNumeric,
  getEvolutionBadgeClasses,
  stripMarkdownClean,
} from '../lib/reportUtils';
import type { GeneratedReport, PatientRecord } from '../types/clinical';
import { SkeletonLogo } from './SkeletonLogo';

interface ReportPreviewModalProps {
  patient: PatientRecord;
  report: GeneratedReport;
  practitionerName?: string;
  clinicCity?: string;
  enableArabicTranslation: boolean;
  onClose: () => void;
  onSaveTranslation?: (reportId: string, contentAr: string) => Promise<void>;
  readOnly?: boolean;
}

export const ReportPreviewModal: React.FC<ReportPreviewModalProps> = ({
  patient,
  report,
  practitionerName = 'Kinésithérapeute DE',
  clinicCity,
  enableArabicTranslation,
  onClose,
  onSaveTranslation,
  readOnly = false,
}) => {
  const [translating, setTranslating] = useState(false);
  const [viewArabic, setViewArabic] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const author = report.authorName || practitionerName;
  const dateDisplay = report.reportDate
    ? new Date(`${report.reportDate}T12:00:00`).toLocaleDateString('fr-FR')
    : new Date(report.createdAt).toLocaleDateString('fr-FR');

  const cleanFrLines = stripMarkdownClean(report.contentFr).split('\n');
  const cmp = report.comparison;

  const handleCopy = async () => {
    const text = stripMarkdownClean(
      viewArabic && report.contentAr ? report.contentAr : report.contentFr
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copie automatique impossible dans ce navigateur.');
    }
  };

  const handleTranslate = async () => {
    if (report.contentAr) {
      setViewArabic(true);
      return;
    }
    if (!onSaveTranslation) return;
    setTranslating(true);
    setError(null);
    try {
      const res = await api.translateReport(stripMarkdownClean(report.contentFr));
      await onSaveTranslation(report.id, stripMarkdownClean(res.contentAr));
      setViewArabic(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de traduction.');
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[95vh] sm:max-h-[93vh]">
        {/* Barre d'outils responsive */}
        <div className="no-print flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#0B132B] truncate">
                {stripMarkdownClean(report.title)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {patient.fullName} · Date : {dateDisplay}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-700 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Fermer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {enableArabicTranslation && !readOnly && (
              viewArabic ? (
                <button
                  type="button"
                  onClick={() => setViewArabic(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Languages className="h-3.5 w-3.5" />
                  Français
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleTranslate}
                  disabled={translating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {translating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" />
                  )}
                  Traduire en Arabe
                </button>
              )
            )}

            <button
              type="button"
              onClick={() =>
                viewArabic && report.contentAr
                  ? window.print()
                  : downloadReportPdf(report, patient, author, clinicCity)
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              PDF (.pdf)
            </button>

            <button
              type="button"
              onClick={() =>
                downloadReportDocx(
                  report,
                  patient,
                  author,
                  clinicCity,
                  viewArabic && Boolean(report.contentAr)
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Word (.docx)
            </button>

            <button
              type="button"
              onClick={() =>
                shareReportWhatsApp(
                  buildShareSummary(report, patient, author, viewArabic && Boolean(report.contentAr))
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>

            <button
              type="button"
              onClick={() =>
                shareReportEmail(
                  report.title,
                  buildShareSummary(report, patient, author, viewArabic && Boolean(report.contentAr))
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copié' : 'Copier'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-white hover:bg-[#1E293B] cursor-pointer whitespace-nowrap col-span-2 sm:col-span-1"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer
            </button>
          </div>
        </div>

        {error && (
          <div className="no-print border-b border-red-200 bg-red-50 px-4 sm:px-5 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Feuille A4 Exécutive */}
        <div className="print-container overflow-y-auto p-4 sm:p-10 space-y-6 bg-white">
          {/* En-tête formel avec squelette anatomique & attribution */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b-2 border-[#0B132B] pb-5">
            <div className="flex items-start gap-3">
              <SkeletonLogo size={44} variant="print" />
              <div className="min-w-0">
                <p className="font-display text-base sm:text-lg font-bold text-[#0B132B] leading-snug">
                  KinéExpert Pro — {stripMarkdownClean(report.title)}
                </p>
                <p className="text-xs text-slate-700 mt-1">
                  <strong>Patient :</strong> {patient.fullName} · {patient.age} ans · {patient.sex} · Tél : {patient.phone || '—'}
                </p>
                <p className="text-xs text-teal-800 font-semibold mt-0.5">
                  Bilan réalisé par : {author}
                  {clinicCity ? ` (${clinicCity})` : ''}
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right text-xs text-slate-600 space-y-1 shrink-0">
              <p>
                <strong>Date du rapport :</strong> {dateDisplay}
              </p>
              {patient.prescribingDoctor && (
                <p>Prescripteur : {patient.prescribingDoctor}</p>
              )}
              {report.evolutionStatus && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getEvolutionBadgeClasses(
                    report.evolutionStatus
                  )}`}
                >
                  {report.evolutionStatus}
                </span>
              )}
            </div>
          </div>

          {/* Graphiques visuels de progression (EVA & Barthel) */}
          {!viewArabic && cmp && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-[#0B132B]">
                  Graphiques d’évolution clinique
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* EVA Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>Douleur EVA (0–10)</span>
                      <span className="tabular-nums">
                        {cmp.evaInitial}/10 → <strong className="text-teal-700">{cmp.evaCurrent}/10</strong>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="w-10">Initial</span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-slate-400"
                            style={{ width: `${Math.min(100, cmp.evaInitial * 10)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-teal-800">
                        <span className="w-10 font-medium">Actuel</span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${Math.min(100, cmp.evaCurrent * 10)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Barthel Bar */}
                  {cmp.barthelCurrent !== undefined && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium text-slate-700">
                        <span>Indice de Barthel (/100)</span>
                        <span className="tabular-nums">
                          {cmp.barthelInitial ?? cmp.barthelCurrent}/100 →{' '}
                          <strong className="text-emerald-700">{cmp.barthelCurrent}/100</strong>
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="w-10">Initial</span>
                          <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-slate-400"
                              style={{ width: `${Math.min(100, cmp.barthelInitial ?? cmp.barthelCurrent)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-emerald-800">
                          <span className="w-10 font-medium">Actuel</span>
                          <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${Math.min(100, cmp.barthelCurrent)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Tableau Goniométrie */}
              {cmp.joints.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0B132B] text-white">
                      <tr>
                        <th className="px-3 py-2">Articulation / Mouvement</th>
                        <th className="px-2 py-2 text-center">Norme</th>
                        <th className="px-2 py-2 text-center">RA Init.</th>
                        <th className="px-2 py-2 text-center">RA Act.</th>
                        <th className="px-2 py-2 text-center">RP Init.</th>
                        <th className="px-2 py-2 text-center">RP Act.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cmp.joints.map((j) => (
                        <tr key={j.label} className="odd:bg-white even:bg-slate-50/70">
                          <td className="px-3 py-2 font-medium text-[#0B132B]">{j.label}</td>
                          <td className="px-2 py-2 text-center font-mono text-slate-500">{j.normal}</td>
                          <td className="px-2 py-2 text-center tabular-nums">{j.initialRa}</td>
                          <td className="px-2 py-2 text-center font-semibold text-teal-700 tabular-nums">{j.currentRa}</td>
                          <td className="px-2 py-2 text-center tabular-nums">{j.initialRp}</td>
                          <td className="px-2 py-2 text-center font-semibold text-teal-700 tabular-nums">{j.currentRp}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tableau Daniels */}
              {cmp.muscles.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-teal-700 text-white">
                      <tr>
                        <th className="px-3 py-2">Muscle (MMT Daniels)</th>
                        <th className="px-2 py-2 text-center">Racine</th>
                        <th className="px-2 py-2 text-center">Initial</th>
                        <th className="px-2 py-2 text-center">Actuel</th>
                        <th className="px-3 py-2 w-36">Progression</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cmp.muscles.map((m) => (
                        <tr key={m.label} className="odd:bg-white even:bg-slate-50/70">
                          <td className="px-3 py-2 font-medium text-[#0B132B]">{m.label}</td>
                          <td className="px-2 py-2 text-center font-mono text-slate-500">{m.root}</td>
                          <td className="px-2 py-2 text-center tabular-nums">{m.initialGrade}</td>
                          <td className="px-2 py-2 text-center font-semibold text-teal-700 tabular-nums">{m.currentGrade}</td>
                          <td className="px-3 py-2">
                            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-teal-600"
                                style={{ width: `${(Math.min(5, danielsToNumeric(m.currentGrade)) / 5) * 100}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Texte clinique sans aucun symbole Markdown */}
          {viewArabic && report.contentAr ? (
            <div
              dir="rtl"
              className="whitespace-pre-wrap text-right text-base leading-loose text-slate-900 font-sans"
            >
              {stripMarkdownClean(report.contentAr)}
            </div>
          ) : (
            <div className="space-y-2 text-sm leading-relaxed text-slate-800">
              {cleanFrLines.map((raw, i) => {
                const line = raw.trim();
                if (!line) return <div key={i} className="h-2" />;
                const isHeading =
                  (/^\d+[\.\)]\s+/.test(line) && line.length < 95) ||
                  (line.endsWith(':') && line.length < 70);
                if (isHeading) {
                  return (
                    <h4
                      key={i}
                      className="font-display text-sm font-bold text-[#0B132B] pt-3 border-b border-slate-100 pb-1"
                    >
                      {line}
                    </h4>
                  );
                }
                if (line.startsWith('•') || line.startsWith('–')) {
                  return (
                    <p key={i} className="pl-4 text-slate-700">
                      {line}
                    </p>
                  );
                }
                return <p key={i}>{line}</p>;
              })}
            </div>
          )}

          {/* Cadre formel Cachet et Signature (bas droite) */}
          <div className="flex justify-end pt-6">
            <div className="w-full sm:w-72 rounded-xl border border-slate-300 bg-slate-50/70 p-4 space-y-8">
              <div>
                <p className="font-display text-xs font-bold text-[#0B132B]">
                  Cachet et Signature du Kinésithérapeute
                </p>
                <p className="text-xs text-slate-600 mt-1">{author}</p>
              </div>
              <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-2">
                Date : {dateDisplay}
              </p>
            </div>
          </div>

          {/* Légende des abréviations */}
          <div className="border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500 italic">
            {ABBREVIATION_LEGEND_TEXT}
          </div>
        </div>
      </div>
    </div>
  );
};
