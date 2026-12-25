import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type {
  UserProfile,
  Invitation,
  PatientRecord,
  AdminOverviewResponse,
} from './src/types/clinical.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'kineexpert-store.json');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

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

interface AppStore {
  adminConfigured: boolean;
  adminUser: StoredUser | null;
  practitioners: StoredUser[];
  invitations: Invitation[];
  patients: PatientRecord[];
}

interface SessionRecord {
  userId: string;
  role: 'admin' | 'practitioner';
  createdAt: number;
}

const activeSessions = new Map<string, SessionRecord>();

interface RealtimeClient {
  res: Response;
  userId: string;
  role: 'admin' | 'practitioner';
  token: string;
}

const realtimeClients = new Set<RealtimeClient>();

function writeSse(res: Response, event: string, data: Record<string, unknown>): void {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // ignore broken pipe; cleanup happens on close event
  }
}

function broadcastRealtimeEvent(
  event: string,
  payload: Record<string, unknown>,
  target: 'admins' | { userId: string; includeAdmins?: boolean }
): void {
  const stamped = { ...payload, timestamp: new Date().toISOString() };
  for (const client of realtimeClients) {
    if (target === 'admins') {
      if (client.role === 'admin') {
        writeSse(client.res, event, stamped);
      }
    } else if (
      client.userId === target.userId ||
      (target.includeAdmins && client.role === 'admin')
    ) {
      writeSse(client.res, event, stamped);
    }
  }
}

function disconnectUserStreams(userId: string, reasonMessage: string): void {
  const stamped = {
    code: 'SUSPENDED',
    error: reasonMessage,
    timestamp: new Date().toISOString(),
  };
  for (const client of [...realtimeClients]) {
    if (client.userId === userId) {
      writeSse(client.res, 'account:suspended', stamped);
      try {
        client.res.end();
      } catch {
        // ignore close errors
      }
      realtimeClients.delete(client);
    }
  }
}

function hashPassword(password: string): StoredPassword {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, stored: StoredPassword): boolean {
  const derived = crypto.scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function createSessionToken(userId: string, role: 'admin' | 'practitioner'): string {
  const token = crypto.randomBytes(32).toString('base64url');
  activeSessions.set(token, { userId, role, createdAt: Date.now() });
  return token;
}

function defaultStore(): AppStore {
  return {
    adminConfigured: false,
    adminUser: null,
    practitioners: [],
    invitations: [],
    patients: [],
  };
}

function loadStore(): AppStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = defaultStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), { mode: 0o600 });
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppStore>;
    return {
      adminConfigured: Boolean(parsed.adminConfigured && parsed.adminUser),
      adminUser: parsed.adminUser ?? null,
      practitioners: Array.isArray(parsed.practitioners) ? parsed.practitioners : [],
      invitations: Array.isArray(parsed.invitations) ? parsed.invitations : [],
      patients: Array.isArray(parsed.patients) ? parsed.patients : [],
    };
  } catch {
    return defaultStore();
  }
}

let store: AppStore = loadStore();

function saveStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

function isEnvAdminOverrideActive(): boolean {
  const val = process.env.ADMIN_SECRET_CODE?.trim();
  if (!val) return false;
  if (/^MY_.*SECRET/i.test(val)) return false;
  return true;
}

function remainingTrialDays(user: StoredUser): number | null {
  if (user.role === 'admin' || user.status === 'active' || !user.trialEndsAt) {
    return null;
  }
  const diff = new Date(user.trialEndsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function isTrialExpired(user: StoredUser): boolean {
  if (user.role === 'admin' || user.status !== 'trial' || !user.trialEndsAt) return false;
  return Date.now() > new Date(user.trialEndsAt).getTime();
}

function toPublicUser(user: StoredUser): UserProfile {
  const ownedPatients = store.patients.filter((p) => p.practitionerId === user.id);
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

function findUserById(userId: string): StoredUser | null {
  if (store.adminUser && store.adminUser.id === userId) {
    return store.adminUser;
  }
  return store.practitioners.find((p) => p.id === userId) ?? null;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = activeSessions.get(token);
  if (!session) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }
  const user = findUserById(session.userId);
  if (!user) {
    activeSessions.delete(token);
    res.status(401).json({ error: 'Compte introuvable.' });
    return;
  }
  if (user.role === 'practitioner' && user.status === 'suspended') {
    res.status(403).json({
      code: 'SUSPENDED',
      error: "Accès suspendu par l'administrateur",
    });
    return;
  }
  if (user.role === 'practitioner' && isTrialExpired(user)) {
    res.status(403).json({
      code: 'TRIAL_EXPIRED',
      error: "Votre période d'essai a expiré. Veuillez contacter l'administrateur principal.",
    });
    return;
  }
  user.lastActiveAt = new Date().toISOString();
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Accès réservé à l’administrateur principal.' });
      return;
    }
    next();
  });
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeUsername(value: string): string {
  return value.trim().normalize('NFC').toLowerCase();
}

function normalizeSecret(value: string): string {
  return value.trim();
}

// Zod validation schemas
const setupAdminSchema = z.object({
  username: z.string().trim().min(3).max(60),
  secretCode: z.string().trim().min(6).max(128),
  fullName: z.string().trim().min(2).max(120).optional(),
});

const loginAdminSchema = z.object({
  username: z.string().trim().min(1).max(60),
  secretCode: z.string().trim().min(1).max(128),
});

const updateAdminCredsSchema = z.object({
  username: z.string().trim().min(3).max(60),
  newSecretCode: z.string().trim().min(6).max(128).optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
});

const registerPractitionerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  clinicCity: z.string().trim().min(2).max(140),
  phone: z.string().trim().min(6).max(40),
  email: z.string().trim().email().max(180),
  specialty: z.string().trim().min(2).max(100),
  password: z.string().min(6).max(128),
  inviteCode: z.string().trim().max(40).optional(),
});

const loginPractitionerSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
});

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ========================
// AUTH ROUTES
// ========================

