import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api, type RealtimeSyncStatus } from '../lib/api';
import { auth, signInWithGoogleFirebase, signOutFirebase } from '../lib/firebase';
import { ALL_SPECIALTIES } from '../lib/clinicalReference';
import type { UserProfile } from '../types/clinical';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  syncStatus?: RealtimeSyncStatus;
  lastSyncedAt?: string | null;
  syncing?: boolean;
  onForceSync?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  onUserUpdated,
  syncStatus = 'connected',
  lastSyncedAt,
  syncing = false,
  onForceSync,
}) => {
  const [enableArabic, setEnableArabic] = useState(user.enableArabicTranslation);
  const [fullName, setFullName] = useState(user.fullName);
  const [clinicCity, setClinicCity] = useState(user.clinicCity);
  const [phone, setPhone] = useState(user.phone);
  const [specialty, setSpecialty] = useState(user.specialty || ALL_SPECIALTIES[0]);

  const [adminUsername, setAdminUsername] = useState(user.username || '');
  const [newSecretCode, setNewSecretCode] = useState('');
  const [showNewSecret, setShowNewSecret] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(
    auth.currentUser?.email ?? null
  );
  const [sysStatus, setSysStatus] = useState<{
    aiConfigured: boolean;
    realtimeActive: boolean;
    activeConnections: number;
    cloudDatabaseConfigured: boolean;
    mode: 'production' | 'local';
  } | null>(null);

  useEffect(() => {
    let active = true;
    api
      .systemStatus()
      .then((res) => {
        if (active) setSysStatus(res);
      })
      .catch(() => {
        if (active) setSysStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleToggleArabic = async (nextVal: boolean) => {
    setEnableArabic(nextVal);
    setError(null);
    try {
      const res = await api.updateSettings({ enableArabicTranslation: nextVal });
      onUserUpdated(res.user);
      flash(
        nextVal
          ? 'Option de traduction Français → Arabe activée pour les rapports.'
          : 'Option de traduction désactivée (interface et rapports en français uniquement).'
      );
    } catch (err) {
      setEnableArabic(!nextVal);
      setError(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    try {
      const res = await api.updateSettings({
        fullName: fullName.trim(),
        clinicCity: clinicCity.trim(),
        phone: phone.trim(),
        specialty,
      });
      onUserUpdated(res.user);
      flash('Informations du cabinet enregistrées.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateAdminCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdmin(true);
    setError(null);
    try {
      const res = await api.updateAdminCreds({
        username: adminUsername.trim().normalize('NFC'),
        newSecretCode: newSecretCode.trim() || undefined,
      });
      setNewSecretCode('');
      onUserUpdated(res.user);
      flash('Identifiants Administrateur mis à jour avec succès.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleConnectGoogle = async () => {
    setError(null);
    try {
      const cred = await signInWithGoogleFirebase();
      setFirebaseEmail(cred.user.email);
      flash('Synchronisation Firebase Google connectée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion Google interrompue.');
    }
  };

  const handleDisconnectGoogle = async () => {
    await signOutFirebase();
    setFirebaseEmail(null);
    flash('Compte Google déconnecté.');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">Paramètres & Sécurité</h1>
        <p className="mt-1 text-sm text-slate-600">
          Gérez vos préférences de rapport, votre profil praticien et la sécurité de votre compte.
        </p>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Optional Translation Toggle */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Languages className="h-5 w-5 text-teal-700" />
              <h2 className="font-display text-base font-bold text-[#0F2942]">
                Option de traduction des rapports
              </h2>
            </div>
            <p className="text-sm font-medium text-slate-800 mt-2">
              Activer la traduction Français → Arabe pour les rapports
            </p>
            <p className="text-xs leading-relaxed text-slate-500">
              Désactivé par défaut afin de conserver une interface 100 % française. Une fois
              activé, un bouton secondaire apparaît dans l’aperçu des rapports cliniques pour
              générer une version arabe mise en forme (sens droite vers gauche).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enableArabic}
            onClick={() => handleToggleArabic(!enableArabic)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              enableArabic ? 'bg-teal-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                enableArabic ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Practitioner Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 mb-4">
          <UserCheck className="h-5 w-5 text-teal-700" />
          <h2 className="font-display text-base font-bold text-[#0F2942]">
            Informations du praticien & du cabinet
          </h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nom et Prénom
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cabinet / Ville
              </label>
              <input
                type="text"
                value={clinicCity}
                onChange={(e) => setClinicCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Téléphone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Spécialité
              </label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 outline-none"
              >
                {ALL_SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5D] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Enregistrement...' : 'Enregistrer le profil'}
            </button>
          </div>
        </form>
      </section>

      {/* Admin Credentials Management */}
      {user.role === 'admin' && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 mb-4">
            <KeyRound className="h-5 w-5 text-teal-700" />
            <h2 className="font-display text-base font-bold text-[#0F2942]">
              Identifiants Administrateur Principal
            </h2>
          </div>

          <form onSubmit={handleUpdateAdminCreds} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nom d’utilisateur Administrateur
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nouveau code secret (laisser vide pour conserver)
                </label>
                <div className="relative">
                  <input
                    type={showNewSecret ? 'text' : 'password'}
                    minLength={6}
                    value={newSecretCode}
                    onChange={(e) => setNewSecretCode(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-teal-600 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewSecret((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                    aria-label={showNewSecret ? 'Masquer le code secret' : 'Afficher le code secret'}
                  >
                    {showNewSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingAdmin}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F2942] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="h-4 w-4" />
                {savingAdmin ? 'Mise à jour...' : 'Mettre à jour les accès'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Real-Time Multi-Device Synchronization */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#0D9488]" />
              <h2 className="font-display text-base font-bold text-[#0B132B]">
                Synchronisation Multi-Appareils en Temps Réel
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 max-w-xl">
              Votre compte reste connecté simultanément sur ordinateur, tablette et smartphone.
              Toute mise à jour (nouveau patient, +1 séance, rapport ou suspension d’accès) est
              diffusée instantanément sur tous vos appareils ouverts.
            </p>
            <p className="text-xs font-medium text-slate-700 pt-1">
              État :{' '}
              <span
                className={
                  syncStatus === 'connected'
                    ? 'text-emerald-700'
                    : syncStatus === 'offline'
                    ? 'text-red-700'
                    : 'text-amber-700'
                }
              >
                {syncStatus === 'connected'
                  ? 'Synchronisé en temps réel • Cloud Actif'
                  : syncStatus === 'offline'
                  ? 'Hors ligne (reconnexion automatique)'
                  : 'Reconnexion en cours...'}
              </span>
              {lastSyncedAt && (
                <span className="text-slate-500 font-normal">
                  {' '}
                  · Dernière synchro :{' '}
                  {new Date(lastSyncedAt).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              )}
            </p>
          </div>
          {onForceSync && (
            <button
              type="button"
              onClick={onForceSync}
              disabled={syncing}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Synchronisation...' : 'Forcer la synchronisation'}
            </button>
          )}
        </div>
      </section>

      {/* Firebase Cloud Sync & PWA */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-teal-700" />
              <h2 className="font-display text-sm font-bold text-[#0F2942]">
                Synchronisation Cloud Firebase
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {firebaseEmail
                ? `Connecté avec ${firebaseEmail}.`
                : 'Associez un compte Google vérifié pour activer la sauvegarde cloud chiffrée Firestore.'}
            </p>
          </div>
          <div>
            {firebaseEmail ? (
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Déconnecter Google
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
              >
                Connecter avec Google
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F2942]">
              Application mobile & tablette (PWA)
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Installez KinéExpert Pro sur votre smartphone ou iPad pour un accès rapide lors des
              visites à domicile et en salle de rééducation.
            </p>
          </div>
          <div>
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </section>

      {/* Read-Only Configuration Système Status */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-[#0D9488]" />
              <h2 className="font-display text-base font-bold text-[#0B132B]">
                Configuration Système
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 max-w-xl">
              État opérationnel en lecture seule. Pour des raisons de sécurité, les clés privées
              restent gérées exclusivement côté serveur via les variables d’environnement et ne sont
              jamais saisies ni exposées dans le navigateur.
            </p>
          </div>
          {sysStatus && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
              {sysStatus.mode === 'production' ? 'Mode Production' : 'Mode Local / Préproduction'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B132B]">
              <Sparkles className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
              Moteur IA Clinique
            </div>
            <p
              className={`text-xs font-semibold ${
                sysStatus === null
                  ? 'text-slate-500'
                  : sysStatus.aiConfigured
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {sysStatus === null
                ? 'Vérification...'
                : sysStatus.aiConfigured
                ? 'Actif (côté serveur)'
                : 'Mode local (non configuré)'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B132B]">
              <Cloud className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
              Synchro Temps Réel
            </div>
            <p
              className={`text-xs font-semibold ${
                sysStatus?.realtimeActive ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {sysStatus === null
                ? 'Vérification...'
                : sysStatus.realtimeActive
                ? `Active (${sysStatus.activeConnections} session(s))`
                : 'Indisponible'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B132B]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
              Base Cloud & Hébergement
            </div>
            <p
              className={`text-xs font-semibold ${
                sysStatus === null
                  ? 'text-slate-500'
                  : sysStatus.cloudDatabaseConfigured
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {sysStatus === null
                ? 'Vérification...'
                : sysStatus.cloudDatabaseConfigured
                ? 'Connectée (mode sécurisé)'
                : 'Stockage local actif'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
