import type {
  AdminOverviewResponse,
  Invitation,
  PatientRecord,
  UserProfile,
} from '../types/clinical';

const STORE_KEY = 'kineexpert_pro_store_v1';
const SESSION_KEY = 'kineexpert_pro_session_v1';
const CHANNEL_NAME = 'kineexpert_pro_sync';

interface StoredPassword {
  salt: string;
  hash: string;
}

interface StoredUser {
  id: string;
  role: 'admin' | 'practitioner';
  status: 'active' | 'trial' | 'suspended';
  fullName: string;
  username?: string;
  email: string;
  phone: string;
  clinicCity: string;
  specialty: string;
  password: StoredPassword;
  createdAt: string;
  lastActiveAt: string;
  trialEndsAt: string | null;
  enableArabicTranslation: boolean;
}

interface LocalStoreState {
  adminConfigured: boolean;
  adminUser: StoredUser | null;
  practitioners: StoredUser[];
  invitations: Invitation[];
  patients: PatientRecord[];
}

interface LocalSession {
  token: string;
  userId: string;
  role: 'admin' | 'practitioner';
  createdAt: number;
}

function defaultState(): LocalStoreState {
  return {
    adminConfigured: false,
    adminUser: null,
    practitioners: [],
    invitations: [],
    patients: [],
  };
}

function randomHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fallbackHash(input: string): string {
  // Deterministic salted FNV-1a double-pass fallback when crypto.subtle is unavailable (plain HTTP).
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function computeDigest(salt: string, secret: string): Promise<string> {
  const payload = `${salt}:${secret}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const encoded = new TextEncoder().encode(payload);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return `fb_${fallbackHash(payload)}`;
    }
  }
  return `fb_${fallbackHash(payload)}`;
}

export async function hashSecret(secret: string): Promise<StoredPassword> {
  const salt = randomHex(16);
  const hash = await computeDigest(salt, secret.trim());
  return { salt, hash };
}

export async function verifySecret(secret: string, stored: StoredPassword): Promise<boolean> {
  const trimmed = secret.trim();
  if (stored.hash.startsWith('fb_')) {
    return `fb_${fallbackHash(`${stored.salt}:${trimmed}`)}` === stored.hash;
  }
  const computed = await computeDigest(stored.salt, trimmed);
  if (computed.length !== stored.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= computed.charCodeAt(i) ^ stored.hash.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeUsername(value: string): string {
  return value.trim().normalize('NFC').toLowerCase();
}

let memoryStore: LocalStoreState | null = null;
let memorySession: LocalSession | null = null;

export function loadLocalStore(): LocalStoreState {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return memoryStore ?? defaultState();
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    const hydrated: LocalStoreState = {
      adminConfigured: Boolean(parsed.adminConfigured && parsed.adminUser),
      adminUser: parsed.adminUser ?? null,
      practitioners: Array.isArray(parsed.practitioners) ? parsed.practitioners : [],
      invitations: Array.isArray(parsed.invitations) ? parsed.invitations : [],
      patients: Array.isArray(parsed.patients) ? parsed.patients : [],
    };
    memoryStore = hydrated;
    return hydrated;
  } catch {
    return memoryStore ?? defaultState();
  }
}

let broadcastChannel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return broadcastChannel;
}

const inTabListeners = new Set<(event: { type: string; payload?: Record<string, unknown>; timestamp: string }) => void>();

export function subscribeLocalEvents(
  listener: (event: { type: string; payload?: Record<string, unknown>; timestamp: string }) => void
): () => void {
  inTabListeners.add(listener);
  const ch = getChannel();
  const handleChannel = (ev: MessageEvent) => {
    if (ev.data && typeof ev.data === 'object' && typeof ev.data.type === 'string') {
      listener(ev.data);
    }
  };
  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === STORE_KEY) {
      listener({ type: 'store:updated', timestamp: new Date().toISOString() });
    }
  };
  ch?.addEventListener('message', handleChannel);
  window.addEventListener('storage', handleStorage);
  return () => {
    inTabListeners.delete(listener);
    ch?.removeEventListener('message', handleChannel);
    window.removeEventListener('storage', handleStorage);
  };
}

export function emitLocalEvent(type: string, payload?: Record<string, unknown>): void {
  const event = { type, payload, timestamp: new Date().toISOString() };
  for (const listener of inTabListeners) {
    try {
      listener(event);
    } catch {
      // ignore listener errors
    }
  }
  try {
    getChannel()?.postMessage(event);
  } catch {
    // ignore channel errors
  }
}

export function saveLocalStore(state: LocalStoreState): void {
  memoryStore = state;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    // Keep operating cleanly from in-memory store if mobile private mode blocks writes
  }
}

export function saveLocalSession(userId: string, role: 'admin' | 'practitioner'): string {
  const token = `local_${randomHex(16)}`;
  const session: LocalSession = { token, userId, role, createdAt: Date.now() };
  memorySession = session;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Keep active session in memory if sessionStorage is unavailable
  }
  return token;
}

export function loadLocalSession(expectedToken?: string | null): LocalSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    const parsed = raw ? (JSON.parse(raw) as LocalSession) : memorySession;
    if (!parsed) return null;
    if (expectedToken && parsed.token !== expectedToken) return memorySession?.token === expectedToken ? memorySession : null;
    return parsed;
  } catch {
    if (!memorySession) return null;
    if (expectedToken && memorySession.token !== expectedToken) return null;
    return memorySession;
  }
}

export function clearLocalSession(): void {
  memorySession = null;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function remainingTrialDays(user: StoredUser): number | null {
  if (user.role === 'admin' || user.status === 'active' || !user.trialEndsAt) {
    return null;
  }
  const diff = new Date(user.trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function isTrialExpired(user: StoredUser): boolean {
  if (user.role === 'admin' || user.status !== 'trial' || !user.trialEndsAt) return false;
  return Date.now() > new Date(user.trialEndsAt).getTime();
}

export function toPublicUser(user: StoredUser, state: LocalStoreState): UserProfile {
  const ownedPatients = state.patients.filter((p) => p.practitionerId === user.id);
  const bilansCount = ownedPatients.reduce((acc, p) => acc + (p.bilans?.length ?? 0), 0);
  const reportsCount = ownedPatients.reduce((acc, p) => acc + (p.reports?.length ?? 0), 0);
  return {
    id: user.id,
    role: user.role,
    status: user.status,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    clinicCity: user.clinicCity,
    specialty: user.specialty,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
    trialEndsAt: user.trialEndsAt,
    enableArabicTranslation: Boolean(user.enableArabicTranslation),
    patientsCount: ownedPatients.length,
    bilansCount,
    reportsCount,
    remainingTrialDays: remainingTrialDays(user),
  };
}

export function findUserById(state: LocalStoreState, userId: string): StoredUser | null {
  if (state.adminUser && state.adminUser.id === userId) {
    return state.adminUser;
  }
  return state.practitioners.find((p) => p.id === userId) ?? null;
}

export function buildAdminOverview(state: LocalStoreState): AdminOverviewResponse {
  const practitioners = state.practitioners.map((p) => toPublicUser(p, state));
  const totalBilans = state.patients.reduce((acc, p) => acc + (p.bilans?.length ?? 0), 0);
  const totalReports = state.patients.reduce((acc, p) => acc + (p.reports?.length ?? 0), 0);
  return {
    totalPractitioners: practitioners.length,
    activeCount: practitioners.filter((p) => p.status === 'active').length,
    trialCount: practitioners.filter((p) => p.status === 'trial').length,
    suspendedCount: practitioners.filter((p) => p.status === 'suspended').length,
    totalPatients: state.patients.length,
    totalBilans,
    totalReports,
    practitioners,
    invitations: state.invitations,
  };
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomHex(6)}`;
}

export type { LocalStoreState, StoredUser };