app.get('/api/auth/status', (_req, res) => {
  res.json({
    adminConfigured: Boolean(store.adminConfigured && store.adminUser),
    envOverrideActive: isEnvAdminOverrideActive(),
  });
});

app.post('/api/auth/setup-admin', (req, res) => {
  if (store.adminConfigured && store.adminUser) {
    res.status(409).json({
      error: "Le compte Administrateur Principal est déjà configuré. Veuillez vous connecter.",
    });
    return;
  }
  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Veuillez saisir un nom d'utilisateur (min. 3 caractères) et un code secret (min. 6 caractères).",
    });
    return;
  }
  const now = new Date().toISOString();
  const adminUser: StoredUser = {
    id: `admin_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    role: 'admin',
    status: 'active',
    fullName: parsed.data.fullName || 'Administrateur Principal',
    username: parsed.data.username,
    email: 'admin@kineexpert.local',
    phone: '',
    clinicCity: 'Direction Générale',
    specialty: 'Kinésithérapeute Généraliste',
    password: hashPassword(parsed.data.secretCode),
    createdAt: now,
    lastActiveAt: now,
    trialEndsAt: null,
    enableArabicTranslation: false,
  };
  store.adminUser = adminUser;
  store.adminConfigured = true;
  saveStore();

  const token = createSessionToken(adminUser.id, 'admin');
  res.status(201).json({ token, user: toPublicUser(adminUser) });
});

app.post('/api/auth/login-admin', (req, res) => {
  const parsed = loginAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Identifiants invalides.' });
    return;
  }
  const username = parsed.data.username.trim().normalize('NFC');
  const secretCode = normalizeSecret(parsed.data.secretCode);

  // 1) Always check the configured persisted Admin account first (trimmed, case-insensitive username)
  if (store.adminConfigured && store.adminUser) {
    const matchesUsername = safeCompareStrings(
      normalizeUsername(username),
      normalizeUsername(store.adminUser.username || '')
    );
    if (matchesUsername && verifyPassword(secretCode, store.adminUser.password)) {
      store.adminUser.lastActiveAt = new Date().toISOString();
      saveStore();
      const token = createSessionToken(store.adminUser.id, 'admin');
      res.json({ token, user: toPublicUser(store.adminUser) });
      return;
    }
    res.status(401).json({ error: "Nom d'utilisateur ou code secret incorrect." });
    return;
  }

  // 2) Fallback: allow environment ADMIN_SECRET_CODE only if no account has been set up in the app yet
  const envSecret = isEnvAdminOverrideActive() ? process.env.ADMIN_SECRET_CODE!.trim() : '';
  if (envSecret) {
    const envUser = process.env.ADMIN_USERNAME?.trim() || 'admin';
    if (
      safeCompareStrings(normalizeUsername(username), normalizeUsername(envUser)) &&
      safeCompareStrings(secretCode, normalizeSecret(envSecret))
    ) {
      const now = new Date().toISOString();
      store.adminUser = {
        id: 'admin_principal',
        role: 'admin',
        status: 'active',
        fullName: 'Administrateur Principal',
        username: envUser,
        email: 'admin@kineexpert.local',
        phone: '',
        clinicCity: 'Direction Générale',
        specialty: 'Kinésithérapeute Généraliste',
        password: hashPassword(normalizeSecret(envSecret)),
        createdAt: now,
        lastActiveAt: now,
        trialEndsAt: null,
        enableArabicTranslation: false,
      };
      store.adminConfigured = true;
      saveStore();
      const token = createSessionToken(store.adminUser.id, 'admin');
      res.json({ token, user: toPublicUser(store.adminUser) });
      return;
    }
    res.status(401).json({ error: "Nom d'utilisateur ou code secret incorrect." });
    return;
  }

  res.status(400).json({ error: "Aucun compte administrateur configuré." });
});

app.put('/api/auth/admin-credentials', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = updateAdminCredsSchema.safeParse(req.body);
  if (!parsed.success || !store.adminUser) {
    res.status(400).json({ error: 'Données invalides pour la mise à jour des identifiants.' });
    return;
  }
  store.adminUser.username = parsed.data.username.trim().normalize('NFC');
  if (parsed.data.fullName) {
    store.adminUser.fullName = parsed.data.fullName.trim();
  }
  if (parsed.data.newSecretCode) {
    store.adminUser.password = hashPassword(normalizeSecret(parsed.data.newSecretCode));
  }
  store.adminUser.lastActiveAt = new Date().toISOString();
  saveStore();
  res.json({ user: toPublicUser(store.adminUser) });
});

const resetAdminSchema = z.object({
  newUsername: z.string().trim().min(3).max(60),
  newSecretCode: z.string().trim().min(6).max(128),
  googleIdToken: z.string().min(20).max(8000).optional(),
  recoveryCode: z.string().trim().min(4).max(200).optional(),
});

function readFirebaseApiKey(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
    return cfg.apiKey?.trim() || null;
  } catch {
    return null;
  }
}

async function verifyOwnerGoogleToken(idToken: string): Promise<{ ok: boolean; reason?: string }> {
  const apiKey = readFirebaseApiKey();
  if (!apiKey) {
    return { ok: false, reason: 'Configuration Firebase introuvable sur le serveur.' };
  }
  const allowedEmail = (process.env.ADMIN_RECOVERY_EMAIL || 'kineexpertpro@gmail.com')
    .trim()
    .toLowerCase();
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) {
    return { ok: false, reason: 'Jeton Google invalide ou expiré. Veuillez vous reconnecter.' };
  }
  const data = (await resp.json()) as {
    users?: Array<{ email?: string; emailVerified?: boolean }>;
  };
  const verifiedUser = data.users?.[0];
  if (!verifiedUser?.email || !verifiedUser.emailVerified) {
    return { ok: false, reason: 'Votre adresse Google doit être vérifiée.' };
  }
  if (!safeCompareStrings(verifiedUser.email.toLowerCase(), allowedEmail)) {
    return {
      ok: false,
      reason: 'Ce compte Google ne correspond pas au propriétaire autorisé.',
    };
  }
  return { ok: true };
}

app.post('/api/auth/reset-admin', async (req, res) => {
  const parsed = resetAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error:
        'Veuillez saisir un nouveau nom d’utilisateur (min. 3 caractères) et un nouveau code secret (min. 6 caractères).',
    });
    return;
  }

  const { newUsername, newSecretCode, googleIdToken, recoveryCode } = parsed.data;
  const envRecoveryCode = process.env.ADMIN_RECOVERY_CODE?.trim();

  let verified = false;
  if (googleIdToken) {
    try {
      const check = await verifyOwnerGoogleToken(googleIdToken);
      if (!check.ok) {
        res.status(403).json({ error: check.reason || 'Vérification propriétaire refusée.' });
        return;
      }
      verified = true;
    } catch {
      res.status(502).json({
        error: 'Impossible de vérifier votre compte Google pour le moment. Réessayez.',
      });
      return;
    }
  } else if (recoveryCode) {
    if (!envRecoveryCode || !safeCompareStrings(recoveryCode.trim(), envRecoveryCode)) {
      res.status(403).json({
        error: 'Code de récupération invalide ou non configuré sur le serveur.',
      });
      return;
    }
    verified = true;
  }

  if (!verified) {
    res.status(403).json({
      error:
        'Veuillez vérifier votre identité propriétaire via votre compte Google (ou code de récupération serveur) avant de réinitialiser.',
    });
    return;
  }

  const now = new Date().toISOString();
  if (store.adminUser) {
    // Rotate credentials only; keep all patients, bilans, invitations, and practitioners intact
    const oldAdminId = store.adminUser.id;
    store.adminUser.username = newUsername;
    store.adminUser.password = hashPassword(newSecretCode);
    store.adminUser.lastActiveAt = now;
    for (const [token, sess] of activeSessions.entries()) {
      if (sess.userId === oldAdminId || sess.role === 'admin') {
        activeSessions.delete(token);
      }
    }
  } else {
    store.adminUser = {
      id: `admin_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      role: 'admin',
      status: 'active',
      fullName: 'Administrateur Principal',
      username: newUsername,
      email: 'admin@kineexpert.local',
      phone: '',
      clinicCity: 'Direction Générale',
      specialty: 'Kinésithérapeute Généraliste',
      password: hashPassword(newSecretCode),
      createdAt: now,
      lastActiveAt: now,
      trialEndsAt: null,
      enableArabicTranslation: false,
    };
  }

  store.adminConfigured = true;
  saveStore();

  const token = createSessionToken(store.adminUser.id, 'admin');
  res.json({ token, user: toPublicUser(store.adminUser) });
});

