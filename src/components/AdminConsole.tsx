import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Mail,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserPlus,
  Clock,
  Eye,
  FileText,
  X,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AdminOverviewResponse,
  GeneratedReport,
  Invitation,
  PatientRecord,
  UserProfile,
} from '../types/clinical';
import { ReportPreviewModal } from './ReportPreviewModal';
import { ShareAppModal } from './ShareAppModal';
import { getEvolutionBadgeClasses } from '../lib/reportUtils';

interface AdminConsoleProps {
  section?: 'all' | 'supervision' | 'invitations';
  syncTick?: number;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({ section = 'all', syncTick = 0 }) => {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Supervision inspection state
  const [inspectingPractitioner, setInspectingPractitioner] = useState<UserProfile | null>(null);
  const [inspectedPatients, setInspectedPatients] = useState<PatientRecord[]>([]);
  const [loadingInspection, setLoadingInspection] = useState(false);
  const [inspectedReport, setInspectedReport] = useState<{
    patient: PatientRecord;
    report: GeneratedReport;
  } | null>(null);

  // Invite generator state
  const [trialDays, setTrialDays] = useState<string>('15');
  const [inviteNote, setInviteNote] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<{
    inviteCode?: string;
    trialLabel?: string;
    note?: string;
  } | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await api.adminOverview();
      setData(overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [syncTick]);

  useEffect(() => {
    if (!inspectingPractitioner || syncTick === 0) return;
    let active = true;
    api
      .adminPractitionerRecords(inspectingPractitioner.id)
      .then((res) => {
        if (active) setInspectedPatients(res.patients);
      })
      .catch(() => {
        // Keep currently loaded records silently if transient
      });
    return () => {
      active = false;
    };
  }, [syncTick, inspectingPractitioner?.id]);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const buildInviteUrl = (code: string) => {
    return `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const parsedDays = trialDays === 'unlimited' ? null : Number(trialDays);
      const res = await api.createInvitation({
        trialDays: parsedDays,
        note: inviteNote.trim(),
      });
      setInviteNote('');
      flash(`Invitation ${res.invitation.code} créée.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de création.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async (inv: Invitation) => {
    const url = buildInviteUrl(inv.code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(inv.id);
      flash('Lien d’invitation copié dans le presse-papiers.');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      flash(`Lien : ${url}`);
    }
  };

  const handleWhatsApp = (inv: Invitation) => {
    const url = buildInviteUrl(inv.code);
    const label = inv.trialDays ? `${inv.trialDays} jours d’essai` : 'Accès illimité';
    const text = `Bonjour, je vous invite à rejoindre KinéExpert Pro (${label}). Utilisez votre lien sécurisé : ${url}`;
    const a = document.createElement('a');
    a.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleEmail = (inv: Invitation) => {
    const url = buildInviteUrl(inv.code);
    const subject = 'Invitation à KinéExpert Pro — Espace Praticien';
    const label = inv.trialDays ? `${inv.trialDays} jours d’essai` : 'Accès illimité';
    const body = `Bonjour,\n\nVous êtes invité(e) à créer votre espace praticien isolé sur KinéExpert Pro (${label}).\n\nLien d'inscription : ${url}\nCode d'invitation : ${inv.code}\n\nCordialement,\nAdministration KinéExpert Pro`;
    const a = document.createElement('a');
    a.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handlePractitionerAction = async (
    id: string,
    action: 'activate' | 'suspend' | 'extend_trial',
    days?: number | null
  ) => {
    try {
      await api.updatePractitionerAccess(id, { action, days });
      flash(
        action === 'activate'
          ? 'Compte praticien activé.'
          : action === 'suspend'
          ? 'Accès suspendu immédiatement.'
          : 'Période d’essai mise à jour.'
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    }
  };

  const handleDeletePractitioner = async (id: string) => {
    try {
      await api.deletePractitioner(id);
      setConfirmDeleteId(null);
      flash('Compte praticien et données isolées supprimés.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleDeleteInvite = async (id: string) => {
    try {
      await api.deleteInvitation(id);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleInspectPractitioner = async (prac: UserProfile) => {
    setInspectingPractitioner(prac);
    setLoadingInspection(true);
    setInspectedPatients([]);
    try {
      const res = await api.adminPractitionerRecords(prac.id);
      setInspectedPatients(res.patients);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les dossiers du praticien.');
    } finally {
      setLoadingInspection(false);
    }
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B132B]">
            {section === 'invitations'
              ? 'Invitations & Partage'
              : section === 'supervision'
              ? 'Supervision Praticiens'
              : 'Administration & Praticiens'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {section === 'invitations'
              ? 'Générez des liens d’accès isolés en 1 clic et partagez-les directement par WhatsApp ou Email.'
              : section === 'supervision'
              ? 'Suivi qualité en lecture seule des praticiens invités, de leurs dossiers et rapports générés.'
              : 'Supervision des accès, génération des invitations en 1 clic et suivi d’activité des kinésithérapeutes invités.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShareTarget({})}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5" />
            Partager & QR Code
          </button>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 4-column summary strip */}
      {(section === 'all' || section === 'supervision') && (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Praticiens inscrits</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0B132B] tabular-nums">
            {data?.totalPractitioners ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data?.suspendedCount ?? 0} suspendu(s)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Actifs / En essai</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-700 tabular-nums">
            {(data?.activeCount ?? 0) + (data?.trialCount ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data?.activeCount ?? 0} illimité · {data?.trialCount ?? 0} essai
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Patients gérés</p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0B132B] tabular-nums">
            {data?.totalPatients ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Espaces isolés</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Bilans & Rapports IA</p>
          <p className="mt-2 font-display text-3xl font-bold text-teal-700 tabular-nums">
            {(data?.totalBilans ?? 0) + (data?.totalReports ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data?.totalBilans ?? 0} bilans · {data?.totalReports ?? 0} rapports
          </p>
        </div>
      </div>
      )}

      {/* 1-Click Invitation Generator */}
      {(section === 'all' || section === 'invitations') && (
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="h-5 w-5 text-teal-700" />
          <h2 className="font-display text-base font-bold text-[#0F2942]">
            Générateur d’invitations en 1 clic
          </h2>
        </div>

        <form
          onSubmit={handleCreateInvite}
          className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Durée d’accès accordée
            </label>
            <select
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 outline-none"
            >
              <option value="7">Essai 7 jours</option>
              <option value="15">Essai 15 jours</option>
              <option value="30">Essai 30 jours</option>
              <option value="unlimited">Accès illimité</option>
            </select>
          </div>
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Note interne (nom du confrère ou cabinet)
            </label>
            <input
              type="text"
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="Ex : Cabinet Kiné Bellecour — Dr. Dupont"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={creatingInvite}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2942] py-2 px-4 text-sm font-semibold text-white hover:bg-[#163A5D] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Link2 className="h-4 w-4" />
              Générer l’invitation
            </button>
          </div>
        </form>

        {data && data.invitations.length > 0 && (
          <div className="mt-5 divide-y divide-slate-100 border-t border-slate-200">
            {data.invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-semibold text-[#0F2942]">{inv.code}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-xs text-slate-600">
                      {inv.trialDays ? `Essai ${inv.trialDays} j` : 'Accès illimité'}
                    </span>
                    {inv.note && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs text-slate-600 truncate">{inv.note}</span>
                      </>
                    )}
                    {inv.usedByName && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-medium text-emerald-700">
                          Utilisée par {inv.usedByName}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Créée le {formatDate(inv.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(inv)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === inv.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copier le lien d’invitation
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(inv)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Envoyer par WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmail(inv)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Envoyer par Email
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShareTarget({
                        inviteCode: inv.code,
                        trialLabel: inv.trialDays ? `Essai ${inv.trialDays} j` : 'Accès illimité',
                        note: inv.note,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR Code
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteInvite(inv.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    aria-label="Supprimer l'invitation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Live Practitioner Monitoring Table */}
      {(section === 'all' || section === 'supervision') && (
      <section className="rounded-xl border border-slate-200/80 bg-white overflow-hidden shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-base font-bold text-[#0F2942]">
            Suivi en direct des praticiens ({data?.practitioners.length ?? 0})
          </h2>
        </div>

        {loading && !data ? (
          <div className="p-6 space-y-3 animate-pulse">
            <div className="h-10 rounded bg-slate-100" />
            <div className="h-10 rounded bg-slate-100" />
          </div>
        ) : !data || data.practitioners.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Aucun praticien invité n’est encore inscrit.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Générez un lien d’invitation ci-dessus et partagez-le par WhatsApp ou Email.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Praticien & Contact</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3 text-right">Usage</th>
                  <th className="px-4 py-3">Statut / Essai</th>
                  <th className="px-4 py-3 text-right">Contrôle d’accès</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.practitioners.map((prac) => (
                  <tr key={prac.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-[#0F2942]">{prac.fullName}</p>
                      <p className="text-xs text-slate-600">
                        {prac.specialty} · {prac.clinicCity}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {prac.email} · {prac.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-600 whitespace-nowrap">
                      <p>Inscrit : {formatDate(prac.createdAt)}</p>
                      <p className="mt-1 text-slate-500">
                        Actif : {formatDate(prac.lastActiveAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-right text-xs tabular-nums whitespace-nowrap">
                      <p className="font-semibold text-[#0F2942]">
                        {prac.patientsCount ?? 0} patient(s)
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {prac.bilansCount ?? 0} bilan(s) · {prac.reportsCount ?? 0} rapport(s)
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs whitespace-nowrap">
                      {prac.status === 'active' ? (
                        <span className="font-semibold text-emerald-700">Actif · Illimité</span>
                      ) : prac.status === 'suspended' ? (
                        <span className="font-semibold text-red-700">Suspendu</span>
                      ) : (
                        <span className="font-semibold text-amber-800 tabular-nums">
                          Essai · {prac.remainingTrialDays ?? 0} j restant(s)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInspectPractitioner(prac)}
                          className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspecter
                        </button>
                        {prac.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => handlePractitionerAction(prac.id, 'activate')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Activer
                          </button>
                        )}
                        <div className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              handlePractitionerAction(
                                prac.id,
                                'extend_trial',
                                val === 'unlimited' ? null : Number(val)
                              );
                              e.target.value = '';
                            }}
                            aria-label="Définir ou prolonger l'essai"
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 cursor-pointer"
                          >
                            <option value="">Essai...</option>
                            <option value="7">+7 jours</option>
                            <option value="15">+15 jours</option>
                            <option value="30">+30 jours</option>
                            <option value="unlimited">Illimité</option>
                          </select>
                        </div>
                        {prac.status !== 'suspended' && (
                          <button
                            type="button"
                            onClick={() => handlePractitionerAction(prac.id, 'suspend')}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                          >
                            <ShieldBan className="h-3.5 w-3.5" />
                            Suspendre
                          </button>
                        )}
                        {confirmDeleteId === prac.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeletePractitioner(prac.id)}
                              className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(prac.id)}
                            className="rounded-md border border-slate-200 p-1 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            aria-label="Supprimer le compte"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* Modale de supervision Super-Admin (lecture seule) */}
      {inspectingPractitioner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">
                  Supervision Qualité (Lecture seule)
                </p>
                <h3 className="font-display text-lg font-bold text-[#0B132B]">
                  {inspectingPractitioner.fullName} — {inspectingPractitioner.clinicCity}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {inspectingPractitioner.email} · {inspectingPractitioner.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingPractitioner(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-4">
              {loadingInspection ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                  Chargement des dossiers et rapports...
                </div>
              ) : inspectedPatients.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
                  Ce praticien n’a encore créé aucun dossier patient.
                </div>
              ) : (
                inspectedPatients.map((pat) => (
                  <div
                    key={pat.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div>
                        <p className="font-semibold text-sm text-[#0B132B]">
                          {pat.fullName} · {pat.age} ans
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {(pat.pathologies || []).join(', ') || 'Pathologie non renseignée'}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-teal-700 tabular-nums">
                        {(pat.prescription?.baselineSessionsDone || 0) + (pat.sessions?.length || 0)} séance(s) ·{' '}
                        {pat.bilans?.length || 0} bilan(s)
                      </span>
                    </div>

                    {(pat.reports || []).length === 0 ? (
                      <p className="text-xs text-slate-400">Aucun rapport généré pour ce patient.</p>
                    ) : (
                      <div className="space-y-2">
                        {pat.reports.map((rep) => (
                          <div
                            key={rep.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#0B132B] truncate">
                                {rep.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                <span>
                                  {new Date(rep.reportDate || rep.createdAt).toLocaleDateString('fr-FR')}
                                </span>
                                {rep.evolutionStatus && (
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.2 font-semibold ${getEvolutionBadgeClasses(
                                      rep.evolutionStatus
                                    )}`}
                                  >
                                    {rep.evolutionStatus}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setInspectedReport({ patient: pat, report: rep })}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Consulter le rapport
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 flex items-center justify-between text-xs text-slate-500">
              <span>
                Confidentialité : vos propres dossiers Administrateur restent 100 % invisibles pour ce praticien.
              </span>
              <button
                type="button"
                onClick={() => setInspectingPractitioner(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectedReport && inspectingPractitioner && (
        <ReportPreviewModal
          patient={inspectedReport.patient}
          report={inspectedReport.report}
          practitionerName={inspectingPractitioner.fullName}
          clinicCity={inspectingPractitioner.clinicCity}
          enableArabicTranslation={false}
          readOnly
          onClose={() => setInspectedReport(null)}
        />
      )}

      {shareTarget && (
        <ShareAppModal
          inviteCode={shareTarget.inviteCode}
          trialLabel={shareTarget.trialLabel}
          note={shareTarget.note}
          onClose={() => setShareTarget(null)}
        />
      )}
    </div>
  );
};
