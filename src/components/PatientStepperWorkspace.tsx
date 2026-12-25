import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Languages,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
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
  BARTHEL_ITEMS,
  CHRONIC_CONDITIONS,
  DANIELS_GRADES,
  DANIELS_TOOLTIPS,
  DEFAULT_BARTHEL,
  GONIOMETRY_ITEMS,
  MUSCLE_TESTING_ITEMS,
  computeBarthelTotal,
  createEmptyBilan,
  detectNerveRootAlerts,
  findMatchingKnowledge,
  generatePreliminaryInference,
  interpretBarthelScore,
} from '../lib/clinicalReference';
import {
  buildReportComparisonSnapshot,
  evaluateClinicalStatus,
  getEvolutionBadgeClasses,
  stripMarkdownClean,
} from '../lib/reportUtils';
import type {
  BarthelScores,
  ClinicalBilanData,
  DanielsGrade,
  EvaluationQuestionnaire,
  EvolutionStatus,
  GeneratedReport,
  JointStatus,
  Morphotype,
  PatientRecord,
  ReportType,
} from '../types/clinical';
import { MultiPathologySelector } from './MultiPathologySelector';
import { DocumentAnalysisPanel } from './DocumentAnalysisPanel';
import { ReportPreviewModal } from './ReportPreviewModal';
import { AbbreviationGuide } from './AbbreviationGuide';

interface PatientStepperWorkspaceProps {
  patient: PatientRecord;
  practitionerName: string;
  clinicCity?: string;
  enableArabicTranslation: boolean;
  initialStep?: number;
  onBack: () => void;
  onUpdatePatient: (updated: PatientRecord) => Promise<void>;
  onDeletePatient: (id: string) => Promise<void>;
}

const STEPS = [
  { id: 1, short: 'Anamnèse', label: '1. Anamnèse, Pathologies & Prescription' },
  { id: 2, short: 'Documents', label: '2. Documents Médicaux (Vision IA)' },
  { id: 3, short: 'Morpho & Douleur', label: '3. Bilan Morphologique & Douleur' },
  { id: 4, short: 'Articulaire', label: '4. Bilan Articulaire (Goniométrie)' },
  { id: 5, short: 'Musculaire', label: '5. Bilan Musculaire (Daniels)' },
  { id: 6, short: 'Fonctionnel', label: '6. Complémentaires & Indice de Barthel' },
  { id: 7, short: 'Rapports IA', label: '7. Rapports, Séance & Partage' },
];

const PLAN_FRONTAL = ['Équilibre normal', 'Attitude scoliotique', 'Bascule bassin', 'Genu valgum', 'Genu varum', 'Pied plat', 'Pied creux'];
const PLAN_SAGITTAL = ['Alignement normal', 'Hypercyphose dorsale', 'Hyperlordose lombaire', 'Dos plat', 'Genu recurvatum', 'Genu flexum', 'Projection tête'];
const TROPHICITE = ['Trophicité normale', 'Amyotrophie', 'Œdème localisé', 'Œdème diffus', 'Hématome'];
const ETAT_CUTANE = ['Peau saine', 'Cicatrice souple', 'Cicatrice adhérente', 'Inflammation / Chaleur', 'Lésion / Ulcère'];
const PAIN_TYPES = ['Mécanique', 'Inflammatoire', 'Neuropathique', 'Mixte', 'Irradiée'];
const PAIN_HORAIRE = ['Matinale (dérouillage)', 'En fin de journée', 'Nocturne', 'À l’effort', 'Au repos'];

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
}

