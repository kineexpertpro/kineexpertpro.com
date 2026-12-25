import type {
  ClinicalBilanData,
  DocumentAnalysisResult,
  EvaluationQuestionnaire,
  PatientRecord,
} from '../types/clinical';
import {
  GONIOMETRY_ITEMS,
  MUSCLE_TESTING_ITEMS,
  computeBarthelTotal,
  findMatchingKnowledge,
  interpretBarthelScore,
} from './clinicalReference';
import { ABBREVIATION_LEGEND_TEXT, evaluateClinicalStatus } from './reportUtils';

export function buildLocalDocumentAnalysis(
  patientContext: string,
  documents: Array<{ category: string; fileName: string }>
): DocumentAnalysisResult {
  const categories = Array.from(new Set(documents.map((d) => d.category)));
  const fileNames = documents.map((d) => d.fileName).join(', ');
  const hasOrdonnance = categories.some((c) => c.toLowerCase().includes('kiné'));
  const hasMeds = categories.some((c) => c.toLowerCase().includes('médicam'));
  const hasImaging = categories.some((c) => c.toLowerCase().includes('imagerie') || c.toLowerCase().includes('emg') || c.toLowerCase().includes('examens'));
  const hasBio = categories.some((c) => c.toLowerCase().includes('biolog'));

  return {
    resumeGlobal: `${documents.length} document(s) enregistré(s) dans le dossier patient (${fileNames}). Synthèse locale structurée prête pour l’anamnèse clinique (${patientContext || 'contexte à compléter'}). Vérifiez visuellement les pièces jointes avant la première séance.`,
    seancesPrescrites: hasOrdonnance
      ? 'Ordonnance de kinésithérapie jointe — confirmez le nombre de séances et la fréquence hebdomadaire dans l’onglet Prescription.'
      : 'Aucune ordonnance de kinésithérapie identifiée parmi les pièces déposées.',
    restrictionsMedicales: [
      'Confirmer les éventuelles limites d’appui, d’amplitude ou de charge portées sur la prescription médicale.',
      'Respecter strictement les délais de consolidation ou protocoles post-opératoires applicables.',
    ],
    effetsSecondairesMedicaments: hasMeds
      ? [
          'Ordonnance médicamenteuse présente : vérifiez la prise d’anticoagulants (risque hémorragique), d’antihypertenseurs (hypotension orthostatique) ou de corticoïdes (fragilité tissulaire).',
        ]
      : ['Aucune ordonnance médicamenteuse jointe — interroger le patient sur son traitement habituel.'],
    resultatsImagerieEmg: hasImaging
      ? [
          'Examens complémentaires joints (EMG / IRM / Scanner / Radio) : reportez les conclusions clés et niveaux lésionnels dans le champ Diagnostic complémentaire.',
        ]
      : ['Aucun compte-rendu d’imagerie ou EMG joint à ce stade.'],
    alertesBiologiques: hasBio
      ? [
          'Bilan biologique joint : vérifier CRP/VS (inflammation/infection), hémoglobine (fatigabilité), INR (anticoagulation) et glycémie.',
        ]
      : ['Aucune analyse biologique jointe.'],
    aideAuBilan: [
      'Réaliser l’évaluation initiale de la douleur (EVA / EN / EVS) et rechercher les drapeaux rouges.',
      'Mesurer les amplitudes articulaires actives (RA) et passives (RP) des articulations concernées.',
      'Compléter le testing musculaire manuel (MMT / Daniels 0–5) et l’indice fonctionnel de Barthel si nécessaire.',
    ],
    analyzedAt: new Date().toISOString(),
  };
}