app.post('/api/auth/register-practitioner', (req, res) => {
  const parsed = registerPractitionerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Veuillez remplir tous les champs obligatoires (mot de passe min. 6 caractères).',
    });
    return;
  }
  const emailLower = parsed.data.email.toLowerCase();
  if (store.practitioners.some((p) => p.email.toLowerCase() === emailLower)) {
    res.status(409).json({ error: 'Un compte praticien existe déjà avec cette adresse email.' });
    return;
  }

  let trialDays: number | null = 14;
  let initialStatus: 'active' | 'trial' = 'trial';
  const inviteCode = parsed.data.inviteCode?.trim().toUpperCase();

  if (inviteCode) {
    const invite = store.invitations.find((inv) => inv.code.toUpperCase() === inviteCode);
    if (invite) {
      if (invite.trialDays === null) {
        trialDays = null;
        initialStatus = 'active';
      } else {
        trialDays = invite.trialDays;
        initialStatus = 'trial';
      }
      invite.usedByName = parsed.data.fullName;
      invite.usedAt = new Date().toISOString();
    }
  }

  const now = new Date();
  const trialEndsAt =
    trialDays === null ? null : new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000).toISOString();

  const newPractitioner: StoredUser = {
    id: `kine_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    role: 'practitioner',
    status: initialStatus,
    fullName: parsed.data.fullName,
    email: emailLower,
    phone: parsed.data.phone,
    clinicCity: parsed.data.clinicCity,
    specialty: parsed.data.specialty,
    password: hashPassword(parsed.data.password),
    createdAt: now.toISOString(),
    lastActiveAt: now.toISOString(),
    trialEndsAt,
    enableArabicTranslation: false,
  };

  store.practitioners.push(newPractitioner);
  saveStore();
  broadcastRealtimeEvent('practitioner:updated', { practitionerId: newPractitioner.id }, 'admins');

  const token = createSessionToken(newPractitioner.id, 'practitioner');
  res.status(201).json({ token, user: toPublicUser(newPractitioner) });
});

app.post('/api/auth/login-practitioner', (req, res) => {
  const parsed = loginPractitionerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email ou mot de passe invalide.' });
    return;
  }
  const emailLower = parsed.data.email.toLowerCase();
  const user = store.practitioners.find((p) => p.email.toLowerCase() === emailLower);
  if (!user || !verifyPassword(parsed.data.password, user.password)) {
    res.status(401).json({ error: 'Adresse email ou mot de passe incorrect.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({
      code: 'SUSPENDED',
      error: "Accès suspendu par l'administrateur",
    });
    return;
  }
  if (isTrialExpired(user)) {
    res.status(403).json({
      code: 'TRIAL_EXPIRED',
      error: "Votre période d'essai a expiré. Veuillez contacter l'administrateur principal.",
    });
    return;
  }
  user.lastActiveAt = new Date().toISOString();
  saveStore();
  const token = createSessionToken(user.id, 'practitioner');
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    activeSessions.delete(authHeader.slice(7).trim());
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: toPublicUser(req.authUser!) });
});

app.put('/api/settings', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    enableArabicTranslation: z.boolean().optional(),
    clinicCity: z.string().trim().max(140).optional(),
    phone: z.string().trim().max(40).optional(),
    specialty: z.string().trim().max(100).optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres invalides.' });
    return;
  }
  const user = req.authUser!;
  if (typeof parsed.data.enableArabicTranslation === 'boolean') {
    user.enableArabicTranslation = parsed.data.enableArabicTranslation;
  }
  if (parsed.data.clinicCity !== undefined) user.clinicCity = parsed.data.clinicCity;
  if (parsed.data.phone !== undefined) user.phone = parsed.data.phone;
  if (parsed.data.specialty !== undefined) user.specialty = parsed.data.specialty;
  if (parsed.data.fullName !== undefined) user.fullName = parsed.data.fullName;
  saveStore();
  const publicUser = toPublicUser(user);
  broadcastRealtimeEvent('user:updated', { user: publicUser }, { userId: user.id });
  res.json({ user: publicUser });
});

// ========================
// REAL-TIME MULTI-DEVICE SYNC ROUTES (SSE + FORCE SYNC)
// ========================

app.get('/api/realtime/stream', requireAuth, (req: AuthedRequest, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client: RealtimeClient = {
    res,
    userId: req.authUser!.id,
    role: req.authUser!.role,
    token: req.authToken!,
  };
  realtimeClients.add(client);

  writeSse(res, 'connected', {
    userId: client.userId,
    role: client.role,
    timestamp: new Date().toISOString(),
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      realtimeClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    realtimeClients.delete(client);
  });
});

app.post('/api/realtime/sync', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const ownPatients = store.patients.filter((p) => p.practitionerId === user.id);
  const payload: {
    syncedAt: string;
    user: UserProfile;
    patients: PatientRecord[];
    adminActivePractitioners?: number;
  } = {
    syncedAt: new Date().toISOString(),
    user: toPublicUser(user),
    patients: ownPatients,
  };
  if (user.role === 'admin') {
    const practitioners = store.practitioners;
    payload.adminActivePractitioners = practitioners.filter(
      (p) => p.status === 'active' || p.status === 'trial'
    ).length;
  }
  res.json(payload);
});

app.get('/api/system/status', requireAuth, (_req: AuthedRequest, res: Response) => {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const aiConfigured =
    geminiKey.length > 0 && !/^MY_.*API_?KEY/i.test(geminiKey) && geminiKey !== 'placeholder';
  const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const cloudDatabaseConfigured = fs.existsSync(firebaseConfigPath);
  res.json({
    aiConfigured,
    realtimeActive: true,
    activeConnections: realtimeClients.size,
    cloudDatabaseConfigured,
    mode: process.env.NODE_ENV === 'production' ? 'production' : 'local',
  });
});

// ========================
// SUPER-ADMIN ROUTES
// ========================

app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const practitioners = store.practitioners.map(toPublicUser);
  const totalBilans = store.patients.reduce((acc, p) => acc + (p.bilans?.length ?? 0), 0);
  const totalReports = store.patients.reduce((acc, p) => acc + (p.reports?.length ?? 0), 0);
  const payload: AdminOverviewResponse = {
    totalPractitioners: practitioners.length,
    activeCount: practitioners.filter((p) => p.status === 'active').length,
    trialCount: practitioners.filter((p) => p.status === 'trial').length,
    suspendedCount: practitioners.filter((p) => p.status === 'suspended').length,
    totalPatients: store.patients.length,
    totalBilans,
    totalReports,
    practitioners,
    invitations: store.invitations,
  };
  res.json(payload);
});

app.post('/api/admin/invitations', requireAdmin, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    trialDays: z.number().int().min(1).max(365).nullable(),
    note: z.string().trim().max(160).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Paramètres d'invitation invalides." });
    return;
  }
  const code = `KIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const invitation: Invitation = {
    id: `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
    code,
    createdAt: new Date().toISOString(),
    trialDays: parsed.data.trialDays,
    note: parsed.data.note || '',
  };
  store.invitations.unshift(invitation);
  saveStore();
  broadcastRealtimeEvent('invitation:updated', { invitationId: invitation.id }, 'admins');
  res.status(201).json({ invitation });
});

app.delete('/api/admin/invitations/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  store.invitations = store.invitations.filter((inv) => inv.id !== req.params.id);
  saveStore();
  broadcastRealtimeEvent('invitation:updated', { invitationId: req.params.id }, 'admins');
  res.json({ ok: true });
});

app.patch('/api/admin/practitioners/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    action: z.enum(['activate', 'suspend', 'extend_trial']),
    days: z.number().int().min(1).max(3650).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Action invalide.' });
    return;
  }
  const practitioner = store.practitioners.find((p) => p.id === req.params.id);
  if (!practitioner) {
    res.status(404).json({ error: 'Praticien introuvable.' });
    return;
  }

  if (parsed.data.action === 'activate') {
    practitioner.status = 'active';
    practitioner.trialEndsAt = null;
  } else if (parsed.data.action === 'suspend') {
    practitioner.status = 'suspended';
    // Immediately invalidate active sessions for this practitioner
    for (const [token, sess] of activeSessions.entries()) {
      if (sess.userId === practitioner.id) {
        activeSessions.delete(token);
      }
    }
  } else if (parsed.data.action === 'extend_trial') {
    if (parsed.data.days === null || parsed.data.days === undefined) {
      practitioner.status = 'active';
      practitioner.trialEndsAt = null;
    } else {
      const base =
        practitioner.trialEndsAt && new Date(practitioner.trialEndsAt).getTime() > Date.now()
          ? new Date(practitioner.trialEndsAt).getTime()
          : Date.now();
      practitioner.status = 'trial';
      practitioner.trialEndsAt = new Date(base + parsed.data.days * 24 * 60 * 60 * 1000).toISOString();
    }
  }

  saveStore();
  const publicPractitioner = toPublicUser(practitioner);
  broadcastRealtimeEvent('practitioner:updated', { practitioner: publicPractitioner }, 'admins');
  if (practitioner.status === 'suspended') {
    disconnectUserStreams(practitioner.id, "Accès suspendu par l'administrateur");
  } else {
    broadcastRealtimeEvent('user:updated', { user: publicPractitioner }, { userId: practitioner.id });
  }
  res.json({ practitioner: publicPractitioner });
});

app.delete('/api/admin/practitioners/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const exists = store.practitioners.some((p) => p.id === id);
  if (!exists) {
    res.status(404).json({ error: 'Praticien introuvable.' });
    return;
  }
  store.practitioners = store.practitioners.filter((p) => p.id !== id);
  store.patients = store.patients.filter((p) => p.practitionerId !== id);
  for (const [token, sess] of activeSessions.entries()) {
    if (sess.userId === id) {
      activeSessions.delete(token);
    }
  }
  disconnectUserStreams(id, 'Votre compte praticien a été supprimé par l’administrateur.');
  saveStore();
  broadcastRealtimeEvent('practitioner:deleted', { practitionerId: id }, 'admins');
  res.json({ ok: true });
});

// Super-Admin read-only inspection of an invited practitioner's patients & reports
// Strict privacy: only invited practitioners can be queried here; Admin's own clinical data is never exposed to practitioners.
app.get('/api/admin/practitioners/:id/records', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const practitioner = store.practitioners.find((p) => p.id === id);
  if (!practitioner) {
    res.status(404).json({ error: 'Praticien introuvable.' });
    return;
  }
  const patients = store.patients.filter((p) => p.practitionerId === practitioner.id);
  res.json({
    practitioner: toPublicUser(practitioner),
    patients,
  });
});

// ========================
// PATIENT ROUTES (STRICTLY ISOLATED BY PRACTITIONER ID)
// ========================

app.get('/api/patients', requireAuth, (req: AuthedRequest, res: Response) => {
  const ownPatients = store.patients.filter((p) => p.practitionerId === req.authUser!.id);
  res.json({ patients: ownPatients });
});

app.post('/api/patients', requireAuth, (req: AuthedRequest, res: Response) => {
  const body = req.body as Partial<PatientRecord>;
  const fullName = (body.fullName || `${body.firstName || ''} ${body.lastName || ''}`).trim();
  if (fullName.length < 2) {
    res.status(400).json({ error: 'Le nom et prénom du patient sont obligatoires.' });
    return;
  }
  const now = new Date().toISOString();
  const patient: PatientRecord = {
    id: `pat_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    practitionerId: req.authUser!.id,
    firstName: (body.firstName || '').trim().slice(0, 80),
    lastName: (body.lastName || '').trim().slice(0, 80),
    fullName: fullName.slice(0, 120),
    age: Number(body.age) || 0,
    sex: body.sex === 'Homme' || body.sex === 'Autre' ? body.sex : 'Femme',
    phone: (body.phone || '').slice(0, 40),
    profession: (body.profession || '').slice(0, 120),
    prescribingDoctor: (body.prescribingDoctor || '').slice(0, 120),
    startDate: body.startDate || now.slice(0, 10),
    heightCm: Number(body.heightCm) || 0,
    weightKg: Number(body.weightKg) || 0,
    morphotype:
      body.morphotype === 'Ectomorphe' || body.morphotype === 'Endomorphe'
        ? body.morphotype
        : 'Mésomorphe',
    pathologies: Array.isArray(body.pathologies) ? body.pathologies.slice(0, 30).map(String) : [],
    customDiagnosis: (body.customDiagnosis || '').slice(0, 500),
    chronicConditions: Array.isArray(body.chronicConditions)
      ? body.chronicConditions.slice(0, 30).map(String)
      : [],
    chronicNotes: (body.chronicNotes || '').slice(0, 2000),
    prescription: {
      mode: body.prescription?.mode === 'months' ? 'months' : 'sessions',
      totalSessionsInput: Math.max(0, Number(body.prescription?.totalSessionsInput) || 10),
      monthsInput: Math.max(0, Number(body.prescription?.monthsInput) || 1),
      frequencyPerWeek: Math.max(1, Number(body.prescription?.frequencyPerWeek) || 3),
      baselineSessionsDone: Math.max(0, Number(body.prescription?.baselineSessionsDone) || 0),
      baselineConfirmed: Boolean(body.prescription?.baselineConfirmed),
    },
    sessions: [],
    documents: [],
    bilans: [],
    reports: [],
    createdAt: now,
    updatedAt: now,
  };
  store.patients.unshift(patient);
  saveStore();
  broadcastRealtimeEvent(
    'patient:created',
    { patient, practitionerId: req.authUser!.id },
    { userId: req.authUser!.id, includeAdmins: true }
  );
  res.status(201).json({ patient });
});

