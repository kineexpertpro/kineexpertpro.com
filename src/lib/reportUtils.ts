import { GONIOMETRY_ITEMS, MUSCLE_TESTING_ITEMS, computeBarthelTotal } from '../data/clinicalData';
import type {
  ClinicalBilanData,
  EvaluationQuestionnaire,
  EvolutionStatus,
  PatientRecord,
  ReportComparisonSnapshot,
} from '../types/clinical';

export interface ClinicalAbbreviation {
  code: string;
  label: string;
  detail: string;
}

export const CLINICAL_ABBREVIATIONS: ClinicalAbbreviation[] = [
  { code: 'EVA', label: 'Échelle Visuelle Analogique de la douleur', detail: 'Intensité de la douleur de 0 (aucune) à 10 (maximale).' },
  { code: 'EN', label: 'Échelle Numérique', detail: 'Auto-évaluation chiffrée de la douleur (0 à 10).' },
  { code: 'EVS', label: 'Échelle Verbale Simple', detail: 'Qualificatif verbal (Absente, Faible, Modérée, Intense, Extrême).' },
  { code: 'RA', label: 'Mobilité / Amplitude Articulaire Active', detail: 'Amplitude mesurée lors d’un mouvement actif réalisé par le patient.' },
  { code: 'RP', label: 'Mobilité / Amplitude Articulaire Passive', detail: 'Amplitude mesurée lors d’une mobilisation passive par le praticien.' },
  { code: 'DLR', label: 'Douleur', detail: 'Présence d’une douleur lors de l’amplitude ou du test.' },
  { code: 'MMT', label: 'Testing Musculaire Manuel', detail: 'Cotation de Daniels & Worthingham de 0/5 à 5/5.' },
  { code: 'AVQ', label: 'Activités de la Vie Quotidienne', detail: 'Habillage, toilette, alimentation, transferts et déplacements.' },
  { code: 'TUG', label: 'Timed Up and Go', detail: 'Test chronométré d’équilibre fonctionnel et de risque de chute (en secondes).' },
  { code: 'MIF', label: 'Mesure d’Indépendance Fonctionnelle', detail: 'Score global d’autonomie fonctionnelle et cognitive.' },
  { code: 'IMC', label: 'Indice de Masse Corporelle', detail: 'Rapport poids / taille² exprimé en kg/m².' },
  { code: 'DK', label: 'Diagnostic Kinésithérapique', detail: 'Synthèse clinique orientant les objectifs et le plan de rééducation.' },
  { code: 'CIF', label: 'Classification Internationale du Fonctionnement', detail: 'Modèle Déficiences / Limitations d’activité / Restrictions de participation.' },
];

export const ABBREVIATION_LEGEND_TEXT =
  'Légende des abréviations : EVA (Échelle Visuelle Analogique) · EN (Échelle Numérique) · EVS (Échelle Verbale Simple) · RA (Amplitude Articulaire Active) · RP (Amplitude Articulaire Passive) · DLR (Douleur) · MMT (Testing Musculaire Manuel Daniels & Worthingham 0–5) · AVQ (Activités de la Vie Quotidienne) · TUG (Timed Up and Go) · MIF (Mesure d’Indépendance Fonctionnelle) · IMC (Indice de Masse Corporelle) · DK (Diagnostic Kinésithérapique) · CIF (Classification Internationale du Fonctionnement).';

/**
 * Supprime tous les symboles Markdown bruts (**, ###, *, #, backticks).
 */
