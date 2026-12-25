import type {
  AdminOverviewResponse,
  Invitation,
  PatientRecord,
  UserProfile,
} from '../types/clinical';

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

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  const response = await fetch(url, {
    ...options,
    headers,
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 403 && data?.code === 'SUSPENDED') {
    onSuspendedCallback?.(data.error || "Accès suspendu par l'administrateur");
  }
  if (!response.ok) {
    throw new Error(data?.error || 'Une erreur serveur est survenue.');
  }
  return data as T;
}

export const api = {
  authStatus: () =>
    apiRequest<{ adminConfigured: boolean; envOverrideActive: boolean }>('/api/auth/status'),

  setupAdmin: (payload: { username: string; secretCode: string; fullName?: string }) =>
    apiRequest<{ token: string; user: UserProfile }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginAdmin: (payload: { username: string; secretCode: string }) =>
    apiRequest<{ token: string; user: UserProfile }>('/api/auth/login-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetAdminCredentials: (payload: {
    newUsername: string;
    newSecretCode: string;
    googleIdToken?: string;
    recoveryCode?: string;
  }) =>
    apiRequest<{ token: string; user: UserProfile }>('/api/auth/reset-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminCreds: (payload: { username: string; newSecretCode?: string; fullName?: string }) =>
    apiRequest<{ user: UserProfile }>('/api/auth/admin-credentials', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  registerPractitioner: (payload: {
    fullName: string;
    clinicCity: string;
    phone: string;
    email: string;
    specialty: string;
    password: string;
    inviteCode?: string;
  }) =>
    apiRequest<{ token: string; user: UserProfile }>('/api/auth/register-practitioner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginPractitioner: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: UserProfile }>('/api/auth/login-practitioner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => apiRequest<{ user: UserProfile }>('/api/auth/me'),

  updateSettings: (payload: Partial<UserProfile>) =>
    apiRequest<{ user: UserProfile }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminOverview: () => apiRequest<AdminOverviewResponse>('/api/admin/overview'),

  createInvitation: (payload: { trialDays: number | null; note?: string }) =>
    apiRequest<{ invitation: Invitation }>('/api/admin/invitations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteInvitation: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/invitations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updatePractitionerAccess: (
    id: string,
    payload: { action: 'activate' | 'suspend' | 'extend_trial'; days?: number | null }
  ) =>
    apiRequest<{ practitioner: UserProfile }>(
      `/api/admin/practitioners/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  deletePractitioner: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/practitioners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  adminPractitionerRecords: (id: string) =>
    apiRequest<{ practitioner: UserProfile; patients: PatientRecord[] }>(
      `/api/admin/practitioners/${encodeURIComponent(id)}/records`
    ),

  listPatients: () => apiRequest<{ patients: PatientRecord[] }>('/api/patients'),

  createPatient: (payload: Partial<PatientRecord>) =>
    apiRequest<{ patient: PatientRecord }>('/api/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePatient: (id: string, payload: Partial<PatientRecord>) =>
    apiRequest<{ patient: PatientRecord }>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePatient: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  analyzeDocuments: (payload: {
    patientContext: string;
    documents: Array<{
      category: string;
      fileName: string;
      mimeType: string;
      dataBase64: string;
    }>;
  }) =>
    apiRequest<{ analysis: PatientRecord['documentAnalysis'] }>('/api/gemini/analyze-documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateNextSession: (payload: {
    patient: PatientRecord;
    sessionNumber: number;
    totalEstimatedSessions?: number;
  }) =>
    apiRequest<{ content: string; generatedAt: string }>('/api/gemini/next-session', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateClinicalReport: (payload: {
    patient: PatientRecord;
    bilan: PatientRecord['bilans'][number];
    practitionerName?: string;
    reportType?: 'initial' | 'monthly' | 'final';
    reportDate?: string;
    evolutionStatus?: string;
    sessionsThisMonth?: number;
    questionnaire?: import('../types/clinical').EvaluationQuestionnaire;
  }) =>
    apiRequest<{ contentFr: string; createdAt: string; authorName?: string; reportDate?: string }>(
      '/api/gemini/clinical-report',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  translateReport: (contentFr: string) =>
    apiRequest<{ contentAr: string }>('/api/gemini/translate-report', {
      method: 'POST',
      body: JSON.stringify({ contentFr }),
    }),

  forceSync: () =>
    apiRequest<{
      syncedAt: string;
      user: UserProfile;
      patients: PatientRecord[];
      adminActivePractitioners?: number;
    }>('/api/realtime/sync', { method: 'POST' }),

  systemStatus: () =>
    apiRequest<{
      aiConfigured: boolean;
      realtimeActive: boolean;
      activeConnections: number;
      cloudDatabaseConfigured: boolean;
      mode: 'production' | 'local';
    }>('/api/system/status'),
};

export type RealtimeSyncStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface RealtimeSyncEvent {
  type:
    | 'connected'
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
 * Connecte le client au flux temps réel serveur (SSE via fetch + Bearer header)
 * pour la synchronisation multi-appareils instantanée sans exposer le jeton dans l'URL.
 */
export function connectRealtimeStream(options: {
  onEvent: (event: RealtimeSyncEvent) => void;
  onStatusChange: (status: RealtimeSyncStatus) => void;
}): () => void {
  let closed = false;
  let controller: AbortController | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;

  const scheduleReconnect = () => {
    if (closed) return;
    attempt += 1;
    const delay = Math.min(10000, 1000 * Math.pow(1.6, attempt));
    options.onStatusChange(navigator.onLine ? 'reconnecting' : 'offline');
    reconnectTimer = window.setTimeout(() => {
      void start();
    }, delay);
  };

  const start = async () => {
    if (closed || !inMemoryToken) return;
    controller = new AbortController();
    options.onStatusChange(attempt === 0 ? 'connecting' : 'reconnecting');

    try {
      const res = await fetch('/api/realtime/stream', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${inMemoryToken}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      });

      if (res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        if (errData?.code === 'SUSPENDED') {
          onSuspendedCallback?.(errData.error || "Accès suspendu par l'administrateur");
        }
        closed = true;
        options.onStatusChange('offline');
        return;
      }

      if (res.status === 401 || !res.ok || !res.body) {
        scheduleReconnect();
        return;
      }

      attempt = 0;
      options.onStatusChange('connected');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const chunk = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);

          let eventName = 'message';
          let dataLine = '';
          for (const rawLine of chunk.split('\n')) {
            const line = rawLine.trim();
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }

          if (dataLine) {
            try {
              const parsed = JSON.parse(dataLine) as Record<string, unknown>;
              if (eventName === 'account:suspended') {
                onSuspendedCallback?.(
                  typeof parsed.error === 'string'
                    ? parsed.error
                    : "Accès suspendu par l'administrateur"
                );
              }
              options.onEvent({
                type: eventName as RealtimeSyncEvent['type'],
                payload: parsed,
                timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : new Date().toISOString(),
              });
            } catch {
              // ignore malformed keepalive chunk
            }
          }
          boundary = buffer.indexOf('\n\n');
        }
      }

      if (!closed) scheduleReconnect();
    } catch {
      if (!closed) scheduleReconnect();
    }
  };

  void start();

  const handleOnline = () => {
    if (!closed) {
      attempt = 0;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      controller?.abort();
      void start();
    }
  };
  window.addEventListener('online', handleOnline);

  return () => {
    closed = true;
    window.removeEventListener('online', handleOnline);
    if (reconnectTimer) window.clearTimeout(reconnectTimer);
    controller?.abort();
  };
}

