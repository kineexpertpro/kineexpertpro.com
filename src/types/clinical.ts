export type UserRole = 'admin' | 'practitioner';
export type AccountStatus = 'active' | 'trial' | 'suspended';
export type Morphotype = 'Ectomorphe' | 'Mésomorphe' | 'Endomorphe';
export type PatientSex = 'Femme' | 'Homme' | 'Autre';

export type DanielsGrade =
  | ''
  | '0/5'
  | '1/5'
  | '2/5'
  | '3-/5'
  | '3/5'
  | '3+/5'
  | '4-/5'
  | '4/5'
  | '4+/5'
  | '5/5';

export type JointStatus = 'Libre' | 'Limitée' | 'Ankylosée';

export interface UserProfile {
  id: string;
  role: UserRole;
  status: AccountStatus;
  fullName: string;
  username?: string;
  email: string;
  phone: string;
  clinicCity: string;
  specialty: string;
  createdAt: string;
  lastActiveAt: string;
  trialEndsAt: string | null; // null = illimité
  enableArabicTranslation: boolean;
  patientsCount?: number;
  bilansCount?: number;
  reportsCount?: number;
  remainingTrialDays?: number | null;
}

export interface Invitation {
  id: string;
  code: string;
  createdAt: string;
  trialDays: number | null; // null = illimité
  note: string;
  usedByName?: string;
  usedAt?: string;
}

export interface UploadedMedicalDoc {
  id: string;
  category:
    | 'Ordonnance de Kinésithérapie'
    | 'Ordonnance Médicamenteuse'
    | 'Examens Complémentaires (EMG, IRM, Scanner, Radio)'
    | 'Bilans Biologiques / Analyses';
  fileName: string;
  mimeType: string;
  dataBase64: string;
  uploadedAt: string;
}

export interface DocumentAnalysisResult {
  resumeGlobal: string;
  seancesPrescrites: string;
  restrictionsMedicales: string[];
  effetsSecondairesMedicaments: string[];
  resultatsImagerieEmg: string[];
  alertesBiologiques: string[];
  aideAuBilan: string[];
  analyzedAt: string;
}

export interface PrescriptionConfig {
  mode: 'sessions' | 'months';
  totalSessionsInput: number;
  monthsInput: number;
  frequencyPerWeek: number;
  baselineSessionsDone: number;
  baselineConfirmed: boolean;
}

export interface SessionEntry {
  id: string;
  sessionNumber: number;
  date: string;
  notes: string;
  painEva?: number;
}

export interface JointMeasurement {
  activeRight: string;
  activeLeft: string;
  passiveRight: string;
  passiveLeft: string;
  pain: boolean;
  status: JointStatus;
}

export interface MuscleGradeEntry {
  right: DanielsGrade;
  left: DanielsGrade;
}

export interface MorphoMensuration {
  label: string;
  rightCm: string;
  leftCm: string;
}

export type ReportType = 'initial' | 'monthly' | 'final';
export type EvolutionStatus =
  | 'En nette amélioration'
  | 'En amélioration progressive'
  | 'En amélioration'
  | 'État stationnaire / Stable'
  | 'Stable'
  | 'En régression';

export interface EvaluationQuestionnaire {
  initialEva: number;
  currentEva: number;
  romGain: 'Important' | 'Modéré' | 'Faible' | 'Aucun' | 'En baisse';
  strengthGain: 'Important' | 'Modéré' | 'Faible' | 'Aucun' | 'En baisse';
  functionalGain: 'Autonome / Net progrès' | 'Amélioration progressive' | 'Stable' | 'Régression';
  adherence: 'Bonne' | 'Moyenne' | 'Difficultés';
  sessionsInPeriod: number;
  notes?: string;
}

export interface ReportComparisonSnapshot {
  evaInitial: number;
  evaCurrent: number;
  barthelInitial?: number;
  barthelCurrent?: number;
  joints: Array<{ label: string; initialRa: string; currentRa: string; initialRp: string; currentRp: string; normal: string }>;
  muscles: Array<{ label: string; root: string; initialGrade: string; currentGrade: string }>;
}

export interface BarthelScores {
  alimentation: number; // 0, 5, 10
  bain: number; // 0, 5
  toilette: number; // 0, 5
  habillage: number; // 0, 5, 10
  continenceFecale: number; // 0, 5, 10
  continenceUrinaire: number; // 0, 5, 10
  wc: number; // 0, 5, 10
  transferts: number; // 0, 5, 10, 15
  mobilite: number; // 0, 5, 10, 15
  escaliers: number; // 0, 5, 10
}