app.put('/api/patients/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const idx = store.patients.findIndex(
    (p) => p.id === req.params.id && p.practitionerId === req.authUser!.id
  );
  if (idx === -1) {
    res.status(404).json({ error: 'Dossier patient introuvable.' });
    return;
  }
  const existing = store.patients[idx];
  const incoming = req.body as Partial<PatientRecord>;
  const updated: PatientRecord = {
    ...existing,
    firstName: typeof incoming.firstName === 'string' ? incoming.firstName.trim().slice(0, 80) : existing.firstName,
    lastName: typeof incoming.lastName === 'string' ? incoming.lastName.trim().slice(0, 80) : existing.lastName,
    fullName: typeof incoming.fullName === 'string' && incoming.fullName.trim() ? incoming.fullName.trim().slice(0, 120) : existing.fullName,
    age: incoming.age !== undefined ? Math.max(0, Math.min(130, Number(incoming.age) || 0)) : existing.age,
    sex: incoming.sex === 'Femme' || incoming.sex === 'Homme' || incoming.sex === 'Autre' ? incoming.sex : existing.sex,
    phone: typeof incoming.phone === 'string' ? incoming.phone.slice(0, 40) : existing.phone,
    profession: typeof incoming.profession === 'string' ? incoming.profession.slice(0, 120) : existing.profession,
    prescribingDoctor: typeof incoming.prescribingDoctor === 'string' ? incoming.prescribingDoctor.slice(0, 120) : existing.prescribingDoctor,
    startDate: typeof incoming.startDate === 'string' ? incoming.startDate.slice(0, 30) : existing.startDate,
    heightCm: incoming.heightCm !== undefined ? Math.max(0, Math.min(260, Number(incoming.heightCm) || 0)) : existing.heightCm,
    weightKg: incoming.weightKg !== undefined ? Math.max(0, Math.min(350, Number(incoming.weightKg) || 0)) : existing.weightKg,
    morphotype: incoming.morphotype === 'Ectomorphe' || incoming.morphotype === 'Mésomorphe' || incoming.morphotype === 'Endomorphe' ? incoming.morphotype : existing.morphotype,
    pathologies: Array.isArray(incoming.pathologies) ? incoming.pathologies.slice(0, 30).map(String) : existing.pathologies,
    customDiagnosis: typeof incoming.customDiagnosis === 'string' ? incoming.customDiagnosis.slice(0, 500) : existing.customDiagnosis,
    chronicConditions: Array.isArray(incoming.chronicConditions) ? incoming.chronicConditions.slice(0, 30).map(String) : existing.chronicConditions,
    chronicNotes: typeof incoming.chronicNotes === 'string' ? incoming.chronicNotes.slice(0, 2000) : existing.chronicNotes,
    prescription: incoming.prescription ? {
      mode: incoming.prescription.mode === 'months' ? 'months' : 'sessions',
      totalSessionsInput: Math.max(0, Math.min(1000, Number(incoming.prescription.totalSessionsInput) || 0)),
      monthsInput: Math.max(0, Math.min(36, Number(incoming.prescription.monthsInput) || 0)),
      frequencyPerWeek: Math.max(1, Math.min(14, Number(incoming.prescription.frequencyPerWeek) || 1)),
      baselineSessionsDone: Math.max(0, Math.min(1000, Number(incoming.prescription.baselineSessionsDone) || 0)),
      baselineConfirmed: Boolean(incoming.prescription.baselineConfirmed),
    } : existing.prescription,
    sessions: Array.isArray(incoming.sessions) ? incoming.sessions.slice(0, 500) : existing.sessions,
    nextSessionPlan: incoming.nextSessionPlan ?? existing.nextSessionPlan,
    documents: Array.isArray(incoming.documents) ? incoming.documents.slice(0, 6) : existing.documents,
    documentAnalysis: incoming.documentAnalysis ?? existing.documentAnalysis,
    bilans: Array.isArray(incoming.bilans) ? incoming.bilans.slice(0, 50) : existing.bilans,
    reports: Array.isArray(incoming.reports) ? incoming.reports.slice(0, 50) : existing.reports,
    id: existing.id,
    practitionerId: existing.practitionerId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };
  store.patients[idx] = updated;
  saveStore();
  broadcastRealtimeEvent(
    'patient:updated',
    { patient: updated, practitionerId: req.authUser!.id },
    { userId: req.authUser!.id, includeAdmins: true }
  );
  res.json({ patient: updated });
});

