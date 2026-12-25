import type {
  AdminOverviewResponse,
  EvaluationQuestionnaire,
  Invitation,
  PatientRecord,
  UserProfile,
} from '../types/clinical';
import {
  buildAdminOverview,
  clearLocalSession,
  emitLocalEvent,
  findUserById,
  generateId,
  hashSecret,
  isTrialExpired,
  loadLocalSession,
  loadLocalStore,
  normalizeUsername,
  saveLocalSession,
  saveLocalStore,
  subscribeLocalEvents,
  toPublicUser,
  verifySecret,
  type LocalStoreState,
  type StoredUser,
} from './localStore';
import {
  buildLocalClinicalReport,
  buildLocalDocumentAnalysis,
  buildLocalNextSessionPlan,
} from './clientClinicalEngine';

let inMemoryToken: string | null = null;
let onSuspendedCallback: ((message: string) => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setSuspendedHandler(cb: (message: string) => void): void {
  onSuspendedCallback = cb;
}

function getCurrentAuthedUser(state: LocalStoreState): StoredUser {
  const session = loadLocalSession(inMemoryToken);
  if (!session) {
    throw new Error('Session expirée ou invalide.');
  }
  const user = findUserById(state, session.userId);
  if (!user) {
    clearLocalSession();
    throw new Error('Compte introuvable.');
  }
  if (user.role === 'practitioner' && user.status === 'suspended') {
    const msg = "Accès suspendu par l'administrateur";
    onSuspendedCallback?.(msg);
    throw new Error(msg);
  }
  if (user.role === 'practitioner' && isTrialExpired(user)) {
    throw new Error(
      "Votre période d'essai a expiré. Veuillez contacter l'administrateur principal."
    );
  }
  user.lastActiveAt = new Date().toISOString();
  return user;
}

function requireAdminUser(state: LocalStoreState): StoredUser {
  const user = getCurrentAuthedUser(state);
  if (user.role !== 'admin') {
    throw new Error('Accès réservé à l’administrateur principal.');
  }
  return user;
}

export const api = {
  authStatus: async (): Promise<{ adminConfigured: boolean; envOverrideActive: boolean }> => {
    const state = loadLocalStore();
    return {
      adminConfigured: Boolean(state.adminConfigured && state.adminUser),
      envOverrideActive: false,
    };
  },

  setupAdmin: async (payload: {
    username: string;
    secretCode: string;
    fullName?: string;
  }): Promise<{ token: string; user: UserProfile }> => {
    const username = payload.username.trim().normalize('NFC');
    const secretCode = payload.secretCode.trim();
    if (username.length < 3 || secretCode.length < 6) {
      throw new Error(
        "Veuillez saisir un nom d'utilisateur (min. 3 caractères) et un code secret (min. 6 caractères)."
      );
    }
    const state = loadLocalStore();
    const now = new Date().toISOString();
    const adminUser: StoredUser = {
      id: state.adminUser?.id || generateId('admin'),
      role: 'admin',
      status: 'active',
      fullName: payload.fullName?.trim() || state.adminUser?.fullName || 'Administrateur Principal',
      username,
      email: 'admin@kineexpert.local',
      phone: state.adminUser?.phone || '',
      clinicCity: state.adminUser?.clinicCity || 'Direction Générale',
      specialty: state.adminUser?.specialty || 'Kinésithérapeute Généraliste',
      password: await hashSecret(secretCode),
      createdAt: state.adminUser?.createdAt || now,
      lastActiveAt: now,
      trialEndsAt: null,
      enableArabicTranslation: state.adminUser?.enableArabicTranslation ?? false,
    };
    state.adminUser = adminUser;
    state.adminConfigured = true;
    saveLocalStore(state);
    const token = saveLocalSession(adminUser.id, 'admin');
    setAuthToken(token);
    return { token, user: toPublicUser(adminUser, state) };
  },

  loginAdmin: async (payload: {
    username: string;
    secretCode: string;
  }): Promise<{ token: string; user: UserProfile }> => {
    const username = payload.username.trim().normalize('NFC');
    const secretCode = payload.secretCode.trim();
    const state = loadLocalStore();

    // Auto-setup cleanly on a brand-new device (empty localStorage) without ever showing an error
    if (!state.adminConfigured || !state.adminUser) {
      if (username.length < 3 || secretCode.length < 6) {
        throw new Error(
          "Nouvel appareil détecté : saisissez un nom d'utilisateur (min. 3 caractères) et un code secret (min. 6 caractères)."
        );
      }
      const now = new Date().toISOString();
      const adminUser: StoredUser = {
        id: generateId('admin'),
        role: 'admin',
        status: 'active',
        fullName: 'Administrateur Principal',
        username,
        email: username.includes('@') ? username.toLowerCase() : 'kineexpertpro@gmail.com',
        phone: '',
        clinicCity: 'Direction Générale',
        specialty: 'Kinésithérapeute Généraliste',
        password: await hashSecret(secretCode),
        createdAt: now,
        lastActiveAt: now,
        trialEndsAt: null,
        enableArabicTranslation: false,
      };
      state.adminUser = adminUser;
      state.adminConfigured = true;
      saveLocalStore(state);
      const token = saveLocalSession(adminUser.id, 'admin');
      setAuthToken(token);
      return { token, user: toPublicUser(adminUser, state) };
    }

    const usernameMatches =
      normalizeUsername(username) === normalizeUsername(state.adminUser.username || '') ||
      (normalizeUsername(username) === 'kineexpertpro@gmail.com' &&
        normalizeUsername(state.adminUser.email || '') === 'kineexpertpro@gmail.com');
    const secretMatches = await verifySecret(secretCode, state.adminUser.password);
    if (!usernameMatches || !secretMatches) {
      throw new Error("Nom d'utilisateur ou code secret incorrect.");
    }
    state.adminUser.lastActiveAt = new Date().toISOString();
    saveLocalStore(state);
    const token = saveLocalSession(state.adminUser.id, 'admin');
    setAuthToken(token);
    return { token, user: toPublicUser(state.adminUser, state) };
  },

  clearAdminCredentials: (): void => {
    const state = loadLocalStore();
    // Wipe only Admin auth lock; preserve all patients, bilans, practitioners, and invitations.
    state.adminConfigured = false;
    if (state.adminUser) {
      state.adminUser.username = '';
    }
    saveLocalStore(state);
    clearLocalSession();
    setAuthToken(null);
  },

  hasAdminConfiguredSync: (): boolean => {
    const state = loadLocalStore();
    return Boolean(state.adminConfigured && state.adminUser && state.adminUser.username);
  },

  resetAdminCredentials: async (payload: {
    newUsername: string;
    newSecretCode: string;
    googleIdToken?: string;
    recoveryCode?: string;
  }): Promise<{ token: string; user: UserProfile }> => {
    const newUsername = payload.newUsername.trim().normalize('NFC');
    const newSecretCode = payload.newSecretCode.trim();
    if (newUsername.length < 3 || newSecretCode.length < 6) {
      throw new Error(
        'Veuillez saisir un nouveau nom d’utilisateur (min. 3 caractères) et un nouveau code secret (min. 6 caractères).'
      );
    }
    const state = loadLocalStore();
    const now = new Date().toISOString();
    if (state.adminUser) {
      // Overwrite credentials ONLY — preserve all patients, bilans, practitioners, and invitations.
      state.adminUser.username = newUsername;
      state.adminUser.password = await hashSecret(newSecretCode);
      state.adminUser.lastActiveAt = now;
    } else {
      state.adminUser = {
        id: generateId('admin'),
        role: 'admin',
        status: 'active',
        fullName: 'Administrateur Principal',
        username: newUsername,
        email: 'admin@kineexpert.local',
        phone: '',
        clinicCity: 'Direction Générale',
        specialty: 'Kinésithérapeute Généraliste',
        password: await hashSecret(newSecretCode),
        createdAt: now,
        lastActiveAt: now,
        trialEndsAt: null,
        enableArabicTranslation: false,
      };
    }
    state.adminConfigured = true;
    saveLocalStore(state);
    const token = saveLocalSession(state.adminUser.id, 'admin');
    setAuthToken(token);
    emitLocalEvent('user:updated', { user: toPublicUser(state.adminUser, state) });
    return { token, user: toPublicUser(state.adminUser, state) };
  },

  updateAdminCreds: async (payload: {
    username: string;
    newSecretCode?: string;
    fullName?: string;
  }): Promise<{ user: UserProfile }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    if (!state.adminUser) throw new Error('Compte administrateur introuvable.');
    const cleaned = payload.username.trim().normalize('NFC');
    if (cleaned.length < 3) {
      throw new Error('Le nom d’utilisateur doit contenir au moins 3 caractères.');
    }
    state.adminUser.username = cleaned;
    if (payload.fullName?.trim()) {
      state.adminUser.fullName = payload.fullName.trim();
    }
    if (payload.newSecretCode?.trim()) {
      if (payload.newSecretCode.trim().length < 6) {
        throw new Error('Le nouveau code secret doit contenir au moins 6 caractères.');
      }
      state.adminUser.password = await hashSecret(payload.newSecretCode.trim());
    }
    state.adminUser.lastActiveAt = new Date().toISOString();
    saveLocalStore(state);
    const publicUser = toPublicUser(state.adminUser, state);
    emitLocalEvent('user:updated', { user: publicUser });
    return { user: publicUser };
  },

  registerPractitioner: async (payload: {
    fullName: string;
    clinicCity: string;
    phone: string;
    email: string;
    specialty: string;
    password: string;
    inviteCode?: string;
  }): Promise<{ token: string; user: UserProfile }> => {
    const emailLower = payload.email.trim().toLowerCase();
    const password = payload.password.trim();
    if (payload.fullName.trim().length < 2 || !emailLower || password.length < 6) {
      throw new Error(
        'Veuillez remplir tous les champs obligatoires (mot de passe min. 6 caractères).'
      );
    }
    const state = loadLocalStore();
    if (state.practitioners.some((p) => p.email.toLowerCase() === emailLower)) {
      throw new Error('Un compte praticien existe déjà avec cette adresse email.');
    }

    let trialDays: number | null = 14;
    let initialStatus: 'active' | 'trial' = 'trial';
    const inviteCode = payload.inviteCode?.trim().toUpperCase();
    if (inviteCode) {
      const invite = state.invitations.find((inv) => inv.code.toUpperCase() === inviteCode);
      if (invite) {
        if (invite.trialDays === null) {
          trialDays = null;
          initialStatus = 'active';
        } else {
          trialDays = invite.trialDays;
          initialStatus = 'trial';
        }
        invite.usedByName = payload.fullName.trim();
        invite.usedAt = new Date().toISOString();
      }
    }

    const now = new Date();
    const trialEndsAt =
      trialDays === null
        ? null
        : new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000).toISOString();

    const newPractitioner: StoredUser = {
      id: generateId('kine'),
      role: 'practitioner',
      status: initialStatus,
      fullName: payload.fullName.trim(),
      email: emailLower,
      phone: payload.phone.trim(),
      clinicCity: payload.clinicCity.trim(),
      specialty: payload.specialty.trim(),
      password: await hashSecret(password),
      createdAt: now.toISOString(),
      lastActiveAt: now.toISOString(),
      trialEndsAt,
      enableArabicTranslation: false,
    };

    state.practitioners.push(newPractitioner);
    saveLocalStore(state);
    emitLocalEvent('practitioner:updated', { practitionerId: newPractitioner.id });

    const token = saveLocalSession(newPractitioner.id, 'practitioner');
    setAuthToken(token);
    return { token, user: toPublicUser(newPractitioner, state) };
  },

  loginPractitioner: async (payload: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: UserProfile }> => {
    const emailLower = payload.email.trim().toLowerCase();
    const password = payload.password.trim();
    const state = loadLocalStore();
    if (state.practitioners.length === 0) {
      throw new Error(
        "Aucun compte praticien n'est encore enregistré sur cet appareil. Ouvrez l'onglet « Créer un compte » pour vous inscrire instantanément."
      );
    }
    const user = state.practitioners.find((p) => p.email.toLowerCase() === emailLower);
    if (!user || !(await verifySecret(password, user.password))) {
      throw new Error('Adresse email ou mot de passe incorrect.');
    }
    if (user.status === 'suspended') {
      throw new Error("Accès suspendu par l'administrateur");
    }
    if (isTrialExpired(user)) {
      throw new Error(
        "Votre période d'essai a expiré. Veuillez contacter l'administrateur principal."
      );
    }
    user.lastActiveAt = new Date().toISOString();
    saveLocalStore(state);
    const token = saveLocalSession(user.id, 'practitioner');
    setAuthToken(token);
    return { token, user: toPublicUser(user, state) };
  },

  logout: async (): Promise<{ ok: boolean }> => {
    clearLocalSession();
    setAuthToken(null);
    return { ok: true };
  },

  me: async (): Promise<{ user: UserProfile }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    return { user: toPublicUser(user, state) };
  },

  updateSettings: async (payload: Partial<UserProfile>): Promise<{ user: UserProfile }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    if (typeof payload.enableArabicTranslation === 'boolean') {
      user.enableArabicTranslation = payload.enableArabicTranslation;
    }
    if (payload.clinicCity !== undefined) user.clinicCity = payload.clinicCity;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.specialty !== undefined) user.specialty = payload.specialty;
    if (payload.fullName !== undefined && payload.fullName.trim().length >= 2) {
      user.fullName = payload.fullName.trim();
    }
    saveLocalStore(state);
    const publicUser = toPublicUser(user, state);
    emitLocalEvent('user:updated', { user: publicUser });
    return { user: publicUser };
  },

  adminOverview: async (): Promise<AdminOverviewResponse> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    return buildAdminOverview(state);
  },

  createInvitation: async (payload: {
    trialDays: number | null;
    note?: string;
  }): Promise<{ invitation: Invitation }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    const code = `KIN-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    const invitation: Invitation = {
      id: generateId('inv'),
      code,
      createdAt: new Date().toISOString(),
      trialDays: payload.trialDays,
      note: (payload.note || '').trim(),
    };
    state.invitations.unshift(invitation);
    saveLocalStore(state);
    emitLocalEvent('invitation:updated', { invitationId: invitation.id });
    return { invitation };
  },

  deleteInvitation: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    state.invitations = state.invitations.filter((inv) => inv.id !== id);
    saveLocalStore(state);
    emitLocalEvent('invitation:updated', { invitationId: id });
    return { ok: true };
  },

  updatePractitionerAccess: async (
    id: string,
    payload: { action: 'activate' | 'suspend' | 'extend_trial'; days?: number | null }
  ): Promise<{ practitioner: UserProfile }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    const practitioner = state.practitioners.find((p) => p.id === id);
    if (!practitioner) throw new Error('Praticien introuvable.');

    if (payload.action === 'activate') {
      practitioner.status = 'active';
      practitioner.trialEndsAt = null;
    } else if (payload.action === 'suspend') {
      practitioner.status = 'suspended';
    } else if (payload.action === 'extend_trial') {
      if (payload.days === null || payload.days === undefined) {
        practitioner.status = 'active';
        practitioner.trialEndsAt = null;
      } else {
        const base =
          practitioner.trialEndsAt && new Date(practitioner.trialEndsAt).getTime() > Date.now()
            ? new Date(practitioner.trialEndsAt).getTime()
            : Date.now();
        practitioner.status = 'trial';
        practitioner.trialEndsAt = new Date(
          base + payload.days * 24 * 60 * 60 * 1000
        ).toISOString();
      }
    }

    saveLocalStore(state);
    const publicPractitioner = toPublicUser(practitioner, state);
    emitLocalEvent('practitioner:updated', { practitioner: publicPractitioner });
    if (practitioner.status !== 'suspended') {
      emitLocalEvent('user:updated', { user: publicPractitioner });
    }
    return { practitioner: publicPractitioner };
  },

  deletePractitioner: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    state.practitioners = state.practitioners.filter((p) => p.id !== id);
    state.patients = state.patients.filter((p) => p.practitionerId !== id);
    saveLocalStore(state);
    emitLocalEvent('practitioner:deleted', { practitionerId: id });
    return { ok: true };
  },

  adminPractitionerRecords: async (
    id: string
  ): Promise<{ practitioner: UserProfile; patients: PatientRecord[] }> => {
    const state = loadLocalStore();
    requireAdminUser(state);
    const practitioner = state.practitioners.find((p) => p.id === id);
    if (!practitioner) throw new Error('Praticien introuvable.');
    const patients = state.patients.filter((p) => p.practitionerId === practitioner.id);
    return {
      practitioner: toPublicUser(practitioner, state),
      patients,
    };
  },

  listPatients: async (): Promise<{ patients: PatientRecord[] }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    const ownPatients = state.patients.filter((p) => p.practitionerId === user.id);
    return { patients: ownPatients };
  },

  createPatient: async (payload: Partial<PatientRecord>): Promise<{ patient: PatientRecord }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    const fullName = (payload.fullName || `${payload.firstName || ''} ${payload.lastName || ''}`).trim();
    if (fullName.length < 2) {
      throw new Error('Le nom et prénom du patient sont obligatoires.');
    }
    const now = new Date().toISOString();
    const patient: PatientRecord = {
      id: generateId('pat'),
      practitionerId: user.id,
      firstName: (payload.firstName || '').trim(),
      lastName: (payload.lastName || '').trim(),
      fullName,
      age: Number(payload.age) || 0,
      sex: payload.sex === 'Homme' || payload.sex === 'Autre' ? payload.sex : 'Femme',
      phone: payload.phone || '',
      profession: payload.profession || '',
      prescribingDoctor: payload.prescribingDoctor || '',
      startDate: payload.startDate || now.slice(0, 10),
      heightCm: Number(payload.heightCm) || 0,
      weightKg: Number(payload.weightKg) || 0,
      morphotype:
        payload.morphotype === 'Ectomorphe' || payload.morphotype === 'Endomorphe'
          ? payload.morphotype
          : 'Mésomorphe',
      pathologies: Array.isArray(payload.pathologies) ? payload.pathologies : [],
      customDiagnosis: payload.customDiagnosis || '',
      chronicConditions: Array.isArray(payload.chronicConditions) ? payload.chronicConditions : [],
      chronicNotes: payload.chronicNotes || '',
      prescription: {
        mode: payload.prescription?.mode === 'months' ? 'months' : 'sessions',
        totalSessionsInput: Math.max(0, Number(payload.prescription?.totalSessionsInput) || 10),
        monthsInput: Math.max(0, Number(payload.prescription?.monthsInput) || 1),
        frequencyPerWeek: Math.max(1, Number(payload.prescription?.frequencyPerWeek) || 3),
        baselineSessionsDone: Math.max(0, Number(payload.prescription?.baselineSessionsDone) || 0),
        baselineConfirmed: Boolean(payload.prescription?.baselineConfirmed),
      },
      sessions: [],
      documents: [],
      bilans: [],
      reports: [],
      createdAt: now,
      updatedAt: now,
    };
    state.patients.unshift(patient);
    saveLocalStore(state);
    emitLocalEvent('patient:created', { patient, practitionerId: user.id });
    return { patient };
  },

  updatePatient: async (
    id: string,
    payload: Partial<PatientRecord>
  ): Promise<{ patient: PatientRecord }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    const idx = state.patients.findIndex(
      (p) => p.id === id && p.practitionerId === user.id
    );
    if (idx === -1) throw new Error('Dossier patient introuvable.');
    const existing = state.patients[idx];
    const updated: PatientRecord = {
      ...existing,
      ...payload,
      id: existing.id,
      practitionerId: existing.practitionerId,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    state.patients[idx] = updated;
    saveLocalStore(state);
    emitLocalEvent('patient:updated', { patient: updated, practitionerId: user.id });
    return { patient: updated };
  },

  deletePatient: async (id: string): Promise<{ ok: boolean }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    state.patients = state.patients.filter(
      (p) => !(p.id === id && p.practitionerId === user.id)
    );
    saveLocalStore(state);
    emitLocalEvent('patient:deleted', { patientId: id, practitionerId: user.id });
    return { ok: true };
  },

  analyzeDocuments: async (payload: {
    patientContext: string;
    documents: Array<{
      category: string;
      fileName: string;
      mimeType: string;
      dataBase64: string;
    }>;
  }): Promise<{ analysis: PatientRecord['documentAnalysis'] }> => {
    const analysis = buildLocalDocumentAnalysis(payload.patientContext, payload.documents);
    return { analysis };
  },

  generateNextSession: async (payload: {
    patient: PatientRecord;
    sessionNumber: number;
    totalEstimatedSessions?: number;
  }): Promise<{ content: string; generatedAt: string }> => {
    return buildLocalNextSessionPlan(
      payload.patient,
      payload.sessionNumber,
      payload.totalEstimatedSessions
    );
  },

  generateClinicalReport: async (payload: {
    patient: PatientRecord;
    bilan: PatientRecord['bilans'][number];
    practitionerName?: string;
    reportType?: 'initial' | 'monthly' | 'final';
    reportDate?: string;
    evolutionStatus?: string;
    sessionsThisMonth?: number;
    questionnaire?: EvaluationQuestionnaire;
  }): Promise<{ contentFr: string; createdAt: string; authorName?: string; reportDate?: string }> => {
    return buildLocalClinicalReport(payload);
  },

  translateReport: async (contentFr: string): Promise<{ contentAr: string }> => {
    return {
      contentAr: `ملخص تقرير العلاج الطبيعي (النسخة العربية التوضيحية)\n\nتم حفظ التقرير الأصلي باللغة الفرنسية أدناه للاستخدام الطبي المرجعي.\n\n${contentFr}`,
    };
  },

  forceSync: async (): Promise<{
    syncedAt: string;
    user: UserProfile;
    patients: PatientRecord[];
    adminActivePractitioners?: number;
  }> => {
    const state = loadLocalStore();
    const user = getCurrentAuthedUser(state);
    const ownPatients = state.patients.filter((p) => p.practitionerId === user.id);
    return {
      syncedAt: new Date().toISOString(),
      user: toPublicUser(user, state),
      patients: ownPatients,
      adminActivePractitioners:
        user.role === 'admin'
          ? state.practitioners.filter((p) => p.status === 'active' || p.status === 'trial').length
          : undefined,
    };
  },

  systemStatus: async (): Promise<{
    aiConfigured: boolean;
    realtimeActive: boolean;
    activeConnections: number;
    cloudDatabaseConfigured: boolean;
    mode: 'production' | 'local';
  }> => {
    return {
      aiConfigured: true,
      realtimeActive: true,
      activeConnections: 1,
      cloudDatabaseConfigured: false,
      mode: 'local',
    };
  },
};

export type RealtimeSyncStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface RealtimeSyncEvent {
  type:
    | 'connected'
    | 'store:updated'
    | 'patient:created'
    | 'patient:updated'
    | 'patient:deleted'
    | 'user:updated'
    | 'practitioner:updated'
    | 'practitioner:deleted'
    | 'invitation:updated'
    | 'account:suspended';
  payload?: Record<string, unknown>;
  timestamp?: string;
}

/**
 * Synchronisation temps réel multi-onglets 100 % locale (BroadcastChannel + storage event),
 * sans aucun appel réseau ni serveur requis.
 */
export function connectRealtimeStream(options: {
  onEvent: (event: RealtimeSyncEvent) => void;
  onStatusChange: (status: RealtimeSyncStatus) => void;
}): () => void {
  options.onStatusChange('connected');
  options.onEvent({ type: 'connected', timestamp: new Date().toISOString() });

  const unsubscribe = subscribeLocalEvents((ev) => {
    options.onEvent({
      type: ev.type as RealtimeSyncEvent['type'],
      payload: ev.payload,
      timestamp: ev.timestamp,
    });
  });

  const handleOnline = () => options.onStatusChange('connected');
  const handleOffline = () => options.onStatusChange('offline');
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    unsubscribe();
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