export interface ClinicalBilanData {
  id: string;
  date: string;
  // Morphologique & Trophique
  morpho: {
    planFrontal: string[];
    planSagittal: string[];
    trophicite: string[];
    etatCutane: string[];
    attitudeAntalgique: string;
    mensurations: MorphoMensuration[];
    notes: string;
  };
  // Douleur
  douleur: {
    eva: number;
    en: number;
    evs: 'Absente' | 'Faible' | 'Modérée' | 'Intense' | 'Extrême';
    types: string[];
    localisation: string;
    horaire: string[];
    facteursAggravants: string;
    facteursSoulageants: string;
  };
  // Articulaire
  articulaire: Record<string, JointMeasurement>;
  // Musculaire (Daniels & Worthingham)
  musculaire: Record<string, MuscleGradeEntry>;
  // Sensitif & Neurologique
  neurologique: {
    sensibiliteSuperficielle: 'Normale' | 'Hypoesthésie' | 'Anesthésie' | 'Hyperesthésie';
    sensibiliteProfonde: 'Normale' | 'Altérée';
    paresthesies: string;
    reflexes: string;
    tonus: 'Normal' | 'Hypotonie' | 'Hypertonie spastique' | 'Hypertonie plastique';
    ashworth: string;
    coordination: string;
    equilibre: string;
  };
  // Fonctionnel, Équilibre & Marche
  fonctionnel: {
    transfers: 'Autonome' | 'Aide partielle' | 'Aide totale';
    marche: string;
    aidesTechniques: string[];
    perimetreMarche: string;
    escaliers: string;
    avqImpact: string;
    tugSeconds?: string;
    bergScore?: string;
    tinettiScore?: string;
  };
  // Respiratoire & Cardiovasculaire
  cardioRespi: {
    frequenceRespiratoire: string;
    spo2: string;
    dyspneeBorg: number;
    frequenceCardiaque: string;
    tensionArterielle: string;
    encombrement: 'Absent' | 'Modéré' | 'Important';
    auscultation: string;
  };
  // Tests Spécifiques & Drapeaux Rouges
  testsSpecifiques: {
    testsOrthopediques: string;
    testsNeurologiques: string;
    drapeauxRougesDetectes: string[];
    observations: string;
  };
  // Autonomie, Qualité de Vie & Indice de Barthel
  qualiteVie: {
    scoreAutonomie: 'Indépendant' | 'Légère dépendance' | 'Dépendance modérée' | 'Dépendance sévère';
    participationSociale: string;
    motivationPatient: 'Élevée' | 'Moyenne' | 'Faible';
    objectifsPatient: string;
    facteursPsychosociaux: string;
    barthel?: BarthelScores;
  };
  // Synthèse & Diagnostic Kinésithérapique
  synthese: {
    deficiences: string;
    limitationsActivite: string;
    restrictionsParticipation: string;
    diagnosticKine: string;
    objectifsCourtTerme: string;
    objectifsMoyenTerme: string;
    objectifsLongTerme: string;
    planTraitement: string;
  };
}

export interface GeneratedReport {
  id: string;
  createdAt: string;
  reportDate?: string;
  authorName?: string;
  title: string;
  reportType?: ReportType;
  evolutionStatus?: EvolutionStatus;
  sessionsThisMonth?: number;
  questionnaire?: EvaluationQuestionnaire;
  comparison?: ReportComparisonSnapshot;
  contentFr: string;
  contentAr?: string;
}

export interface PatientRecord {
  id: string;
  practitionerId: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  age: number;
  sex: PatientSex;
  phone: string;
  profession: string;
  prescribingDoctor: string;
  startDate: string;
  heightCm: number;
  weightKg: number;
  morphotype: Morphotype;
  pathologies: string[];
  customDiagnosis: string;
  chronicConditions: string[];
  chronicNotes: string;
  prescription: PrescriptionConfig;
  sessions: SessionEntry[];
  nextSessionPlan?: {
    sessionNumber: number;
    generatedAt: string;
    content: string;
  };
  documents: UploadedMedicalDoc[];
  documentAnalysis?: DocumentAnalysisResult;
  bilans: ClinicalBilanData[];
  reports: GeneratedReport[];
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalKnowledgeEntry {
  id: string;
  category: string;
  name: string;
  strategy: string;
  challenges: string;
  avoidErrors: string;
  redFlags: string;
}

export interface AdminOverviewResponse {
  totalPractitioners: number;
  activeCount: number;
  trialCount: number;
  suspendedCount: number;
  totalPatients: number;
  totalBilans: number;
  totalReports: number;
  practitioners: UserProfile[];
  invitations: Invitation[];
}