app.delete('/api/patients/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const exists = store.patients.some(
    (p) => p.id === req.params.id && p.practitionerId === req.authUser!.id
  );
  if (!exists) {
    res.status(404).json({ error: 'Dossier patient introuvable.' });
    return;
  }
  store.patients = store.patients.filter(
    (p) => !(p.id === req.params.id && p.practitionerId === req.authUser!.id)
  );
  saveStore();
  broadcastRealtimeEvent(
    'patient:deleted',
    { patientId: req.params.id, practitionerId: req.authUser!.id },
    { userId: req.authUser!.id, includeAdmins: true }
  );
  res.json({ ok: true });
});

// ========================
// GEMINI AI SERVER-SIDE ROUTES
// ========================

async function callGeminiText(systemInstruction: string, prompt: string): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Clé API Gemini non configurée sur le serveur.');
  }
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
  });
  return (interaction.output_text || '').trim();
}

app.post('/api/gemini/analyze-documents', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      patientContext: z.string().max(4000).optional(),
      documents: z
        .array(
          z.object({
            category: z.string().max(120),
            fileName: z.string().max(200),
            mimeType: z.string().max(100),
            dataBase64: z.string().min(10),
          })
        )
        .min(1)
        .max(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Documents médicaux invalides ou manquants.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "Le service d'analyse IA n'est pas disponible (clé serveur manquante).",
      });
      return;
    }

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    for (const d of parsed.data.documents) {
      const cleanedBase64 = d.dataBase64.includes(',') ? d.dataBase64.split(',')[1] : d.dataBase64;
      inputBlocks.push({
        type: 'text',
        text: `Document [${d.category}] — Fichier: ${d.fileName}`,
      });
      if (d.mimeType === 'application/pdf') {
        inputBlocks.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: cleanedBase64,
        });
      } else {
        inputBlocks.push({
          type: 'image',
          mime_type: d.mimeType || 'image/jpeg',
          data: cleanedBase64,
        });
      }
    }

    inputBlocks.push({
      type: 'text',
      text: `Contexte patient: ${parsed.data.patientContext || 'Non précisé'}.
Analyse attentivement tous ces documents médicaux (ordonnances de kinésithérapie, ordonnances médicamenteuses, EMG/IRM/Scanner/Radio, bilans biologiques).
Réponds STRICTEMENT en français médical professionnel selon le schéma JSON demandé.`,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        "Tu es un médecin rééducateur et kinésithérapeute expert. Extrais avec rigueur toutes les informations cliniques utiles, restrictions médicales, effets secondaires médicamenteux pertinents pour la kinésithérapie (ex: risque hémorragique, vertiges, hypotension, fatigabilité), résultats EMG/IRM/Radio et guide d'Aide au Bilan. Réponds uniquement en français.",
      input: inputBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            resumeGlobal: { type: 'string' },
            seancesPrescrites: { type: 'string' },
            restrictionsMedicales: { type: 'array', items: { type: 'string' } },
            effetsSecondairesMedicaments: { type: 'array', items: { type: 'string' } },
            resultatsImagerieEmg: { type: 'array', items: { type: 'string' } },
            alertesBiologiques: { type: 'array', items: { type: 'string' } },
            aideAuBilan: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'resumeGlobal',
            'seancesPrescrites',
            'restrictionsMedicales',
            'effetsSecondairesMedicaments',
            'resultatsImagerieEmg',
            'alertesBiologiques',
            'aideAuBilan',
          ],
        },
      },
    });

    const rawJson = interaction.output_text?.trim() || '{}';
    const result = JSON.parse(rawJson);
    res.json({
      analysis: {
        ...result,
        analyzedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Erreur analyse documents Gemini:', err);
    res.status(502).json({
      error: "Impossible d'analyser les documents pour le moment. Vérifiez le format des fichiers et réessayez.",
    });
  }
});