export function buildLocalNextSessionPlan(
  patient: PatientRecord,
  sessionNumber: number,
  totalEstimatedSessions?: number
): { content: string; generatedAt: string } {
  const latestBilan = patient.bilans?.[0];
  const eva = latestBilan?.douleur?.eva ?? 0;
  const pathologies = (patient.pathologies || []).join(', ') || 'Rééducation générale';
  const chronic = (patient.chronicConditions || []).join(', ');
  const knowledge = findMatchingKnowledge(patient.pathologies || [])[0];
  const totalLabel = totalEstimatedSessions ? ` / ${totalEstimatedSessions}` : '';
  const phase =
    sessionNumber <= 3
      ? 'Phase initiale (antalgie, déverrouillage articulaire doux et éducation)'
      : totalEstimatedSessions && sessionNumber >= Math.ceil(totalEstimatedSessions * 0.75)
      ? 'Phase avancée (renforcement fonctionnel, endurance et autonomie)'
      : 'Phase intermédiaire (gain d’amplitude, renforcement progressif et contrôle moteur)';

  const safetyNotes = [
    chronic ? `Terrain signalé (${chronic}) : adapter l’intensité et surveiller la tolérance cardio-respiratoire.` : 'Surveiller la tolérance à la douleur (EVA ≤ 4/10 pendant l’exercice, retour au niveau basal sous 24 h).',
    knowledge?.avoidErrors ? `Précaution clinique : ${knowledge.avoidErrors}` : 'Ne jamais forcer en fin d’amplitude ni dépasser le seuil de douleur aiguë.',
    knowledge?.redFlags ? `Signaux d’alarme à surveiller : ${knowledge.redFlags}` : 'Interrompre la séance en cas de malaise, douleur brutale ou signe inflammatoire aigu.',
  ];

  const content = [
    `1. Objectif principal de la Séance N° ${sessionNumber}${totalLabel}`,
    `${phase} pour ${patient.fullName} (${pathologies}). Douleur de référence : EVA ${eva}/10.`,
    '',
    '2. Préparation et techniques antalgiques / manuelles (10 à 15 min)',
    '• Accueil, réévaluation rapide de la douleur (EVA), raideur et récupération depuis la dernière séance.',
    '• Mobilisations articulaires douces actives-aidées ou passives dans le secteur indolore (5 à 8 min).',
    '• Techniques myofasciales / antalgiques locales adaptées à la tolérance tissulaire (5 min).',
    '',
    '3. Exercices précis (20 à 25 min)',
    `• Exercice 1 — Mobilité ciblée : 3 séries de 10 répétitions lentes, repos 45 s (amplitude progressive sans douleur).`,
    `• Exercice 2 — Renforcement analytique contrôlé : 3 séries de 10 à 12 répétitions, tempo 2-1-2, repos 60 s.`,
    `• Exercice 3 — Travail fonctionnel & proprioception : 3 séries de 45 s (transferts, équilibre ou geste quotidien ciblé), repos 45 s.`,
    `• Progression Séance N° ${sessionNumber} : ajuster la charge ou le nombre de répétitions uniquement si l’exécution reste fluide et sans compensation.`,
    '',
    '4. Critères de sécurité et consignes d’auto-rééducation',
    ...safetyNotes.map((n) => `• ${n}`),
    '• Auto-rééducation à domicile : 2 exercices simples quotidiens (5 à 10 min/jour), respiration régulière sans blocage.',
  ].join('\n');

  return { content, generatedAt: new Date().toISOString() };
}