export const PatientStepperWorkspace: React.FC<PatientStepperWorkspaceProps> = ({
  patient,
  practitionerName,
  clinicCity,
  enableArabicTranslation,
  initialStep = 1,
  onBack,
  onUpdatePatient,
  onDeletePatient,
}) => {
  const [step, setStep] = useState(initialStep);
  const [draft, setDraft] = useState<PatientRecord>(patient);

  // Sync incoming real-time updates from other connected devices
  useEffect(() => {
    if (patient.id !== draft.id) {
      setDraft(patient);
      return;
    }
    if (patient.updatedAt && draft.updatedAt && patient.updatedAt > draft.updatedAt) {
      setDraft((prev) => ({
        ...prev,
        sessions: patient.sessions,
        reports: patient.reports,
        prescription: patient.prescription,
        updatedAt: patient.updatedAt,
      }));
    }
  }, [patient.id, patient.updatedAt, patient.sessions, patient.reports, patient.prescription, draft.id, draft.updatedAt]);

  // Split name helper derived cleanly from draft
  const [lastName, setLastName] = useState(() => {
    if (patient.lastName) return patient.lastName;
    const parts = (patient.fullName || '').trim().split(/\s+/);
    return parts.length > 1 ? parts.slice(1).join(' ') : '';
  });
  const [firstName, setFirstName] = useState(() => {
    if (patient.firstName) return patient.firstName;
    const parts = (patient.fullName || '').trim().split(/\s+/);
    return parts[0] || '';
  });

  // Active Bilan state (edit latest or fresh)
  const [bilan, setBilan] = useState<ClinicalBilanData>(() => {
    const existing = patient.bilans?.[0];
    if (!existing) return createEmptyBilan();
    return {
      ...createEmptyBilan(),
      ...existing,
      fonctionnel: { ...createEmptyBilan().fonctionnel, ...existing.fonctionnel },
      qualiteVie: {
        ...createEmptyBilan().qualiteVie,
        ...existing.qualiteVie,
        barthel: { ...DEFAULT_BARTHEL, ...(existing.qualiteVie?.barthel || {}) },
      },
    };
  });

  const [gonioRegion, setGonioRegion] = useState<'Membre Supérieur' | 'Main' | 'Membre Inférieur' | 'Rachis'>('Membre Supérieur');
  const [muscleRegion, setMuscleRegion] = useState<'Membre Supérieur' | 'Membre Inférieur' | 'Tronc'>('Membre Supérieur');

  // Session quick-log
  const [sessionNote, setSessionNote] = useState('');
  const [sessionEva, setSessionEva] = useState<string>('');

  // Step 7: Reports, Custom Date & Guided Questionnaire
  const [reportType, setReportType] = useState<ReportType>('initial');
  const [reportDate, setReportDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const defaultMonthSessions = useMemo(
    () => (draft.sessions || []).filter((s) => (s.date || '').startsWith(currentMonthPrefix)).length,
    [draft.sessions, currentMonthPrefix]
  );
  const [questionnaire, setQuestionnaire] = useState<EvaluationQuestionnaire>(() => ({
    initialEva: patient.bilans?.[patient.bilans.length - 1]?.douleur?.eva ?? bilan.douleur.eva ?? 6,
    currentEva: bilan.douleur.eva ?? 3,
    romGain: 'Modéré',
    strengthGain: 'Modéré',
    functionalGain: 'Amélioration progressive',
    adherence: 'Bonne',
    sessionsInPeriod: defaultMonthSessions || 1,
    notes: '',
  }));

  const autoEvolutionStatus = useMemo<EvolutionStatus>(
    () => evaluateClinicalStatus(questionnaire),
    [questionnaire]
  );
  const [sessionsThisMonth, setSessionsThisMonth] = useState<number>(defaultMonthSessions);

  const [generatingSession, setGeneratingSession] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [previewReport, setPreviewReport] = useState<GeneratedReport | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const flash = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  // Calculations
  const bmi = useMemo(() => {
    const h = Number(draft.heightCm) / 100;
    const w = Number(draft.weightKg);
    if (!h || !w || h <= 0) return null;
    return (w / (h * h)).toFixed(1);
  }, [draft.heightCm, draft.weightKg]);

  const totalEstimatedSessions = useMemo(() => {
    const p = draft.prescription;
    if (!p) return 0;
    if (p.mode === 'months') {
      return Math.max(0, Math.round((Number(p.monthsInput) || 0) * (Number(p.frequencyPerWeek) || 1) * 4));
    }
    return Number(p.totalSessionsInput) || 0;
  }, [draft.prescription]);

  const totalSessionsDone = useMemo(
    () => (Number(draft.prescription?.baselineSessionsDone) || 0) + (draft.sessions?.length || 0),
    [draft.prescription?.baselineSessionsDone, draft.sessions]
  );

  const knowledgeMatches = useMemo(
    () => findMatchingKnowledge(draft.pathologies || []),
    [draft.pathologies]
  );

  const inference = useMemo(
    () =>
      generatePreliminaryInference(
        Number(draft.age) || 0,
        draft.pathologies || [],
        draft.chronicConditions || []
      ),
    [draft.age, draft.pathologies, draft.chronicConditions]
  );

  const nerveAlerts = useMemo(() => detectNerveRootAlerts(bilan.musculaire), [bilan.musculaire]);

  const barthelTotal = useMemo(
    () => computeBarthelTotal(bilan.qualiteVie.barthel),
    [bilan.qualiteVie.barthel]
  );

  const buildMergedRecord = (override?: Partial<PatientRecord>): PatientRecord => {
    const composedName =
      `${firstName.trim()} ${lastName.trim()}`.trim() || draft.fullName || 'Patient';
    const nextBilans = [bilan, ...(draft.bilans || []).filter((b) => b.id !== bilan.id)];
    return {
      ...draft,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      fullName: composedName,
      bilans: nextBilans,
      ...override,
    };
  };

  const persist = async (nextRecord?: PatientRecord, notice = 'Dossier enregistré.') => {
    setSaving(true);
    setError(null);
    try {
      const target = nextRecord ?? buildMergedRecord();
      await onUpdatePatient(target);
      setDraft(target);
      flash(notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateSessionToday = async () => {
    const nextNumber = totalSessionsDone + 1;
    const entry = {
      id: `ses_${Date.now()}`,
      sessionNumber: nextNumber,
      date: new Date().toISOString().slice(0, 10),
      notes: sessionNote.trim() || `Séance N° ${nextNumber} réalisée`,
      painEva: sessionEva !== '' ? Math.max(0, Math.min(10, Number(sessionEva))) : undefined,
    };
    const nextSessions = [entry, ...(draft.sessions || [])];
    const nextRecord = buildMergedRecord({
      sessions: nextSessions,
      prescription: { ...draft.prescription, baselineConfirmed: true },
    });
    setSessionNote('');
    setSessionEva('');
    setSessionsThisMonth((c) => c + 1);
    await persist(nextRecord, `Séance N° ${nextNumber} validée.`);
  };

  const handleGenerateNextSession = async () => {
    setGeneratingSession(true);
    setError(null);
    try {
      const merged = buildMergedRecord();
      const targetSession = totalSessionsDone + 1;
      const res = await api.generateNextSession({
        patient: merged,
        sessionNumber: targetSession,
        totalEstimatedSessions: totalEstimatedSessions || undefined,
      });
      const updated = buildMergedRecord({
        nextSessionPlan: {
          sessionNumber: targetSession,
          generatedAt: res.generatedAt,
          content: res.content,
        },
      });
      await persist(updated, `Programme de la Séance N° ${targetSession} généré.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de génération.');
    } finally {
      setGeneratingSession(false);
    }
  };

  const handleGenerateReport = async () => {
    setGeneratingReport(true);
    setError(null);
    try {
      const merged = buildMergedRecord();
      const useQuestionnaire = reportType !== 'initial';
      const statusToUse = useQuestionnaire ? autoEvolutionStatus : undefined;
      const periodSessions = useQuestionnaire ? questionnaire.sessionsInPeriod : sessionsThisMonth;
      const comparison = buildReportComparisonSnapshot(
        merged,
        bilan,
        useQuestionnaire ? questionnaire : undefined
      );

      const res = await api.generateClinicalReport({
        patient: merged,
        bilan,
        practitionerName,
        reportType,
        reportDate,
        evolutionStatus: statusToUse,
        sessionsThisMonth: periodSessions,
        questionnaire: useQuestionnaire ? questionnaire : undefined,
      });
      const titleMap: Record<ReportType, string> = {
        initial: `Bilan Initial (BDK) — ${merged.fullName}`,
        monthly: `Bilan Mensuel de Suivi — ${merged.fullName}`,
        final: `Bilan Final / Annuel — ${merged.fullName}`,
      };
      const newReport: GeneratedReport = {
        id: `rep_${Date.now()}`,
        createdAt: res.createdAt,
        reportDate: res.reportDate || reportDate,
        authorName: res.authorName || practitionerName,
        title: titleMap[reportType],
        reportType,
        evolutionStatus: statusToUse,
        sessionsThisMonth: reportType === 'monthly' ? periodSessions : undefined,
        questionnaire: useQuestionnaire ? questionnaire : undefined,
        comparison,
        contentFr: stripMarkdownClean(res.contentFr),
      };
      const updated = buildMergedRecord({
        reports: [newReport, ...(draft.reports || [])],
      });
      await persist(updated, 'Rapport médical généré avec succès.');
      setPreviewReport(newReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération du rapport.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleSaveTranslation = async (reportId: string, contentAr: string) => {
    const nextReports = (draft.reports || []).map((r) =>
      r.id === reportId ? { ...r, contentAr } : r
    );
    const updated = buildMergedRecord({ reports: nextReports });
    await persist(updated, 'Traduction arabe enregistrée.');
    setPreviewReport((prev) => (prev && prev.id === reportId ? { ...prev, contentAr } : prev));
  };

  const updateJoint = (
    id: string,
    patch: Partial<{ activeRight: string; activeLeft: string; passiveRight: string; passiveLeft: string; pain: boolean; status: JointStatus }>
  ) => {
    setBilan((prev) => {
      const current = prev.articulaire[id] ?? {
        activeRight: '',
        activeLeft: '',
        passiveRight: '',
        passiveLeft: '',
        pain: false,
        status: 'Libre' as JointStatus,
      };
      return {
        ...prev,
        articulaire: {
          ...prev.articulaire,
          [id]: {
            ...current,
            ...patch,
          },
        },
      };
    });
  };

  const updateMuscle = (id: string, side: 'right' | 'left', grade: DanielsGrade) => {
    setBilan((prev) => {
      const current = prev.musculaire[id] ?? { right: '' as DanielsGrade, left: '' as DanielsGrade };
      return {
        ...prev,
        musculaire: {
          ...prev.musculaire,
          [id]: {
            ...current,
            [side]: grade,
          },
        },
      };
    });
  };

  const updateBarthel = (key: keyof BarthelScores, val: number) => {
    setBilan((prev) => ({
      ...prev,
      qualiteVie: {
        ...prev.qualiteVie,
        barthel: {
          ...DEFAULT_BARTHEL,
          ...(prev.qualiteVie.barthel || {}),
          [key]: val,
        },
      },
    }));
  };

  return (
    <div className="space-y-6 pb-8">
      {/* En-tête dossier patient */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-[#0F2942] cursor-pointer shrink-0"
            aria-label="Retour à la liste des patients"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F2942] truncate">
              {`${firstName} ${lastName}`.trim() || draft.fullName}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              {draft.age || 0} ans · {draft.sex} · Séance{' '}
              <span className="font-semibold text-teal-700 tabular-nums">
                N° {totalSessionsDone}
              </span>
              {totalEstimatedSessions > 0 ? ` / ${totalEstimatedSessions}` : ''}
              {bmi ? ` · IMC ${bmi}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {savedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => persist()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163A5D] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Enregistrer le dossier
          </button>
          {confirmDelete ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDeletePatient(draft.id)}
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
              aria-label="Supprimer le dossier"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Stepper horizontal en 7 étapes (snap-scroll sur mobile) */}
      <nav
        aria-label="Étapes du dossier clinique"
        className="rounded-xl border border-slate-200 bg-white p-2 overflow-x-auto snap-x snap-mandatory max-w-full"
      >
        <ol className="flex items-center gap-1.5 min-w-max">
          {STEPS.map((s) => {
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <li key={s.id} className="snap-start shrink-0">
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-[42px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0F2942] text-white'
                      : completed
                      ? 'bg-teal-50 text-teal-900 hover:bg-teal-100'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums ${
                      active
                        ? 'bg-teal-500 text-white'
                        : completed
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {completed ? <Check className="h-3 w-3" /> : s.id}
                  </span>
                  {s.short}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Titre de l'étape courante + Légende / Abréviations Cliniques */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-lg font-bold text-[#0B132B] truncate">
            {STEPS[step - 1].label}
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
            Étape {step} / 7
          </span>
        </div>
        <AbbreviationGuide compact />
      </div>

      {/* ======================================= */}
      {/* ÉTAPE 1 — ANAMNÈSE, PATHOLOGIES & PRESCRIPTION (4 CARTES) */}
      {/* ======================================= */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Carte 1 : Identité & Biométrie */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0F2942]">
                Carte 1 — Identité & Biométrie
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nom</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Ex : Moreau"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prénom</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ex : Claire"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Âge</label>
                  <input
                    type="number"
                    min={0}
                    max={130}
                    value={draft.age || ''}
                    onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sexe</label>
                  <select
                    value={draft.sex}
                    onChange={(e) =>
                      setDraft({ ...draft, sex: e.target.value as PatientRecord['sex'] })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  >
                    <option value="Femme">Femme</option>
                    <option value="Homme">Homme</option>
                    <option value="Autre">Autre</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Profession</label>
                  <input
                    type="text"
                    value={draft.profession}
                    onChange={(e) => setDraft({ ...draft, profession: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Médecin prescripteur
                  </label>
                  <input
                    type="text"
                    value={draft.prescribingDoctor}
                    onChange={(e) => setDraft({ ...draft, prescribingDoctor: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Taille (cm)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={250}
                    value={draft.heightCm || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, heightCm: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Poids (kg)</label>
                  <input
                    type="number"
                    min={0}
                    max={350}
                    value={draft.weightKg || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, weightKg: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    IMC (calculé)
                  </label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-[#0F2942] tabular-nums">
                    {bmi ? `${bmi} kg/m²` : '—'}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Morphotype</label>
                  <select
                    value={draft.morphotype}
                    onChange={(e) =>
                      setDraft({ ...draft, morphotype: e.target.value as Morphotype })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 outline-none"
                  >
                    <option value="Ectomorphe">Ectomorphe</option>
                    <option value="Mésomorphe">Mésomorphe</option>
                    <option value="Endomorphe">Endomorphe</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Carte 2 : Prescription & Compteur Manuel */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <h3 className="font-display text-base font-bold text-[#0F2942]">
                Carte 2 — Prescription & Compteur Manuel
              </h3>

              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      prescription: { ...draft.prescription, mode: 'sessions' },
                    })
                  }
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${
                    draft.prescription.mode === 'sessions'
                      ? 'bg-white text-[#0F2942] shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Nombre de séances
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      prescription: { ...draft.prescription, mode: 'months' },
                    })
                  }
                  className={`rounded-md py-2 text-xs font-semibold cursor-pointer ${
                    draft.prescription.mode === 'months'
                      ? 'bg-white text-[#0F2942] shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  En mois × Fréquence
                </button>
              </div>

              {draft.prescription.mode === 'sessions' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Séances prescrites au total
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.prescription.totalSessionsInput}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        prescription: {
                          ...draft.prescription,
                          totalSessionsInput: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Durée de prescription (En mois)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[1, 2, 3, 6, 12].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              prescription: { ...draft.prescription, monthsInput: m },
                            })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums cursor-pointer ${
                            draft.prescription.monthsInput === m
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {m} mois
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Mois personnalisés
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={36}
                        value={draft.prescription.monthsInput}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            prescription: {
                              ...draft.prescription,
                              monthsInput: Math.max(1, Number(e.target.value) || 1),
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fréquence (1 à 6 / sem.)
                      </label>
                      <select
                        value={draft.prescription.frequencyPerWeek}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            prescription: {
                              ...draft.prescription,
                              frequencyPerWeek: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 outline-none"
                      >
                        {[1, 2, 3, 4, 5, 6].map((f) => (
                          <option key={f} value={f}>
                            {f} séance{f > 1 ? 's' : ''} / semaine
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-950 font-medium tabular-nums">
                    Calcul : {draft.prescription.monthsInput} mois × {draft.prescription.frequencyPerWeek}{' '}
                    séance(s)/semaine ={' '}
                    <strong className="text-teal-800">{totalEstimatedSessions} séances estimées</strong>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F2942] mb-1">
                  Nombre de séances déjà effectuées avec moi avant aujourd’hui *
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.prescription.baselineSessionsDone}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      prescription: {
                        ...draft.prescription,
                        baselineSessionsDone: Math.max(0, Number(e.target.value) || 0),
                        baselineConfirmed: true,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-teal-300 bg-teal-50/40 px-3 py-2 text-sm font-semibold tabular-nums text-[#0F2942] focus:border-teal-600 outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Progression cumulée</span>
                  <span className="font-bold text-[#0F2942] tabular-nums">
                    {totalSessionsDone} / {totalEstimatedSessions || '—'} séances
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={sessionNote}
                    onChange={(e) => setSessionNote(e.target.value)}
                    placeholder="Note rapide (optionnel)"
                    className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-600 outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={sessionEva}
                    onChange={(e) => setSessionEva(e.target.value)}
                    placeholder="EVA /10"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums focus:border-teal-600 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleValidateSessionToday}
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />+ Valider la séance du jour
                </button>
              </div>
            </section>
          </div>

          {/* Carte 3 : Pathologies Multiples & Alertes Cliniques */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h3 className="font-display text-base font-bold text-[#0F2942]">
              Carte 3 — Pathologies Multiples (15 spécialités)
            </h3>
            <MultiPathologySelector
              selected={draft.pathologies || []}
              onChange={(next) => setDraft({ ...draft, pathologies: next })}
              customDiagnosis={draft.customDiagnosis || ''}
              onCustomChange={(val) => setDraft({ ...draft, customDiagnosis: val })}
            />

            {knowledgeMatches.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" />
                  <h4 className="font-display text-sm font-bold text-amber-950">
                    Alerte Clinique & Prévention des Erreurs
                  </h4>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {knowledgeMatches.map((kb) => (
                    <div
                      key={kb.id}
                      className="rounded-lg border border-amber-200/80 bg-white p-4 space-y-2 text-xs leading-relaxed"
                    >
                      <p className="font-bold text-[#0F2942]">{kb.category}</p>
                      <p className="text-slate-700">
                        <strong className="text-teal-800">Stratégie :</strong> {kb.strategy}
                      </p>
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Défis :</strong> {kb.challenges}
                      </p>
                      <p className="text-red-800">
                        <strong>Erreurs à éviter / CI :</strong> {kb.avoidErrors}
                      </p>
                      <p className="text-red-900 font-medium">
                        <strong>Drapeaux rouges :</strong> {kb.redFlags}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Synthèse préliminaire automatique selon Âge + Pathologies */}
            <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-4 space-y-2 text-xs text-slate-800">
              <p className="font-semibold text-teal-950">
                Synthèse clinique préliminaire (Âge & Pathologies)
              </p>
              <p>{inference.ageProfile}</p>
              <p>
                <strong>Déficits attendus :</strong> {inference.expectedDeficits.join(' ')}
              </p>
              <p>
                <strong>Tests prioritaires recommandés :</strong>{' '}
                {inference.priorityTests.join(' · ')}
              </p>
            </div>
          </section>

          {/* Carte 4 : Terrain & Maladies Chroniques */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0F2942]">
              Carte 4 — Terrain & Maladies Chroniques
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {CHRONIC_CONDITIONS.map((cond) => {
                const active = (draft.chronicConditions || []).includes(cond.label);
                return (
                  <button
                    key={cond.id}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        chronicConditions: toggleInArray(draft.chronicConditions || [], cond.label),
                      })
                    }
                    className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-red-300 bg-red-50 text-red-900 font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {cond.label}
                  </button>
                );
              })}
            </div>

            {inference.safetyFlags.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-1.5 text-xs text-red-900">
                {inference.safetyFlags.map((flag, idx) => (
                  <p key={idx}>• {flag}</p>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Antécédents médicaux, chirurgicaux et traitements en cours
              </label>
              <textarea
                rows={3}
                value={draft.chronicNotes}
                onChange={(e) => setDraft({ ...draft, chronicNotes: e.target.value })}
                placeholder="Traitements habituels, allergies, chirurgies antérieures..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
              />
            </div>
          </section>
        </div>
      )}

      {/* ======================================= */}
      {/* ÉTAPE 2 — DOCUMENTS MÉDICAUX (VISION IA) */}
      {/* ======================================= */}
      {step === 2 && (
        <DocumentAnalysisPanel
          patient={draft}
          onUpdatePatient={async (updated) => {
            await persist(updated, 'Documents médicaux mis à jour.');
          }}
        />
      )}

      {/* ======================================= */}
      {/* ÉTAPE 3 — BILAN MORPHOLOGIQUE & DOULEUR */}
      {/* ======================================= */}
      {step === 3 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h3 className="font-display text-base font-bold text-[#0F2942]">
              Inspection morphologique & trophicité
            </h3>

            {[
              { label: 'Plan frontal', options: PLAN_FRONTAL, key: 'planFrontal' as const },
              { label: 'Plan sagittal', options: PLAN_SAGITTAL, key: 'planSagittal' as const },
              { label: 'Trophicité', options: TROPHICITE, key: 'trophicite' as const },
              { label: 'État cutané', options: ETAT_CUTANE, key: 'etatCutane' as const },
            ].map((group) => (
              <div key={group.key}>
                <p className="text-xs font-semibold text-slate-700 mb-2">{group.label}</p>
                <div className="flex flex-wrap gap-2">
                  {group.options.map((opt) => {
                    const active = bilan.morpho[group.key].includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setBilan({
                            ...bilan,
                            morpho: {
                              ...bilan.morpho,
                              [group.key]: toggleInArray(bilan.morpho[group.key], opt),
                            },
                          })
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-teal-500 bg-teal-50 text-teal-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Mensurations comparatives D / G (cm)
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Segment</th>
                      <th className="px-2 py-2 w-20 text-center">Droit</th>
                      <th className="px-2 py-2 w-20 text-center">Gauche</th>
                      <th className="px-2 py-2 w-16 text-center">Écart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bilan.morpho.mensurations.map((m, idx) => {
                      const d = parseFloat(m.rightCm);
                      const g = parseFloat(m.leftCm);
                      const diff = !Number.isNaN(d) && !Number.isNaN(g) ? (d - g).toFixed(1) : '—';
                      return (
                        <tr key={m.label}>
                          <td className="px-3 py-2 text-slate-700">{m.label}</td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="0.5"
                              value={m.rightCm}
                              onChange={(e) => {
                                const copy = [...bilan.morpho.mensurations];
                                copy[idx] = { ...m, rightCm: e.target.value };
                                setBilan({ ...bilan, morpho: { ...bilan.morpho, mensurations: copy } });
                              }}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-center tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="0.5"
                              value={m.leftCm}
                              onChange={(e) => {
                                const copy = [...bilan.morpho.mensurations];
                                copy[idx] = { ...m, leftCm: e.target.value };
                                setBilan({ ...bilan, morpho: { ...bilan.morpho, mensurations: copy } });
                              }}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-center tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2 text-center font-semibold tabular-nums text-[#0F2942]">
                            {diff !== '—' ? `${Number(diff) > 0 ? '+' : ''}${diff}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <h3 className="font-display text-base font-bold text-[#0F2942]">
              Évaluation de la douleur (EVA 0–10)
            </h3>

            <div className="rounded-lg bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Intensité EVA</span>
                <span className="font-display text-2xl font-bold text-[#0F2942] tabular-nums">
                  {bilan.douleur.eva} / 10
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={bilan.douleur.eva}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBilan({
                    ...bilan,
                    douleur: { ...bilan.douleur, eva: val, en: val },
                  });
                }}
                className="w-full accent-teal-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>0 : Aucune</span>
                <span>5 : Modérée</span>
                <span>10 : Maximale</span>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">Type de douleur</p>
              <div className="flex flex-wrap gap-2">
                {PAIN_TYPES.map((t) => {
                  const active = bilan.douleur.types.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setBilan({
                          ...bilan,
                          douleur: {
                            ...bilan.douleur,
                            types: toggleInArray(bilan.douleur.types, t),
                          },
                        })
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-teal-500 bg-teal-50 text-teal-900'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">Horaire / Rythme</p>
              <div className="flex flex-wrap gap-2">
                {PAIN_HORAIRE.map((h) => {
                  const active = bilan.douleur.horaire.includes(h);
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() =>
                        setBilan({
                          ...bilan,
                          douleur: {
                            ...bilan.douleur,
                            horaire: toggleInArray(bilan.douleur.horaire, h),
                          },
                        })
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-teal-500 bg-teal-50 text-teal-900'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Localisation précise & irradiation
              </label>
              <input
                type="text"
                value={bilan.douleur.localisation}
                onChange={(e) =>
                  setBilan({ ...bilan, douleur: { ...bilan.douleur, localisation: e.target.value } })
                }
                placeholder="Ex : Face externe genou droit, irradiation face latérale jambe"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Facteurs aggravants
                </label>
                <input
                  type="text"
                  value={bilan.douleur.facteursAggravants}
                  onChange={(e) =>
                    setBilan({
                      ...bilan,
                      douleur: { ...bilan.douleur, facteursAggravants: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Facteurs soulageants
                </label>
                <input
                  type="text"
                  value={bilan.douleur.facteursSoulageants}
                  onChange={(e) =>
                    setBilan({
                      ...bilan,
                      douleur: { ...bilan.douleur, facteursSoulageants: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 outline-none"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ======================================= */}
      {/* ÉTAPE 4 — BILAN ARTICULAIRE (GONIOMÉTRIE) */}
      {/* ======================================= */}
      {step === 4 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50 p-3">
            {(['Membre Supérieur', 'Main', 'Membre Inférieur', 'Rachis'] as const).map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setGonioRegion(reg)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  gonioRegion === reg
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          {/* Desktop / Tablet : tableau structuré */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Articulation & Mouvement</th>
                  <th className="px-3 py-3 text-center">Norme</th>
                  <th className="px-2 py-3 text-center w-20">RA D (°)</th>
                  <th className="px-2 py-3 text-center w-20">RA G (°)</th>
                  <th className="px-2 py-3 text-center w-20">RP D (°)</th>
                  <th className="px-2 py-3 text-center w-20">RP G (°)</th>
                  <th className="px-2 py-3 text-center">DLR</th>
                  <th className="px-3 py-3">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {GONIOMETRY_ITEMS.filter((it) => it.region === gonioRegion).map((it) => {
                  const row = bilan.articulaire[it.id] || {
                    activeRight: '',
                    activeLeft: '',
                    passiveRight: '',
                    passiveLeft: '',
                    pain: false,
                    status: 'Libre' as JointStatus,
                  };
                  return (
                    <tr key={it.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-[#0F2942]">{it.joint}</p>
                        <p className="text-slate-500">{it.movement}</p>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-500 whitespace-nowrap">
                        {it.normalRange}
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="text"
                          value={row.activeRight}
                          onChange={(e) => updateJoint(it.id, { activeRight: e.target.value })}
                          placeholder="—"
                          className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-center tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="text"
                          value={row.activeLeft}
                          onChange={(e) => updateJoint(it.id, { activeLeft: e.target.value })}
                          placeholder="—"
                          className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-center tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="text"
                          value={row.passiveRight}
                          onChange={(e) => updateJoint(it.id, { passiveRight: e.target.value })}
                          placeholder="—"
                          className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-center tabular-nums"
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="text"
                          value={row.passiveLeft}
                          onChange={(e) => updateJoint(it.id, { passiveLeft: e.target.value })}
                          placeholder="—"
                          className="w-full rounded border border-slate-300 px-1.5 py-1.5 text-center tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={row.pain}
                          onChange={(e) => updateJoint(it.id, { pain: e.target.checked })}
                          className="h-4 w-4 accent-red-600 cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={row.status}
                          onChange={(e) =>
                            updateJoint(it.id, { status: e.target.value as JointStatus })
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="Libre">Libre</option>
                          <option value="Limitée">Limitée</option>
                          <option value="Ankylosée">Ankylosée</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Smartphone (< 768px) : cartes tactiles empilées */}
          <div className="md:hidden divide-y divide-slate-100">
            {GONIOMETRY_ITEMS.filter((it) => it.region === gonioRegion).map((it) => {
              const row = bilan.articulaire[it.id] || {
                activeRight: '',
                activeLeft: '',
                passiveRight: '',
                passiveLeft: '',
                pain: false,
                status: 'Libre' as JointStatus,
              };
              return (
                <div key={it.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[#0B132B]">{it.joint}</p>
                      <p className="text-xs text-slate-500">{it.movement}</p>
                    </div>
                    <span className="font-mono text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1 shrink-0">
                      {it.normalRange}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">RA Droit (°)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.activeRight}
                        onChange={(e) => updateJoint(it.id, { activeRight: e.target.value })}
                        placeholder="—"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-center text-base tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">RA Gauche (°)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.activeLeft}
                        onChange={(e) => updateJoint(it.id, { activeLeft: e.target.value })}
                        placeholder="—"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-center text-base tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">RP Droit (°)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.passiveRight}
                        onChange={(e) => updateJoint(it.id, { passiveRight: e.target.value })}
                        placeholder="—"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-center text-base tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">RP Gauche (°)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.passiveLeft}
                        onChange={(e) => updateJoint(it.id, { passiveLeft: e.target.value })}
                        placeholder="—"
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-center text-base tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">État articulaire</label>
                      <select
                        value={row.status}
                        onChange={(e) =>
                          updateJoint(it.id, { status: e.target.value as JointStatus })
                        }
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-base"
                      >
                        <option value="Libre">Libre</option>
                        <option value="Limitée">Limitée</option>
                        <option value="Ankylosée">Ankylosée</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateJoint(it.id, { pain: !row.pain })}
                      className={`min-h-[44px] w-full rounded-lg border px-3 text-xs font-semibold cursor-pointer transition-colors ${
                        row.pain
                          ? 'border-red-300 bg-red-50 text-red-800'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      {row.pain ? 'DLR : Douleur présente' : 'DLR : Sans douleur'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ======================================= */}
      {/* ÉTAPE 5 — BILAN MUSCULAIRE (DANIELS & WORTHINGHAM) */}
      {/* ======================================= */}
      {step === 5 && (
        <div className="space-y-4">
          {nerveAlerts.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-1.5">
              <p className="flex items-center gap-2 text-xs font-bold text-red-900">
                <AlertTriangle className="h-4 w-4" />
                Alerte radiculaire automatique (cotation &lt; 4/5)
              </p>
              <div className="flex flex-wrap gap-2 text-xs text-red-800">
                {nerveAlerts.map((a, idx) => (
                  <span key={idx} className="rounded bg-white px-2 py-1 border border-red-200">
                    Racine <strong>{a.root}</strong> : {a.muscle} ({a.side}, {a.grade})
                  </span>
                ))}
              </div>
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 bg-slate-50 p-3">
              {(['Membre Supérieur', 'Membre Inférieur', 'Tronc'] as const).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setMuscleRegion(reg)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    muscleRegion === reg
                      ? 'bg-[#0F2942] text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {reg}
                </button>
              ))}
            </div>

            {/* Desktop / Tablet : tableau structuré */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Muscle & Mouvement</th>
                    <th className="px-3 py-3">Racine</th>
                    <th className="px-3 py-3 text-center w-32">Gauche</th>
                    <th className="px-3 py-3 text-center w-32">Droit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MUSCLE_TESTING_ITEMS.filter((m) => m.region === muscleRegion).map((m) => {
                    const entry = bilan.musculaire[m.id] || { right: '', left: '' };
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-[#0F2942]">{m.name}</p>
                          <p className="text-slate-500">
                            {m.movement} · {m.position}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                          {m.root}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={entry.left}
                            onChange={(e) =>
                              updateMuscle(m.id, 'left', e.target.value as DanielsGrade)
                            }
                            title={entry.left ? DANIELS_TOOLTIPS[entry.left] : ''}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                          >
                            <option value="">—</option>
                            {DANIELS_GRADES.filter(Boolean).map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={entry.right}
                            onChange={(e) =>
                              updateMuscle(m.id, 'right', e.target.value as DanielsGrade)
                            }
                            title={entry.right ? DANIELS_TOOLTIPS[entry.right] : ''}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                          >
                            <option value="">—</option>
                            {DANIELS_GRADES.filter(Boolean).map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Smartphone (< 768px) : cartes tactiles empilées */}
            <div className="md:hidden divide-y divide-slate-100">
              {MUSCLE_TESTING_ITEMS.filter((m) => m.region === muscleRegion).map((m) => {
                const entry = bilan.musculaire[m.id] || { right: '', left: '' };
                return (
                  <div key={m.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-[#0B132B]">{m.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {m.movement} · {m.position}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-1 shrink-0">
                        {m.root}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Cotation Gauche
                        </label>
                        <select
                          value={entry.left}
                          onChange={(e) =>
                            updateMuscle(m.id, 'left', e.target.value as DanielsGrade)
                          }
                          className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-base tabular-nums"
                        >
                          <option value="">—</option>
                          {DANIELS_GRADES.filter(Boolean).map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Cotation Droite
                        </label>
                        <select
                          value={entry.right}
                          onChange={(e) =>
                            updateMuscle(m.id, 'right', e.target.value as DanielsGrade)
                          }
                          className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-base tabular-nums"
                        >
                          <option value="">—</option>
                          {DANIELS_GRADES.filter(Boolean).map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ======================================= */}
      {/* ÉTAPE 6 — COMPLÉMENTAIRES, ÉQUILIBRE & INDICE DE BARTHEL */}
      {/* ======================================= */}
      {step === 6 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Neurologique & Cardio-Respiratoire */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0F2942]">
                Bilan neurologique & cardio-respiratoire
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sensibilité superficielle
                  </label>
                  <select
                    value={bilan.neurologique.sensibiliteSuperficielle}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        neurologique: {
                          ...bilan.neurologique,
                          sensibiliteSuperficielle: e.target.value as ClinicalBilanData['neurologique']['sensibiliteSuperficielle'],
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Normale">Normale</option>
                    <option value="Hypoesthésie">Hypoesthésie</option>
                    <option value="Anesthésie">Anesthésie</option>
                    <option value="Hyperesthésie">Hyperesthésie</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tonus</label>
                  <select
                    value={bilan.neurologique.tonus}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        neurologique: {
                          ...bilan.neurologique,
                          tonus: e.target.value as ClinicalBilanData['neurologique']['tonus'],
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Hypotonie">Hypotonie</option>
                    <option value="Hypertonie spastique">Hypertonie spastique</option>
                    <option value="Hypertonie plastique">Hypertonie plastique</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SpO2 (%)</label>
                  <input
                    type="text"
                    value={bilan.cardioRespi.spo2}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        cardioRespi: { ...bilan.cardioRespi, spo2: e.target.value },
                      })
                    }
                    placeholder="98 %"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    FC / TA repos
                  </label>
                  <input
                    type="text"
                    value={bilan.cardioRespi.tensionArterielle}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        cardioRespi: { ...bilan.cardioRespi, tensionArterielle: e.target.value },
                      })
                    }
                    placeholder="72 bpm · 125/75"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dyspnée (Borg 0–10) : {bilan.cardioRespi.dyspneeBorg}
                </label>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={bilan.cardioRespi.dyspneeBorg}
                  onChange={(e) =>
                    setBilan({
                      ...bilan,
                      cardioRespi: { ...bilan.cardioRespi, dyspneeBorg: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-teal-600 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tests orthopédiques / neurologiques & réflexes
                </label>
                <textarea
                  rows={2}
                  value={bilan.testsSpecifiques.testsOrthopediques}
                  onChange={(e) =>
                    setBilan({
                      ...bilan,
                      testsSpecifiques: {
                        ...bilan.testsSpecifiques,
                        testsOrthopediques: e.target.value,
                      },
                    })
                  }
                  placeholder="Lasègue, Neer, Hawkins, Lachman, ROT..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </section>

            {/* Équilibre (TUG, Berg, Tinetti), Marche & Escaliers */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0F2942]">
                Transferts, Équilibre (TUG, Berg, Tinetti) & Marche
              </h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    TUG (secondes)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={bilan.fonctionnel.tugSeconds || ''}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, tugSeconds: e.target.value },
                      })
                    }
                    placeholder="Ex : 11.4"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Berg (/56)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={56}
                    value={bilan.fonctionnel.bergScore || ''}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, bergScore: e.target.value },
                      })
                    }
                    placeholder="Ex : 48"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tinetti (/28)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={bilan.fonctionnel.tinettiScore || ''}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, tinettiScore: e.target.value },
                      })
                    }
                    placeholder="Ex : 24"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Transferts</label>
                  <select
                    value={bilan.fonctionnel.transfers}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: {
                          ...bilan.fonctionnel,
                          transfers: e.target.value as ClinicalBilanData['fonctionnel']['transfers'],
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Autonome">Autonome</option>
                    <option value="Aide partielle">Aide partielle</option>
                    <option value="Aide totale">Aide totale</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Périmètre de marche
                  </label>
                  <input
                    type="text"
                    value={bilan.fonctionnel.perimetreMarche}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, perimetreMarche: e.target.value },
                      })
                    }
                    placeholder="Ex : 250 m avec canne"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Escaliers</label>
                  <input
                    type="text"
                    value={bilan.fonctionnel.escaliers}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, escaliers: e.target.value },
                      })
                    }
                    placeholder="Rampe nécessaire / marche alternée"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Impact AVQ
                  </label>
                  <input
                    type="text"
                    value={bilan.fonctionnel.avqImpact}
                    onChange={(e) =>
                      setBilan({
                        ...bilan,
                        fonctionnel: { ...bilan.fonctionnel, avqImpact: e.target.value },
                      })
                    }
                    placeholder="Difficulté habillage / chaussage..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Indice de Barthel Interactif (/100) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F2942]">
                  Indice de Barthel interactif
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Évaluation standardisée de l’autonomie dans les activités de la vie quotidienne.
                </p>
              </div>
              <div className="text-right">
                <p className="font-display text-3xl font-bold text-teal-700 tabular-nums">
                  {barthelTotal} <span className="text-base text-slate-400">/ 100</span>
                </p>
                <p className="text-xs font-semibold text-[#0F2942]">
                  {interpretBarthelScore(barthelTotal)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {BARTHEL_ITEMS.map((item) => {
                const currentScore =
                  bilan.qualiteVie.barthel?.[item.key] ?? DEFAULT_BARTHEL[item.key];
                return (
                  <div key={item.key} className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {item.label}
                    </label>
                    <select
                      value={currentScore}
                      onChange={(e) => updateBarthel(item.key, Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-teal-600 outline-none"
                    >
                      {item.options.map((opt) => (
                        <option key={opt.score} value={opt.score}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ======================================= */}
      {/* ÉTAPE 7 — RAPPORTS MÉDICAUX IA, SÉANCE SUIVANTE & PARTAGE */}
      {/* ======================================= */}
      {step === 7 && (
        <div className="space-y-6">
          {/* Générateur de prochaine séance */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F2942]">
                  Programme de la Prochaine Séance
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Générez un protocole précis (exercices, séries, répétitions, précautions) adapté
                  à la séance suivante du patient.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateNextSession}
                disabled={generatingSession}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {generatingSession ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Générer le Programme de la Prochaine Séance (Séance N° {totalSessionsDone + 1})
              </button>
            </div>

            {draft.nextSessionPlan && (
              <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-4 space-y-2">
                <p className="text-xs font-bold text-[#0F2942]">
                  Séance N° {draft.nextSessionPlan.sessionNumber} —{' '}
                  {new Date(draft.nextSessionPlan.generatedAt).toLocaleDateString('fr-FR')}
                </p>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {draft.nextSessionPlan.content}
                </div>
              </div>
            )}
          </section>

          {/* Générateur de Rapport Médical IA (3 étapes + Date + Questionnaire guidé) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B132B]">
                  Générer un Rapport Médical IA
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rendu exécutif sans astérisques Markdown, avec tableaux, graphiques, cadre Cachet & Signature et légende des abréviations.
                </p>
              </div>
              <div className="w-full sm:w-52">
                <label className="block text-xs font-semibold text-[#0B132B] mb-1">
                  Date du Rapport
                </label>
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'initial' as ReportType,
                  title: '1. Bilan Initial',
                  desc: 'BDK complet, DK/CIF, drapeaux rouges, protocole en 4 phases & auto-rééducation.',
                },
                {
                  id: 'monthly' as ReportType,
                  title: '2. Bilan Mensuel (Suivi)',
                  desc: 'Questionnaire évolutif guidé, comparatif EVA/RA/MMT et ajustements mensuels.',
                },
                {
                  id: 'final' as ReportType,
                  title: '3. Bilan Final (Fin / Annuel)',
                  desc: 'Synthèse début vs fin de prise en charge, graphiques et prévention des récidives.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReportType(opt.id)}
                  className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    reportType === opt.id
                      ? 'border-teal-600 bg-teal-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="font-display text-sm font-bold text-[#0B132B]">{opt.title}</p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{opt.desc}</p>
                </button>
              ))}
            </div>

            {/* Questionnaire d'Évaluation Évolutive (obligatoire pour Mensuel et Final) */}
            {reportType !== 'initial' && (
              <div className="rounded-xl border border-teal-200 bg-slate-50/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="font-display text-sm font-bold text-[#0B132B]">
                      Questionnaire d’Évaluation Évolutive ({reportType === 'monthly' ? 'Bilan Mensuel' : 'Bilan Final / Annuel'})
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Répondez à ces 6 critères pour qualifier automatiquement l’évolution du patient.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getEvolutionBadgeClasses(
                      autoEvolutionStatus
                    )}`}
                  >
                    Statut IA : {autoEvolutionStatus}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      1a. Douleur EVA initiale (/10)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={questionnaire.initialEva}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          initialEva: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      1b. Douleur EVA actuelle (/10)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={questionnaire.currentEva}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          currentEva: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      2. Gain d’amplitude articulaire (RA/RP)
                    </label>
                    <select
                      value={questionnaire.romGain}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          romGain: e.target.value as EvaluationQuestionnaire['romGain'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="Important">Important</option>
                      <option value="Modéré">Modéré</option>
                      <option value="Faible">Faible</option>
                      <option value="Aucun">Aucun</option>
                      <option value="En baisse">En baisse</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      3. Récupération force musculaire (MMT)
                    </label>
                    <select
                      value={questionnaire.strengthGain}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          strengthGain: e.target.value as EvaluationQuestionnaire['strengthGain'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="Important">Important</option>
                      <option value="Modéré">Modéré</option>
                      <option value="Faible">Faible</option>
                      <option value="Aucun">Aucun</option>
                      <option value="En baisse">En baisse</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      4. Amélioration fonctionnelle (AVQ, marche, TUG)
                    </label>
                    <select
                      value={questionnaire.functionalGain}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          functionalGain: e.target.value as EvaluationQuestionnaire['functionalGain'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="Autonome / Net progrès">Autonome / Net progrès</option>
                      <option value="Amélioration progressive">Amélioration progressive</option>
                      <option value="Stable">Stable</option>
                      <option value="Régression">Régression</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      5. Observance et tolérance aux exercices
                    </label>
                    <select
                      value={questionnaire.adherence}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          adherence: e.target.value as EvaluationQuestionnaire['adherence'],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="Bonne">Bonne</option>
                      <option value="Moyenne">Moyenne</option>
                      <option value="Difficultés">Difficultés</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      6. Séances réalisées sur la période
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={questionnaire.sessionsInPeriod}
                      onChange={(e) =>
                        setQuestionnaire({
                          ...questionnaire,
                          sessionsInPeriod: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Observations cliniques complémentaires (optionnel)
                    </label>
                    <input
                      type="text"
                      value={questionnaire.notes || ''}
                      onChange={(e) =>
                        setQuestionnaire({ ...questionnaire, notes: e.target.value })
                      }
                      placeholder="Ex : Reprise des escaliers sans rampe, légère fatigue en fin de séance"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateReport}
              disabled={generatingReport}
              className="inline-flex w-full sm:w-auto min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {generatingReport ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              {generatingReport
                ? 'Rédaction du rapport médical en cours...'
                : `Générer le ${
                    reportType === 'monthly'
                      ? 'Bilan Mensuel'
                      : reportType === 'final'
                      ? 'Bilan Final / Annuel'
                      : 'Bilan Initial'
                  }`}
            </button>
          </section>

          {/* Historique des rapports + Export & Partage */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 sm:px-6 py-4">
              <h3 className="font-display text-base font-bold text-[#0F2942]">
                Rapports générés ({draft.reports?.length || 0})
              </h3>
            </div>
            {(draft.reports?.length || 0) === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Aucun rapport généré pour ce patient. Choisissez un type ci-dessus pour lancer la
                rédaction.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(draft.reports || []).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex flex-col gap-3 px-4 sm:px-6 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#0F2942] truncate">{rep.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {new Date(rep.createdAt).toLocaleDateString('fr-FR')}
                        {rep.evolutionStatus ? ` · ${rep.evolutionStatus}` : ''}
                        {rep.sessionsThisMonth !== undefined
                          ? ` · ${rep.sessionsThisMonth} séance(s) ce mois`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewReport(rep)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs font-medium text-[#0F2942] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        Ouvrir
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportPdf(rep, draft, practitionerName, clinicCity)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF (.pdf)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadReportDocx(rep, draft, practitionerName, clinicCity, false)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Word (.docx)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          shareReportWhatsApp(
                            buildShareSummary(rep, draft, practitionerName, false)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Envoyer sur mon WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          shareReportEmail(
                            rep.title,
                            buildShareSummary(rep, draft, practitionerName, false)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Envoyer par Email
                      </button>
                      {enableArabicTranslation && (
                        <button
                          type="button"
                          onClick={() => setPreviewReport(rep)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                        >
                          <Languages className="h-3.5 w-3.5" />
                          Traduire en Arabe
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Navigation Précédent / Suivant */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 min-h-[44px] text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
          Étape précédente
        </button>

        <button
          type="button"
          onClick={async () => {
            await persist();
            if (step < 7) setStep((s) => s + 1);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 min-h-[44px] text-xs font-semibold text-white hover:bg-[#163A5D] cursor-pointer"
        >
          {step < 7 ? (
            <>
              Enregistrer & Étape suivante
              <ChevronRight className="h-4 w-4" />
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Enregistrer le dossier complet
            </>
          )}
        </button>
      </div>

      {previewReport && (
        <ReportPreviewModal
          patient={draft}
          report={previewReport}
          practitionerName={practitionerName}
          clinicCity={clinicCity}
          enableArabicTranslation={enableArabicTranslation}
          onClose={() => setPreviewReport(null)}
          onSaveTranslation={handleSaveTranslation}
        />
      )}
    </div>
  );
};