app.post('/api/gemini/next-session', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      patient: z.any(),
      sessionNumber: z.number().int().min(1).max(1000),
      totalEstimatedSessions: z.number().int().min(1).max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données patient invalides.' });
      return;
    }
    const p = parsed.data.patient as PatientRecord;
    const latestBilan = p.bilans?.[0];

    const prompt = `Patient : ${p.fullName}, ${p.age} ans, sexe : ${p.sex}, profession : ${p.profession || 'Non précisée'}.
Pathologies : ${(p.pathologies || []).join(', ') || 'Non renseignées'} ${p.customDiagnosis ? `| Diagnostic complémentaire : ${p.customDiagnosis}` : ''}.
Terrain & maladies chroniques : ${(p.chronicConditions || []).join(', ') || 'Aucun antécédent chronique signalé'} ${p.chronicNotes ? `(${p.chronicNotes})` : ''}.
Analyse des documents : ${p.documentAnalysis?.resumeGlobal || 'Aucune analyse fournie'}.
Dernier bilan : ${latestBilan ? `Douleur EVA ${latestBilan.douleur.eva}/10, Diagnostic : ${latestBilan.synthese.diagnosticKine || 'en cours'}` : 'Pas encore de bilan enregistré'}.
Séance à préparer : Séance N° ${parsed.data.sessionNumber} ${parsed.data.totalEstimatedSessions ? `sur ${parsed.data.totalEstimatedSessions} séances estimées` : ''}.
Historique récent : ${(p.sessions || []).slice(0, 4).map((s) => `S${s.sessionNumber} (${s.date}): ${s.notes || 'RAS'}`).join(' | ') || 'Première séance enregistrée'}.

Rédige un programme concret, directement exécutable au cabinet ou à domicile, STRICTEMENT en français médical structuré en 4 sections claires :
1. Objectif principal de la Séance N° ${parsed.data.sessionNumber}
2. Préparation et techniques antalgiques / manuelles (avec durée et précautions)
3. Exercices précis (nom, séries, répétitions, temps de repos, progression adaptée au numéro de séance)
4. Critères de sécurité, contre-indications liées au terrain et consignes d'auto-rééducation.`;

    const content = await callGeminiText(
      'Tu es un kinésithérapeute généraliste senior spécialisé en rééducation clinique fondée sur les preuves (EBP). Rédige des fiches de séance précises, sécuritaires et immédiatement exploitables. Français médical strict, sans texte en anglais ni en arabe.',
      prompt
    );
    res.json({ content, generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Erreur génération séance Gemini:', err);
    res.status(502).json({
      error: 'Échec de la génération du programme de séance. Veuillez réessayer.',
    });
  }
});

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\*\s+/gm, '• ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