export function buildLocalClinicalReport(payload: {
  patient: PatientRecord;
  bilan: ClinicalBilanData;
  practitionerName?: string;
  reportType?: 'initial' | 'monthly' | 'final';
  reportDate?: string;
  evolutionStatus?: string;
  sessionsThisMonth?: number;
  questionnaire?: EvaluationQuestionnaire;
}): { contentFr: string; createdAt: string; authorName?: string; reportDate?: string } {
  const { patient, bilan, practitionerName, reportType = 'initial', reportDate, questionnaire } = payload;
  const dateStr = reportDate || new Date().toISOString().slice(0, 10);
  const formattedDate = new Date(dateStr).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const totalSessionsDone =
    (patient.prescription?.baselineSessionsDone || 0) + (patient.sessions?.length || 0);
  const totalPrescribed =
    patient.prescription?.mode === 'months'
      ? (patient.prescription.monthsInput || 0) * (patient.prescription.frequencyPerWeek || 0) * 4
      : patient.prescription?.totalSessionsInput || 0;

  const computedEvo =
    payload.evolutionStatus ||
    (questionnaire ? evaluateClinicalStatus(questionnaire) : 'Bilan initial de référence');

  const romLines = GONIOMETRY_ITEMS.map((item) => {
    const m = bilan.articulaire?.[item.id];
    if (!m || (!m.activeRight && !m.activeLeft && !m.passiveRight && !m.passiveLeft)) return null;
    return `• ${item.joint} (${item.movement}, norme ${item.normalRange}) : RA D ${m.activeRight || '—'}° / G ${m.activeLeft || '—'}° · RP D ${m.passiveRight || '—'}° / G ${m.passiveLeft || '—'}°${m.pain ? ' [DLR]' : ''}`;
  }).filter(Boolean) as string[];

  const muscleLines = MUSCLE_TESTING_ITEMS.map((m) => {
    const e = bilan.musculaire?.[m.id];
    if (!e || (!e.right && !e.left)) return null;
    return `• ${m.name} (${m.root}) : D ${e.right || '—'} / G ${e.left || '—'}`;
  }).filter(Boolean) as string[];

  const barthelTotal = bilan.qualiteVie?.barthel ? computeBarthelTotal(bilan.qualiteVie.barthel) : null;
  const reportHeading =
    reportType === 'final'
      ? 'COMPTE-RENDU FINAL DE RÉÉDUCATION KINÉSITHÉRAPIQUE'
      : reportType === 'monthly'
      ? 'COMPTE-RENDU MENSUEL D’ÉVOLUTION KINÉSITHÉRAPIQUE'
      : 'BILAN DIAGNOSTIC KINÉSITHÉRAPIQUE INITIAL';

  const sections: string[] = [
    reportHeading,
    `Date du rapport : ${formattedDate}`,
    `Praticien : ${practitionerName || 'Kinésithérapeute'}`,
    '',
    '1. IDENTIFICATION & CONTEXTE CLINIQUE',
    `Patient(e) : ${patient.fullName} · ${patient.age > 0 ? `${patient.age} ans` : 'Âge non précisé'} · ${patient.sex}`,
    `Pathologie(s) : ${(patient.pathologies || []).join(', ') || 'À préciser'}${patient.customDiagnosis ? ` (${patient.customDiagnosis})` : ''}`,
    `Médecin prescripteur : ${patient.prescribingDoctor || 'Non renseigné'}`,
    `Terrain / antécédents : ${(patient.chronicConditions || []).join(', ') || 'Aucun antécédent chronique signalé'}`,
    `Suivi des séances : ${totalSessionsDone} séance(s) réalisée(s)${totalPrescribed > 0 ? ` sur ${totalPrescribed} prescrite(s)` : ''}${payload.sessionsThisMonth ? ` (${payload.sessionsThisMonth} ce mois)` : ''}`,
    `Évolution clinique globale : ${computedEvo}`,
    '',
    '2. ÉVALUATION DE LA DOULEUR & EXAMEN MORPHOLOGIQUE',
    `Douleur : EVA ${bilan.douleur?.eva ?? 0}/10 · EN ${bilan.douleur?.en ?? 0}/10 · EVS : ${bilan.douleur?.evs || 'Absente'}`,
    `Localisation : ${bilan.douleur?.localisation || 'Non précisée'} · Types : ${(bilan.douleur?.types || []).join(', ') || 'Non précisés'}`,
    `Observation morphologique : ${[...(bilan.morpho?.planFrontal || []), ...(bilan.morpho?.planSagittal || []), ...(bilan.morpho?.trophicite || [])].join(', ') || 'RAS'}${bilan.morpho?.notes ? ` — ${bilan.morpho.notes}` : ''}`,
    '',
    '3. BILAN ARTICULAIRE (GONIOMÉTRIE — RA / RP)',
    ...(romLines.length > 0 ? romLines : ['• Aucune mesure goniométrique enregistrée pour ce bilan.']),
    '',
    '4. BILAN MUSCULAIRE (MMT — COTATION DE DANIELS & WORTHINGHAM)',
    ...(muscleLines.length > 0 ? muscleLines : ['• Aucune cotation musculaire enregistrée pour ce bilan.']),
    '',
    '5. BILAN FONCTIONNEL, AUTONOMIE & TESTS SPÉCIFIQUES',
    `Transferts : ${bilan.fonctionnel?.transfers || 'Autonome'} · Périmètre de marche : ${bilan.fonctionnel?.perimetreMarche || 'Non précisé'}`,
    `Tests fonctionnels : TUG ${bilan.fonctionnel?.tugSeconds || '—'} s · Berg ${bilan.fonctionnel?.bergScore || '—'}/56 · Tinetti ${bilan.fonctionnel?.tinettiScore || '—'}/28`,
    barthelTotal !== null
      ? `Indice de Barthel : ${barthelTotal}/100 (${interpretBarthelScore(barthelTotal)})`
      : 'Indice de Barthel : Non renseigné',
    bilan.testsSpecifiques?.observations ? `Observations : ${bilan.testsSpecifiques.observations}` : '',
    '',
    '6. SYNTHÈSE, DIAGNOSTIC KINÉSITHÉRAPIQUE (DK / CIF) & OBJECTIFS',
    `Déficiences : ${bilan.synthese?.deficiences || 'À compléter selon l’examen clinique.'}`,
    `Limitations d’activité : ${bilan.synthese?.limitationsActivite || 'À préciser dans les AVQ.'}`,
    `Diagnostic kinésithérapique : ${bilan.synthese?.diagnosticKine || 'Prise en charge rééducative en cours.'}`,
    `Objectifs à court / moyen / long terme : ${[bilan.synthese?.objectifsCourtTerme, bilan.synthese?.objectifsMoyenTerme, bilan.synthese?.objectifsLongTerme].filter(Boolean).join(' · ') || 'Antalgie, gain de mobilité, renforcement progressif et autonomie fonctionnelle.'}`,
    `Plan de traitement : ${bilan.synthese?.planTraitement || 'Kinésithérapie analytique et fonctionnelle adaptée, éducation thérapeutique et auto-rééducation.'}`,
    '',
    ...(questionnaire
      ? [
          '7. SYNTHÈSE ÉVOLUTIVE (QUESTIONNAIRE CLINIQUE)',
          `EVA initiale : ${questionnaire.initialEva}/10 → EVA actuelle : ${questionnaire.currentEva}/10`,
          `Gain articulaire (RA/RP) : ${questionnaire.romGain} · Gain de force (MMT) : ${questionnaire.strengthGain}`,
          `Évolution fonctionnelle (AVQ) : ${questionnaire.functionalGain} · Observance : ${questionnaire.adherence}`,
          questionnaire.notes ? `Remarques du praticien : ${questionnaire.notes}` : '',
          '',
        ]
      : []),
    'RECOMMANDATIONS',
    reportType === 'final'
      ? 'Fin de cycle de rééducation atteinte. Poursuite conseillée des exercices d’entretien à domicile et réévaluation médicale si récidive.'
      : 'Poursuite recommandée du programme de rééducation selon la fréquence prescrite avec réévaluation régulière de la douleur et des objectifs fonctionnels.',
    '',
    ABBREVIATION_LEGEND_TEXT,
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

  return {
    contentFr: sections.join('\n'),
    createdAt: new Date().toISOString(),
    authorName: practitionerName,
    reportDate: dateStr,
  };
}
