import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Lock,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  LogIn,
  KeyRound,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { signInWithGoogleFirebase } from '../lib/firebase';
import { ALL_SPECIALTIES } from '../lib/clinicalReference';
import type { UserProfile } from '../types/clinical';
import { PWAInstallButton } from './PWAInstallButton';
import { SkeletonLogo } from './SkeletonLogo';

interface AuthPortalProps {
  onAuthenticated: (user: UserProfile, initialView?: 'dashboard' | 'admin') => void;
  suspendedMessage?: string | null;
  onClearSuspended?: () => void;
}

const HERO_IMG = '/src/assets/images/hero_clinic_workspace_1798223251590.jpg';

export const AuthPortal: React.FC<AuthPortalProps> = ({
  onAuthenticated,
  suspendedMessage,
  onClearSuspended,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [portalMode, setPortalMode] = useState<'admin' | 'practitioner'>('admin');
  const [practitionerTab, setPractitionerTab] = useState<'login' | 'register'>('login');

  // Admin fields
  const [adminUsername, setAdminUsername] = useState('');
  const [adminSecret, setAdminSecret] = useState('');
  const [showAdminSecret, setShowAdminSecret] = useState(false);

  // Admin reset / recovery fields
  const [showAdminReset, setShowAdminReset] = useState(false);
  const [resetUsername, setResetUsername] = useState('');
  const [resetSecret, setResetSecret] = useState('');
  const [showResetSecret, setShowResetSecret] = useState(false);
  const [resetGoogleToken, setResetGoogleToken] = useState<string | null>(null);
  const [resetGoogleEmail, setResetGoogleEmail] = useState<string | null>(null);
  const [showRecoveryCodeField, setShowRecoveryCodeField] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [verifyingGoogle, setVerifyingGoogle] = useState(false);

  // Practitioner login
  const [pracEmail, setPracEmail] = useState('');
  const [pracPassword, setPracPassword] = useState('');
  const [showPracPassword, setShowPracPassword] = useState(false);

  // Practitioner registration
  const [regLastName, setRegLastName] = useState('');
  const [regFirstName, setRegFirstName] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regSpecialty, setRegSpecialty] = useState(ALL_SPECIALTIES[0]);
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regInviteCode, setRegInviteCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (invite) {
      setRegInviteCode(invite.toUpperCase());
      setPortalMode('practitioner');
      setPractitionerTab('register');
    }

    api
      .authStatus()
      .then((res) => {
        setAdminConfigured(res.adminConfigured);
        if (!res.adminConfigured && !invite) {
          setPortalMode('admin');
        }
      })
      .catch(() => {
        setError('Impossible de joindre le serveur. Vérifiez votre connexion.');
      })
      .finally(() => setLoadingStatus(false));
  }, []);

  if (suspendedMessage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#0F2942]">{suspendedMessage}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Votre accès à KinéExpert Pro a été temporairement désactivé. Contactez
            l’administrateur principal pour rétablir votre compte praticien.
          </p>
          <button
            type="button"
            onClick={() => onClearSuspended?.()}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#163A5D] transition-colors cursor-pointer"
          >
            Retour au portail de connexion
          </button>
        </div>
      </div>
    );
  }

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedUser = adminUsername.trim().normalize('NFC');
    const cleanedSecret = adminSecret.trim();
    if (cleanedUser.length < 3 || cleanedSecret.length < 6) {
      setError(
        'Le nom d’utilisateur doit contenir au moins 3 caractères et le code secret au moins 6 caractères.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.setupAdmin({
        username: cleanedUser,
        secretCode: cleanedSecret,
        fullName: 'Administrateur Principal',
      });
      setAuthToken(res.token);
      setAdminConfigured(true);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la configuration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedUser = adminUsername.trim().normalize('NFC');
    const cleanedSecret = adminSecret.trim();
    if (!cleanedUser || !cleanedSecret) {
      setError('Veuillez renseigner votre nom d’utilisateur et votre code secret.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.loginAdmin({
        username: cleanedUser,
        secretCode: cleanedSecret,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Identifiants incorrects.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOwnerGoogle = async () => {
    setError(null);
    setVerifyingGoogle(true);
    try {
      const cred = await signInWithGoogleFirebase();
      const idToken = await cred.user.getIdToken(true);
      setResetGoogleToken(idToken);
      setResetGoogleEmail(cred.user.email || 'Compte Google vérifié');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'La vérification Google a été annulée.'
      );
    } finally {
      setVerifyingGoogle(false);
    }
  };

  const handleAdminReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!resetGoogleToken && !recoveryCode.trim()) {
      setError(
        'Veuillez vérifier votre identité propriétaire via Google ou saisir le code de récupération serveur.'
      );
      return;
    }
    const cleanedUser = resetUsername.trim().normalize('NFC');
    const cleanedSecret = resetSecret.trim();
    if (cleanedUser.length < 3 || cleanedSecret.length < 6) {
      setError(
        'Saisissez un nouveau nom d’utilisateur (min. 3 caractères) et un nouveau code secret (min. 6 caractères).'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.resetAdminCredentials({
        newUsername: cleanedUser,
        newSecretCode: cleanedSecret,
        googleIdToken: resetGoogleToken || undefined,
        recoveryCode: !resetGoogleToken ? recoveryCode.trim() : undefined,
      });
      setAuthToken(res.token);
      setShowAdminReset(false);
      setResetGoogleToken(null);
      setRecoveryCode('');
      onAuthenticated(res.user, 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePractitionerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.loginPractitioner({
        email: pracEmail.trim().toLowerCase(),
        password: pracPassword.trim(),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de connexion.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePractitionerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fullName = `${regFirstName.trim()} ${regLastName.trim()}`.trim();
    if (fullName.length < 2) {
      setError('Veuillez saisir votre nom et prénom.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.registerPractitioner({
        fullName,
        clinicCity: regCity.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim().toLowerCase(),
        specialty: regSpecialty,
        password: regPassword.trim(),
        inviteCode: regInviteCode.trim() || undefined,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’inscription.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12 items-stretch">
      {/* Panneau éditorial gauche */}
      <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden bg-[#0B1F33] p-12 text-white">
        <img
          src={HERO_IMG}
          alt="Cabinet moderne de kinésithérapie"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#071524] via-[#0B1F33]/85 to-[#0B1F33]/70" />

        <div className="relative z-10 flex items-center gap-3.5">
          <SkeletonLogo size={46} />
          <div>
            <span className="font-display text-xl font-bold tracking-tight block leading-none">
              KinéExpert Pro
            </span>
            <span className="text-xs text-teal-300 mt-1 block">
              Plateforme clinique générale
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance">
            L’espace clinique complet du kinésithérapeute généraliste.
          </h1>
          <p className="text-sm leading-relaxed text-slate-200 max-w-md">
            Centralisez vos dossiers multi-pathologies, votre bilan en 7 étapes, l’analyse
            IA des documents médicaux, vos scores d’équilibre et de Barthel ainsi que vos
            rapports PDF et Word prêts à partager.
          </p>
          <div className="grid grid-cols-2 gap-6 border-t border-white/15 pt-6 text-xs text-slate-200">
            <div>
              <p className="font-display text-2xl font-bold text-teal-300 tabular-nums">15</p>
              <p className="mt-1 text-slate-300">Spécialités cliniques couvertes</p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-teal-300 tabular-nums">7</p>
              <p className="mt-1 text-slate-300">Étapes de parcours patient</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300/90">
          KinéExpert Pro · Interface médicale 100 % française · Sécurité et isolement des dossiers
        </div>
      </div>

      {/* Carte d'authentification */}
      <div className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-xl">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 lg:hidden">
              <SkeletonLogo size={38} />
              <span className="font-display text-lg font-bold text-[#0F2942]">
                KinéExpert Pro
              </span>
            </div>
            <div className="ml-auto">
              <PWAInstallButton />
            </div>
          </div>

          <div className="mb-6">
            <p className="text-xs font-medium text-teal-700">Portail d’Authentification</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0F2942]">
              {portalMode === 'admin'
                ? adminConfigured
                  ? 'Espace Administrateur'
                  : 'Configuration Initiale Administrateur'
                : 'Espace Kinésithérapeute Invité'}
            </h2>
          </div>

          {/* Onglets de rôle */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/75 p-1">
            <button
              type="button"
              onClick={() => {
                setPortalMode('admin');
                setShowAdminReset(false);
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                portalMode === 'admin'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Espace Administrateur
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalMode('practitioner');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-md py-2.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                portalMode === 'practitioner'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <Stethoscope className="h-4 w-4 shrink-0" />
              Espace Kinésithérapeute Invité
            </button>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            {loadingStatus ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="h-10 w-full rounded bg-slate-100" />
                <div className="h-10 w-full rounded bg-slate-100" />
                <div className="h-11 w-full rounded bg-slate-200" />
              </div>
            ) : portalMode === 'admin' ? (
              !adminConfigured ? (
                <form onSubmit={handleAdminSetup} className="space-y-5">
                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-4 text-xs leading-relaxed text-teal-900">
                    Aucun compte Administrateur n’existe encore. Créez vos identifiants exclusifs
                    pour accéder à votre cabinet clinique et à la gestion des praticiens.
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Nouveau nom d’utilisateur
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      autoComplete="username"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="Ex : admin.cabinet"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Nouveau code secret
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminSecret ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={adminSecret}
                        onChange={(e) => setAdminSecret(e.target.value)}
                        placeholder="Minimum 6 caractères"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminSecret((v) => !v)}
                        aria-label={showAdminSecret ? 'Masquer le code secret' : 'Afficher le code secret'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                      >
                        {showAdminSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2942] py-3 text-sm font-semibold text-white hover:bg-[#163A5D] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" />
                    {submitting
                      ? 'Création...'
                      : 'Créer mon compte Administrateur et Entrer'}
                  </button>
                </form>
              ) : showAdminReset ? (
                <form onSubmit={handleAdminReset} className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <RotateCcw className="h-4 w-4 text-teal-700" />
                      <h3 className="font-display text-sm font-bold text-[#0F2942]">
                        Réinitialiser mes identifiants
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdminReset(false);
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#0F2942] cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Retour
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    Mettez à jour votre nom d’utilisateur et votre code secret sans supprimer aucun
                    dossier patient, bilan clinique ou compte praticien.
                  </p>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-[#0F2942]">
                      Vérification d’identité du propriétaire
                    </p>
                    {resetGoogleToken ? (
                      <div className="flex items-center justify-between gap-2 text-xs text-emerald-800">
                        <span className="inline-flex items-center gap-1.5 font-medium truncate">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          Vérifié : {resetGoogleEmail}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setResetGoogleToken(null);
                            setResetGoogleEmail(null);
                          }}
                          className="text-slate-500 hover:text-slate-800 underline shrink-0 cursor-pointer"
                        >
                          Changer
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleVerifyOwnerGoogle}
                          disabled={verifyingGoogle}
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2 px-3 text-xs font-semibold text-[#0F2942] hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="h-4 w-4 text-teal-700" />
                          {verifyingGoogle
                            ? 'Vérification Google...'
                            : 'Vérifier mon compte Google propriétaire'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRecoveryCodeField((v) => !v)}
                          className="text-[11px] font-medium text-teal-700 hover:underline cursor-pointer"
                        >
                          {showRecoveryCodeField
                            ? 'Masquer le code de récupération serveur'
                            : 'Ou utiliser le code de récupération serveur'}
                        </button>
                        {showRecoveryCodeField && (
                          <input
                            type="password"
                            value={recoveryCode}
                            onChange={(e) => setRecoveryCode(e.target.value)}
                            placeholder="Code de récupération serveur (ADMIN_RECOVERY_CODE)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 outline-none"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Nouveau nom d’utilisateur Administrateur
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={resetUsername}
                      onChange={(e) => setResetUsername(e.target.value)}
                      placeholder="Ex : dr.admin.2026"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Nouveau code secret
                    </label>
                    <div className="relative">
                      <input
                        type={showResetSecret ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={resetSecret}
                        onChange={(e) => setResetSecret(e.target.value)}
                        placeholder="Minimum 6 caractères"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetSecret((v) => !v)}
                        aria-label={showResetSecret ? 'Masquer le code' : 'Afficher le code'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                      >
                        {showResetSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 py-3 px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4 shrink-0" />
                    {submitting ? 'Mise à jour...' : 'Enregistrer et se connecter'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminLogin} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Nom d’utilisateur Administrateur
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="Votre nom d’utilisateur"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Code secret
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminSecret ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={adminSecret}
                        onChange={(e) => setAdminSecret(e.target.value)}
                        placeholder="Votre code secret"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminSecret((v) => !v)}
                        aria-label={showAdminSecret ? 'Masquer le code secret' : 'Afficher le code secret'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                      >
                        {showAdminSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2942] py-3 text-sm font-semibold text-white hover:bg-[#163A5D] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    {submitting ? 'Vérification...' : 'Se connecter'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResetUsername('');
                      setResetSecret('');
                      setShowAdminReset(true);
                      setError(null);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 py-2.5 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Réinitialiser le compte Administrateur (Nouveau mot de passe)
                  </button>
                </form>
              )
            ) : (
              <div>
                <div className="mb-5 flex border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setPractitionerTab('login');
                      setError(null);
                    }}
                    className={`border-b-2 pb-2.5 pr-5 text-sm font-medium transition-colors cursor-pointer ${
                      practitionerTab === 'login'
                        ? 'border-teal-600 text-[#0F2942]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Connexion
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPractitionerTab('register');
                      setError(null);
                    }}
                    className={`border-b-2 pb-2.5 px-5 text-sm font-medium transition-colors cursor-pointer ${
                      practitionerTab === 'register'
                        ? 'border-teal-600 text-[#0F2942]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Inscription praticien
                  </button>
                </div>

                {practitionerTab === 'login' ? (
                  <form onSubmit={handlePractitionerLogin} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1.5">
                        Adresse email
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={pracEmail}
                        onChange={(e) => setPracEmail(e.target.value)}
                        placeholder="prenom.nom@cabinet.fr"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1.5">
                        Mot de passe
                      </label>
                      <div className="relative">
                        <input
                          type={showPracPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={pracPassword}
                          onChange={(e) => setPracPassword(e.target.value)}
                          placeholder="Votre mot de passe"
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPracPassword((v) => !v)}
                          aria-label={showPracPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                        >
                          {showPracPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <LogIn className="h-4 w-4" />
                      {submitting ? 'Connexion...' : 'Se connecter à mon cabinet'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePractitionerRegister} className="space-y-3.5">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nom *
                        </label>
                        <input
                          type="text"
                          required
                          value={regLastName}
                          onChange={(e) => setRegLastName(e.target.value)}
                          placeholder="Ex : Benali"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Prénom *
                        </label>
                        <input
                          type="text"
                          required
                          value={regFirstName}
                          onChange={(e) => setRegFirstName(e.target.value)}
                          placeholder="Ex : Sarah"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Téléphone *
                        </label>
                        <input
                          type="tel"
                          required
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="+33 6 12 34 56 78"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Ville / Cabinet *
                        </label>
                        <input
                          type="text"
                          required
                          value={regCity}
                          onChange={(e) => setRegCity(e.target.value)}
                          placeholder="Ex : Lyon"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="praticien@cabinet.fr"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Spécialité
                        </label>
                        <select
                          value={regSpecialty}
                          onChange={(e) => setRegSpecialty(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        >
                          {ALL_SPECIALTIES.map((sp) => (
                            <option key={sp} value={sp}>
                              {sp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Mot de passe (min. 6 car.) *
                        </label>
                        <div className="relative">
                          <input
                            type={showRegPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Créez votre mot de passe"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((v) => !v)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                          >
                            {showRegPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Code d’invitation (optionnel)
                        </label>
                        <input
                          type="text"
                          value={regInviteCode}
                          onChange={(e) => setRegInviteCode(e.target.value.toUpperCase())}
                          placeholder="Ex : KIN-8F2A91"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <UserPlus className="h-4 w-4" />
                      {submitting ? 'Création du compte...' : 'Créer mon espace praticien'}
                    </button>
                    <p className="text-center text-xs text-slate-500">
                      Vos dossiers restent strictement confidentiels et isolés des autres
                      praticiens.
                    </p>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