app.post('/api/gemini/clinical-report', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      patient: z.any(),
      bilan: z.any(),
      practitionerName: z.string().max(120).optional(),
      reportType: z.enum(['initial', 'monthly', 'final']).optional(),
      reportDate: z.string().max(30).optional(),
      evolutionStatus: z.string().max(60).optional(),
      sessionsThisMonth: z.number().int().min(0).max(200).optional(),
      questionnaire: z
        .object({
          initialEva: z.number().min(0).max(10),
          currentEva: z.number().min(0).max(10),
          romGain: z.string().max(60),
          strengthGain: z.string().max(60),
          functionalGain: z.string().max(80),
          adherence: z.string().max(40),
          sessionsInPeriod: z.number().int().min(0).max(300),
          notes: z.string().max(1000).optional(),
        })
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données du bilan incomplètes.' });
      return;
    }
    const {
      patient,
      bilan,
      practitionerName,
      reportType = 'initial',
      reportDate,
      evolutionStatus = 'En amélioration progressive',
      sessionsThisMonth,
      questionnaire,
    } = parsed.data;
    const p = patient as PatientRecord;
    const author = practitionerName || req.authUser!.fullName;
    const effectiveDate = reportDate || new Date().toISOString().slice(0, 10);
    const totalSessions = (p.prescription?.baselineSessionsDone || 0) + (p.sessions?.length || 0);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const computedMonthSessions =
      sessionsThisMonth ??
      questionnaire?.sessionsInPeriod ??
      (p.sessions || []).filter((s) => (s.date || '').startsWith(monthPrefix)).length;

    const qSummary = questionnaire
      ? `Questionnaire d'évaluation évolutive rempli par le praticien :
- Douleur EVA : initiale ${questionnaire.initialEva}/10 -> actuelle ${questionnaire.currentEva}/10
- Gain d'amplitude articulaire (RA/RP) : ${questionnaire.romGain}
- Récupération de la force musculaire (MMT) : ${questionnaire.strengthGain}
- Amélioration fonctionnelle (marche, équilibre, transferts, AVQ) : ${questionnaire.functionalGain}
- Observance et tolérance aux exercices : ${questionnaire.adherence}
- Séances réalisées sur la période : ${questionnaire.sessionsInPeriod}
- Observations complémentaires : ${questionnaire.notes || 'RAS'}`
      : 'Aucun questionnaire évolutif joint.';

    let reportDirective = '';
    if (reportType === 'monthly') {
      reportDirective = `Type de rapport demandé : BILAN MENSUEL DE SUIVI.
Date du rapport : ${effectiveDate}
Bilan réalisé par : ${author}
Obligatoire dans le rapport :
- Identité : ${p.fullName}, ${p.age} ans, Tél : ${p.phone || 'Non renseigné'}
- Nombre de séances réalisées ce mois : ${computedMonthSessions} (Total cumulé : ${totalSessions} séances)
- Statut d'évolution clinique retenu : ${evolutionStatus}
${qSummary}
Structure en sections numérotées propres :
1. Identification du patient et contexte mensuel
2. Évolution clinique (${evolutionStatus}) : douleur EVA, amplitudes RA/RP, force MMT, fonction AVQ/TUG
3. Observance, tolérance et objectifs intermédiaires
4. Ajustements du protocole de rééducation pour le mois suivant
5. Conclusion et avis au médecin prescripteur`;
    } else if (reportType === 'final') {
      reportDirective = `Type de rapport demandé : BILAN FINAL (FIN DE PRISE EN CHARGE / BILAN ANNUEL).
Date du rapport : ${effectiveDate}
Bilan réalisé par : ${author}
Total des séances réalisées : ${totalSessions} séances. Statut final : ${evolutionStatus}.
${qSummary}
Structure en sections numérotées propres :
1. Identification et motif initial de prise en charge
2. Bilan comparatif début vs fin de rééducation (EVA, RA/RP, MMT Daniels, équilibre TUG/Berg/Tinetti, autonomie Barthel/MIF)
3. Évaluation des objectifs thérapeutiques atteints et résiduels
4. Recommandations de maintien, auto-rééducation et prévention des récidives
5. Conclusion finale et transmission au médecin prescripteur`;
    } else {
      reportDirective = `Type de rapport demandé : BILAN INITIAL (BDK complet).
Date du rapport : ${effectiveDate}
Bilan réalisé par : ${author}
Total des séances effectuées à ce jour : ${totalSessions} séances.
Structure officielle HAS en sections numérotées propres :
1. Identité et contexte clinique
2. Synthèse des examens et sécurité terrain (drapeaux rouges)
3. Examen clinique analytique (morphologie, EVA/EN/EVS, goniométrie RA/RP, MMT Daniels, neurologie, TUG/Berg/Tinetti, Barthel/MIF)
4. Diagnostic kinésithérapique (DK) selon la CIF (déficiences, limitations d'activité, restrictions de participation)
5. Objectifs et protocole détaillé en 4 phases progressives
6. Conseils d'auto-rééducation à domicile et signaux d'alarme`;
    }

    const prompt = `${reportDirective}

Praticien : ${author} (${req.authUser!.clinicCity || 'Cabinet de Kinésithérapie'}).
Patient : ${p.fullName}, ${p.age} ans, ${p.sex}, Tél : ${p.phone || '-'}, Taille ${p.heightCm || '-'} cm, Poids ${p.weightKg || '-'} kg, IMC et morphotype ${p.morphotype}.
Médecin prescripteur : ${p.prescribingDoctor || 'Non précisé'}.
Pathologies : ${(p.pathologies || []).join(', ') || 'Non précisées'}. ${p.customDiagnosis || ''}
Terrain chronique : ${(p.chronicConditions || []).join(', ') || 'Aucun'}. ${p.chronicNotes || ''}
Données du bilan clinique : ${JSON.stringify(bilan).slice(0, 12000)}
Analyse documentaire existante : ${p.documentAnalysis ? JSON.stringify(p.documentAnalysis).slice(0, 2000) : 'Aucune'}
Historique récent : ${(p.sessions || []).slice(0, 8).map((s) => `S${s.sessionNumber} (${s.date}): ${s.notes || 'RAS'}`).join(' | ') || 'Aucune séance enregistrée'}

CONSIGNE DE MISE EN FORME STRICTE : N'utilise AUCUN symbole Markdown (aucun astérisque ** ou *, aucun dièse ### ou #, aucun accent grave). Écris uniquement des titres numérotés en texte brut (ex: "1. Identification") et des puces simples avec "– ". Français médical irréprochable, aucun mot arabe ni anglais.`;

    const rawContent = await callGeminiText(
      "Tu es un masseur-kinésithérapeute DE expert rédigeant un rapport médical officiel conforme aux recommandations HAS. Français médical rigoureux, ZÉRO symbole Markdown (** / # / *), présentation nette et directement imprimable.",
      prompt
    );
    const contentFr = stripMarkdown(rawContent);
    res.json({ contentFr, createdAt: new Date().toISOString(), authorName: author, reportDate: effectiveDate });
  } catch (err) {
    console.error('Erreur génération rapport Gemini:', err);
    res.status(502).json({
      error: 'Impossible de générer le rapport clinique pour le moment.',
    });
  }
});

app.post('/api/gemini/translate-report', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      contentFr: z.string().min(10).max(30000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Contenu du rapport manquant.' });
      return;
    }
    const contentAr = await callGeminiText(
      'Tu es un traducteur médical expert français-arabe spécialisé en kinésithérapie et rééducation fonctionnelle. Traduis fidèlement ce rapport médical français en arabe médical clair et professionnel, en conservant strictement la structure, les titres et les valeurs numériques.',
      parsed.data.contentFr
    );
    res.json({ contentAr });
  } catch (err) {
    console.error('Erreur traduction rapport Gemini:', err);
    res.status(502).json({ error: 'Impossible de traduire le rapport pour le moment.' });
  }
});

// ========================
// VITE MIDDLEWARE (DEV) / STATIC (PROD)
// ========================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KinéExpert Pro actif sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