export function stripMarkdownClean(raw: string): string {
  return (raw || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\*\s+/gm, '• ')
    .replace(/^-\s+/gm, '• ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Détermine automatiquement le statut clinique à partir du questionnaire évolutif.
 */
export function evaluateClinicalStatus(q: EvaluationQuestionnaire): EvolutionStatus {
  let score = 0;

  const evaDelta = q.initialEva - q.currentEva;
  if (evaDelta >= 3) score += 2;
  else if (evaDelta >= 1) score += 1;
  else if (evaDelta < 0) score -= 2;

  const gainPoints = (val: string) => {
    if (val === 'Important') return 2;
    if (val === 'Modéré') return 1;
    if (val === 'Faible') return 0.5;
    if (val === 'En baisse') return -2;
    return 0;
  };
  score += gainPoints(q.romGain);
  score += gainPoints(q.strengthGain);

  if (q.functionalGain === 'Autonome / Net progrès') score += 2;
  else if (q.functionalGain === 'Amélioration progressive') score += 1;
  else if (q.functionalGain === 'Régression') score -= 2;

  if (score >= 5) return 'En nette amélioration';
  if (score >= 2) return 'En amélioration progressive';
  if (score <= -1.5) return 'En régression';
  return 'État stationnaire / Stable';
}

export function danielsToNumeric(grade?: string): number {
  if (!grade) return 0;
  const base = parseFloat(grade.split('/')[0].replace('+', '.3').replace('-', ''));
  if (Number.isNaN(base)) return 0;
  if (grade.includes('-')) return Math.max(0, base - 0.3);
  return base;
}

export function buildReportComparisonSnapshot(
  patient: PatientRecord,
  currentBilan: ClinicalBilanData,
  questionnaire?: EvaluationQuestionnaire
): ReportComparisonSnapshot {
  const ordered = [...(patient.bilans || [])];
  const initialBilan = ordered.length > 0 ? ordered[ordered.length - 1] : currentBilan;

  const joints: ReportComparisonSnapshot['joints'] = [];
  for (const item of GONIOMETRY_ITEMS) {
    const cur = currentBilan.articulaire?.[item.id];
    const ini = initialBilan.articulaire?.[item.id];
    const hasData =
      cur?.activeRight || cur?.activeLeft || cur?.passiveRight || cur?.passiveLeft || ini?.activeRight || ini?.activeLeft;
    if (!hasData) continue;
    joints.push({
      label: `${item.joint} — ${item.movement}`,
      normal: item.normalRange,
      initialRa: ini?.activeRight || ini?.activeLeft || '—',
      currentRa: cur?.activeRight || cur?.activeLeft || '—',
      initialRp: ini?.passiveRight || ini?.passiveLeft || '—',
      currentRp: cur?.passiveRight || cur?.passiveLeft || '—',
    });
    if (joints.length >= 10) break;
  }

  const muscles: ReportComparisonSnapshot['muscles'] = [];
  for (const m of MUSCLE_TESTING_ITEMS) {
    const cur = currentBilan.musculaire?.[m.id];
    const ini = initialBilan.musculaire?.[m.id];
    const hasData = cur?.right || cur?.left || ini?.right || ini?.left;
    if (!hasData) continue;
    muscles.push({
      label: m.name,
      root: m.root,
      initialGrade: ini?.right || ini?.left || '—',
      currentGrade: cur?.right || cur?.left || '—',
    });
    if (muscles.length >= 10) break;
  }

  return {
    evaInitial: questionnaire ? questionnaire.initialEva : initialBilan.douleur?.eva ?? 0,
    evaCurrent: questionnaire ? questionnaire.currentEva : currentBilan.douleur?.eva ?? 0,
    barthelInitial: initialBilan.qualiteVie?.barthel ? computeBarthelTotal(initialBilan.qualiteVie.barthel) : undefined,
    barthelCurrent: currentBilan.qualiteVie?.barthel ? computeBarthelTotal(currentBilan.qualiteVie.barthel) : undefined,
    joints,
    muscles,
  };
}

export function getEvolutionBadgeClasses(status?: string): string {
  if (!status) return 'bg-slate-100 text-slate-700 border-slate-200';
  if (status.includes('nette')) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status.includes('amélioration')) return 'bg-teal-50 text-teal-800 border-teal-200';
  if (status.includes('régression')) return 'bg-red-50 text-red-800 border-red-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}
