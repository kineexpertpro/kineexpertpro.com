import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Baby,
  Bone,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  FilePlus2,
  FileText,
  HeartPulse,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  TrendingUp,
  Upload,
  Users,
  Wind,
  X,
} from 'lucide-react';
import {
  api,
  connectRealtimeStream,
  setAuthToken,
  setSuspendedHandler,
  type RealtimeSyncStatus,
} from './lib/api';
import { testFirestoreConnection } from './lib/firebase';
import { getEvolutionBadgeClasses } from './lib/reportUtils';
import type { EvolutionStatus, PatientRecord, UserProfile } from './types/clinical';
import { AuthPortal } from './components/AuthPortal';
import { PatientStepperWorkspace } from './components/PatientStepperWorkspace';
import { ClinicalEncyclopedia } from './components/ClinicalEncyclopedia';
import { AdminConsole } from './components/AdminConsole';
import { SettingsView } from './components/SettingsView';
import {
  MobileInstallBanner,
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { ShareAppModal } from './components/ShareAppModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SkeletonLogo } from './components/SkeletonLogo';

type NavView =
  | 'dashboard'
  | 'patients'
  | 'encyclopedia'
  | 'supervision'
  | 'invitations'
  | 'settings';

const DESK_IMG = '/src/assets/images/assessment_desk_clinical_1798223252443.jpg';

const SPECIALTY_SHORTCUTS: Array<{
  label: string;
  category: string;
  icon: React.ElementType;
  tone: string;
}> = [
  {
    label: 'Orthopédie',
    category: 'Orthopédie & Traumatologie',
    icon: Bone,
    tone: 'text-teal-700 bg-teal-50 border-teal-100',
  },
  {
    label: 'Neurologie',
    category: 'Neurologie',
    icon: Brain,
    tone: 'text-indigo-700 bg-indigo-50 border-indigo-100',
  },
  {
    label: 'Pédiatrie',
    category: 'Pédiatrie',
    icon: Baby,
    tone: 'text-sky-700 bg-sky-50 border-sky-100',
  },
  {
    label: 'Rhumatologie',
    category: 'Rhumatologie',
    icon: Activity,
    tone: 'text-amber-700 bg-amber-50 border-amber-100',
  },
  {
    label: 'Respiratoire',
    category: 'Respiratoire',
    icon: Wind,
    tone: 'text-emerald-700 bg-emerald-50 border-emerald-100',
  },
  {
    label: 'Gériatrie',
    category: 'Gériatrie',
    icon: HeartPulse,
    tone: 'text-rose-700 bg-rose-50 border-rose-100',
  },
];

function computePrescribedTotal(p: PatientRecord): number {
  const rx = p.prescription;
  if (!rx) return 0;
  if (rx.mode === 'months') {
    const months = Number(rx.monthsInput) || 0;
    const freq = Number(rx.frequencyPerWeek) || 0;
    return months * freq * 4;
  }
  return Number(rx.totalSessionsInput) || 0;
}

function computeSessionsDone(p: PatientRecord): number {
  return (p.prescription?.baselineSessionsDone || 0) + (p.sessions?.length || 0);
}

function getLatestEvolutionStatus(p: PatientRecord): EvolutionStatus | null {
  const reports = p.reports || [];
  for (const r of reports) {
    if (r.evolutionStatus) return r.evolutionStatus;
  }
  return null;
}

function getInitials(name: string): string {
  const parts = (name || 'KP').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AppInner() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [suspendedMessage, setSuspendedMessage] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [patientInitialStep, setPatientInitialStep] = useState<number>(1);
  const [encyclopediaCategory, setEncyclopediaCategory] = useState<string>('Toutes');
  const [searchQuery, setSearchQuery] = useState('');
  const [adminActivePractitioners, setAdminActivePractitioners] = useState<number>(0);

  // Real-time multi-device sync state
  const [syncStatus, setSyncStatus] = useState<RealtimeSyncStatus>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isForcingSync, setIsForcingSync] = useState(false);
  const [adminSyncTick, setAdminSyncTick] = useState(0);

  const [toast, setToast] = useState<string | null>(null);
  const [incrementingPatientId, setIncrementingPatientId] = useState<string | null>(null);

  // Quick new patient modal
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [newPatientTargetStep, setNewPatientTargetStep] = useState<number>(1);
  const [newLastName, setNewLastName] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newAge, setNewAge] = useState('');
  const [newSex, setNewSex] = useState<'Femme' | 'Homme' | 'Autre'>('Femme');
  const [newPhone, setNewPhone] = useState('');
  const [newDoctor, setNewDoctor] = useState('');
  const [creatingPatient, setCreatingPatient] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    try {
      const legacyAuthKeys = [
        'kine_admin',
        'kine_admin_v1',
        'kine_admin_v2',
        'kineexpert_auth',
        'kineexpert_admin',
        'kineexpert_token',
        'kine_auth',
        'kine_session',
        'admin_creds',
        'admin_credentials',
      ];
      for (const key of legacyAuthKeys) {
        if (window.localStorage.getItem(key) !== null) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors in restricted browsers
    }
    testFirestoreConnection();
    setSuspendedHandler((msg) => {
      setAuthToken(null);
      setUser(null);
      setPatients([]);
      setSuspendedMessage(msg);
    });
  }, []);

  const loadPatients = async () => {
    setLoadingPatients(true);
    try {
      const res = await api.listPatients();
      setPatients(res.patients);
    } catch {
      // Handled by global suspension handler or inline state
    } finally {
      setLoadingPatients(false);
    }
  };

  const loadAdminMetric = async () => {
    try {
      const overview = await api.adminOverview();
      setAdminActivePractitioners((overview.activeCount ?? 0) + (overview.trialCount ?? 0));
    } catch {
      // Quietly ignore if unavailable
    }
  };

  const handleForceSync = async () => {
    if (!user || isForcingSync) return;
    setIsForcingSync(true);
    try {
      const res = await api.forceSync();
      setUser(res.user);
      setPatients(res.patients);
      if (typeof res.adminActivePractitioners === 'number') {
        setAdminActivePractitioners(res.adminActivePractitioners);
      }
      setLastSyncedAt(res.syncedAt);
      setAdminSyncTick((t) => t + 1);
      setSyncStatus('connected');
      showToast('Synchronisation temps réel effectuée.');
    } catch {
      showToast('Synchronisation impossible pour le moment.');
    } finally {
      setIsForcingSync(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadPatients();
    if (user.role === 'admin') {
      loadAdminMetric();
    }

    const disconnect = connectRealtimeStream({
      onStatusChange: (status) => {
        setSyncStatus(status);
        if (status === 'connected') {
          setLastSyncedAt(new Date().toISOString());
        }
      },
      onEvent: (event) => {
        setLastSyncedAt(event.timestamp || new Date().toISOString());

        if (event.type === 'patient:created' && event.payload?.patient) {
          const incoming = event.payload.patient as PatientRecord;
          if (incoming.practitionerId === user.id) {
            setPatients((prev) =>
              prev.some((p) => p.id === incoming.id) ? prev : [incoming, ...prev]
            );
          }
          if (user.role === 'admin') {
            setAdminSyncTick((t) => t + 1);
          }
        } else if (event.type === 'patient:updated' && event.payload?.patient) {
          const incoming = event.payload.patient as PatientRecord;
          if (incoming.practitionerId === user.id) {
            setPatients((prev) =>
              prev.some((p) => p.id === incoming.id)
                ? prev.map((p) => (p.id === incoming.id ? incoming : p))
                : [incoming, ...prev]
            );
          }
          if (user.role === 'admin') {
            setAdminSyncTick((t) => t + 1);
          }
        } else if (event.type === 'patient:deleted' && event.payload?.patientId) {
          const delId = String(event.payload.patientId);
          setPatients((prev) => prev.filter((p) => p.id !== delId));
          setSelectedPatientId((prev) => (prev === delId ? null : prev));
          if (user.role === 'admin') {
            setAdminSyncTick((t) => t + 1);
          }
        } else if (event.type === 'user:updated' && event.payload?.user) {
          const updatedUser = event.payload.user as UserProfile;
          if (updatedUser.id === user.id) {
            setUser(updatedUser);
          }
        } else if (
          (event.type === 'practitioner:updated' ||
            event.type === 'practitioner:deleted' ||
            event.type === 'invitation:updated') &&
          user.role === 'admin'
        ) {
          setAdminSyncTick((t) => t + 1);
          loadAdminMetric();
        } else if (event.type === 'store:updated') {
          loadPatients();
          if (user.role === 'admin') {
            setAdminSyncTick((t) => t + 1);
            loadAdminMetric();
          }
        }
      },
    });

    return () => {
      disconnect();
    };
  }, [user?.id, user?.role]);

  const handleAuthenticated = (authedUser: UserProfile, initialView?: 'admin' | 'dashboard') => {
    setSuspendedMessage(null);
    setUser(authedUser);
    setActiveView(
      initialView === 'admin' && authedUser.role === 'admin' ? 'supervision' : 'dashboard'
    );
    setSelectedPatientId(null);
    setPatientInitialStep(1);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout error
    }
    setAuthToken(null);
    setUser(null);
    setPatients([]);
    setSelectedPatientId(null);
    setPatientInitialStep(1);
  };

  const openNewPatientModal = (targetStep = 1) => {
    setNewPatientTargetStep(targetStep);
    setShowNewPatient(true);
  };

  const openPatientAtStep = (patientId: string, step = 1) => {
    setPatientInitialStep(step);
    setSelectedPatientId(patientId);
    setActiveView('patients');
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    const composed = `${newFirstName.trim()} ${newLastName.trim()}`.trim();
    if (composed.length < 2) return;
    setCreatingPatient(true);
    try {
      const res = await api.createPatient({
        firstName: newFirstName.trim(),
        lastName: newLastName.trim(),
        fullName: composed,
        age: Number(newAge) || 0,
        sex: newSex,
        phone: newPhone.trim(),
        prescribingDoctor: newDoctor.trim(),
      });
      setPatients((prev) => [res.patient, ...prev]);
      setNewLastName('');
      setNewFirstName('');
      setNewAge('');
      setNewPhone('');
      setNewDoctor('');
      setShowNewPatient(false);
      openPatientAtStep(res.patient.id, newPatientTargetStep);
    } finally {
      setCreatingPatient(false);
    }
  };

  const handleUpdatePatient = async (updated: PatientRecord) => {
    const res = await api.updatePatient(updated.id, updated);
    setPatients((prev) => prev.map((p) => (p.id === res.patient.id ? res.patient : p)));
  };

  const handleDeletePatient = async (id: string) => {
    await api.deletePatient(id);
    setPatients((prev) => prev.filter((p) => p.id !== id));
    setSelectedPatientId(null);
  };

  const handleQuickAddSession = async (p: PatientRecord) => {
    setIncrementingPatientId(p.id);
    try {
      const nextNum = computeSessionsDone(p) + 1;
      const newEntry = {
        id: `ses-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionNumber: nextNum,
        date: new Date().toISOString().slice(0, 10),
        notes: 'Séance enregistrée depuis le tableau de bord.',
      };
      const updated: PatientRecord = {
        ...p,
        sessions: [newEntry, ...(p.sessions || [])],
        updatedAt: new Date().toISOString(),
      };
      await handleUpdatePatient(updated);
      showToast(`Séance n°${nextNum} ajoutée pour ${p.fullName}.`);
    } catch {
      showToast('Impossible d’ajouter la séance pour le moment.');
    } finally {
      setIncrementingPatientId(null);
    }
  };

  const handleShareApp = () => {
    setShowShareModal(true);
  };

  const handleQuickImportDocs = () => {
    if (patients.length > 0) {
      openPatientAtStep(patients[0].id, 2);
    } else {
      openNewPatientModal(2);
    }
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedPatientId(null);
    setActiveView('patients');
  };

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) ?? null,
    [patients, selectedPatientId]
  );

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        (p.pathologies || []).join(' ').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q)
    );
  }, [patients, searchQuery]);

  const totalBilans = useMemo(
    () => patients.reduce((acc, p) => acc + (p.bilans?.length || 0), 0),
    [patients]
  );
  const totalReports = useMemo(
    () => patients.reduce((acc, p) => acc + (p.reports?.length || 0), 0),
    [patients]
  );
  const sessionsThisMonth = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return patients.reduce((acc, p) => {
      const monthCount = (p.sessions || []).filter((s) => (s.date || '').startsWith(ym)).length;
      return acc + monthCount;
    }, 0);
  }, [patients]);

  const totalSessionsAllTime = useMemo(
    () => patients.reduce((acc, p) => acc + computeSessionsDone(p), 0),
    [patients]
  );

  const improvingPatientsCount = useMemo(
    () =>
      patients.filter((p) => {
        const status = getLatestEvolutionStatus(p);
        return (
          status === 'En nette amélioration' ||
          status === 'En amélioration progressive' ||
          status === 'En amélioration'
        );
      }).length,
    [patients]
  );

  const todayFrench = useMemo(() => {
    return new Date().toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  if (!user || suspendedMessage) {
    return (
      <>
        <AuthPortal
          onAuthenticated={handleAuthenticated}
          suspendedMessage={suspendedMessage}
          onClearSuspended={() => setSuspendedMessage(null)}
        />
        <MobileInstallBanner />
        <OfflineIndicator />
      </>
    );
  }

  const clinicalNav: Array<{ id: NavView | 'new_bilan'; label: string; icon: React.ElementType }> = [
    { id: 'dashboard', label: 'Tableau de Bord', icon: LayoutDashboard },
    { id: 'new_bilan', label: 'Nouveau Bilan', icon: FilePlus2 },
    { id: 'patients', label: 'Dossiers Patients', icon: Users },
    { id: 'encyclopedia', label: 'Encyclopédie Clinique', icon: BookOpen },
  ];

  const adminNav: Array<{ id: NavView; label: string; icon: React.ElementType }> = [
    ...(user.role === 'admin'
      ? [
          { id: 'supervision' as NavView, label: 'Supervision Praticiens', icon: ShieldCheck },
          { id: 'invitations' as NavView, label: 'Invitations & Partage', icon: Link2 },
        ]
      : []),
    { id: 'settings', label: 'Paramètres & Sécurité', icon: Settings },
  ];

  const navigate = (target: NavView | 'new_bilan') => {
    setMobileMenuOpen(false);
    if (target === 'new_bilan') {
      openNewPatientModal(1);
      return;
    }
    setActiveView(target);
    if (target !== 'patients') {
      setSelectedPatientId(null);
    }
  };

  const pageTitle = selectedPatient
    ? selectedPatient.fullName
    : activeView === 'dashboard'
    ? 'Tableau de Bord'
    : activeView === 'patients'
    ? 'Dossiers Patients'
    : activeView === 'encyclopedia'
    ? 'Encyclopédie Clinique'
    : activeView === 'supervision'
    ? 'Supervision Praticiens'
    : activeView === 'invitations'
    ? 'Invitations & Partage'
    : 'Paramètres & Sécurité';

  const recentPatients = filteredPatients.slice(0, 6);

  const isSidebarCompact = sidebarCollapsed;
  const tabletFull = tabletExpanded;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F8FAFC] flex text-slate-900">
      {/* Sidebar Desktop (lg+) & Compact Rail Tablet (md) — cachée sur Smartphone (<768px) */}
      <aside
        className={`no-print hidden md:flex md:flex-col md:fixed md:inset-y-0 bg-[#0B132B] text-white border-r border-slate-800/80 transition-[width] duration-200 z-30 ${
          tabletFull ? 'md:w-64' : 'md:w-20'
        } ${isSidebarCompact ? 'lg:w-20' : 'lg:w-64'}`}
      >
        <div
          className={`flex items-center border-b border-white/10 h-16 px-3 ${
            tabletFull ? 'md:justify-between md:px-4' : 'md:justify-center'
          } ${isSidebarCompact ? 'lg:justify-center lg:px-2' : 'lg:justify-between lg:px-4'}`}
        >
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          >
            <SkeletonLogo size={34} />
            <span
              className={`items-center gap-1.5 min-w-0 ${
                tabletFull ? 'md:flex' : 'md:hidden'
              } ${isSidebarCompact ? 'lg:hidden' : 'lg:flex'}`}
            >
              <span className="font-display text-sm font-bold tracking-tight text-white truncate">
                KinéExpert Pro
              </span>
              <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-teal-300 shrink-0">
                PRO
              </span>
            </span>
          </button>

          {/* Toggle Desktop */}
          {!isSidebarCompact && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="hidden lg:flex rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-label="Réduire la barre latérale"
              title="Réduire la barre latérale"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          {/* Toggle Tablet close */}
          {tabletFull && (
            <button
              type="button"
              onClick={() => setTabletExpanded(false)}
              className="hidden md:flex lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer min-h-[40px] min-w-[40px] items-center justify-center"
              aria-label="Réduire le menu tablette"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Expand button Desktop when collapsed */}
        {isSidebarCompact && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-label="Déplier la barre latérale"
              title="Déplier la barre latérale"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}
        {/* Expand button Tablet when compact rail */}
        {!tabletFull && (
          <div className="hidden md:flex lg:hidden justify-center pt-3">
            <button
              type="button"
              onClick={() => setTabletExpanded(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Agrandir le menu tablette"
              title="Afficher les libellés"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          <div>
            <p
              className={`px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 ${
                tabletFull ? 'md:block' : 'md:hidden'
              } ${isSidebarCompact ? 'lg:hidden' : 'lg:block'}`}
            >
              Espace Clinique
            </p>
            <div className="space-y-1">
              {clinicalNav.map((item) => {
                const Icon = item.icon;
                const active = item.id !== 'new_bilan' && activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    title={item.label}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition-colors cursor-pointer ${
                      tabletFull ? 'md:justify-start md:text-left' : 'md:justify-center md:px-2'
                    } ${
                      isSidebarCompact
                        ? 'lg:justify-center lg:px-2'
                        : 'lg:justify-start lg:text-left lg:px-3'
                    } ${
                      active
                        ? 'bg-[#0D9488] text-white shadow-sm'
                        : item.id === 'new_bilan'
                        ? 'text-teal-300 hover:bg-white/10 hover:text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span
                      className={`truncate whitespace-nowrap ${
                        tabletFull ? 'md:inline' : 'md:hidden'
                      } ${isSidebarCompact ? 'lg:hidden' : 'lg:inline'}`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p
              className={`px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-400 ${
                tabletFull ? 'md:block' : 'md:hidden'
              } ${isSidebarCompact ? 'lg:hidden' : 'lg:block'}`}
            >
              {user.role === 'admin' ? 'Espace Administrateur' : 'Préférences'}
            </p>
            <div className="space-y-1">
              {adminNav.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    title={item.label}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition-colors cursor-pointer ${
                      tabletFull ? 'md:justify-start md:text-left' : 'md:justify-center md:px-2'
                    } ${
                      isSidebarCompact
                        ? 'lg:justify-center lg:px-2'
                        : 'lg:justify-start lg:text-left lg:px-3'
                    } ${
                      active
                        ? 'bg-[#0D9488] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span
                      className={`truncate whitespace-nowrap ${
                        tabletFull ? 'md:inline' : 'md:hidden'
                      } ${isSidebarCompact ? 'lg:hidden' : 'lg:inline'}`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-white/10 p-3 space-y-2">
          <div
            className={`px-2 py-1 ${
              tabletFull ? 'md:block' : 'md:hidden'
            } ${isSidebarCompact ? 'lg:hidden' : 'lg:block'}`}
          >
            <p className="text-sm font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-xs text-slate-400 truncate">
              {user.role === 'admin' ? 'Direction Générale' : user.clinicCity || 'Praticien invité'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Déconnexion"
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 min-h-[44px] text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer ${
              tabletFull ? 'md:justify-start' : 'md:justify-center md:px-2'
            } ${isSidebarCompact ? 'lg:justify-center lg:px-2' : 'lg:justify-start lg:px-3'}`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span
              className={`whitespace-nowrap ${
                tabletFull ? 'md:inline' : 'md:hidden'
              } ${isSidebarCompact ? 'lg:hidden' : 'lg:inline'}`}
            >
              Déconnexion
            </span>
          </button>
        </div>
      </aside>

      {/* Drawer Mobile (< 768px) */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-[#0B132B] text-white h-full z-10 shadow-2xl">
            <div className="flex items-center justify-between px-4 h-16 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <SkeletonLogo size={32} />
                <span className="font-display text-sm font-bold text-white">KinéExpert Pro</span>
                <span className="rounded bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-300">
                  PRO
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Fermer le menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-5">
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                  Espace Clinique
                </p>
                <div className="space-y-1">
                  {clinicalNav.map((item) => {
                    const Icon = item.icon;
                    const active = item.id !== 'new_bilan' && activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                          active ? 'bg-[#0D9488] text-white' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                  {user.role === 'admin' ? 'Espace Administrateur' : 'Préférences'}
                </p>
                <div className="space-y-1">
                  {adminNav.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                          active ? 'bg-[#0D9488] text-white' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </nav>
            <div className="border-t border-white/10 p-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowShareModal(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg bg-[#0D9488] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#0F766E] cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                Inviter un confrère (QR Code)
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Déconnexion
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 max-w-full pb-20 md:pb-0 transition-[padding] duration-200 ${
          tabletFull ? 'md:pl-64' : 'md:pl-20'
        } ${isSidebarCompact ? 'lg:pl-20' : 'lg:pl-64'}`}
      >
        {/* Minimal Top Mobile Header (< 768px) */}
        <header className="no-print sticky top-0 z-30 flex md:hidden h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 backdrop-blur px-3">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <SkeletonLogo size={30} />
            <span className="font-display text-sm font-bold text-[#0B132B] truncate">
              KinéExpert Pro
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleForceSync}
              disabled={isForcingSync}
              className="flex items-center justify-center h-10 w-10 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
              aria-label="Forcer la synchronisation"
              title={
                syncStatus === 'connected'
                  ? 'Synchronisé en temps réel'
                  : 'Reconnexion en cours'
              }
            >
              {isForcingSync ? (
                <RefreshCw className="h-4 w-4 animate-spin text-[#0D9488]" />
              ) : syncStatus === 'offline' ? (
                <CloudOff className="h-4 w-4 text-red-600" />
              ) : (
                <Cloud className="h-4 w-4 text-emerald-600" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex items-center justify-center h-10 w-10 rounded-lg border border-slate-200 bg-white text-[#0B132B] cursor-pointer"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Sticky Top Header Bar (Tablet & Desktop md+) */}
        <header className="no-print sticky top-0 z-20 hidden md:flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 backdrop-blur px-5 lg:px-8">
          <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xl">
            <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un patient, une pathologie..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:ring-2 focus:ring-[#0D9488]/15 outline-none transition-colors"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Live Cloud Sync Indicator + Force Sync */}
            <button
              type="button"
              onClick={handleForceSync}
              disabled={isForcingSync}
              title="Cliquer pour forcer la synchronisation multi-appareils"
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                syncStatus === 'connected'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : syncStatus === 'offline'
                  ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              {isForcingSync ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : syncStatus === 'offline' ? (
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Cloud className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden xl:inline">
                {isForcingSync
                  ? 'Synchronisation...'
                  : syncStatus === 'connected'
                  ? 'Synchronisé en temps réel'
                  : syncStatus === 'offline'
                  ? 'Hors ligne'
                  : 'Reconnexion...'}
              </span>
              <span className="xl:hidden">
                {isForcingSync ? 'Sync...' : syncStatus === 'connected' ? 'Cloud Actif' : 'Sync'}
              </span>
            </button>

            <div className="hidden 2xl:block">
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              title="Inviter un kinésithérapeute — Lien, QR Code, WhatsApp & Email"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4 text-[#0D9488]" />
              <span>Inviter</span>
            </button>

            <button
              type="button"
              onClick={() => openNewPatientModal(1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau Bilan</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('settings')}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200/80 bg-white pl-1.5 pr-3 py-1 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              title="Paramètres du compte"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0B132B] text-[11px] font-bold text-white shrink-0">
                {getInitials(user.fullName)}
              </span>
              <span className="hidden lg:flex flex-col text-left leading-tight min-w-0">
                <span className="text-xs font-semibold text-[#0B132B] truncate max-w-[140px]">
                  {user.fullName}
                </span>
                <span className="text-[10px] text-slate-500">
                  {user.role === 'admin' ? 'Administrateur' : 'Praticien'}
                </span>
              </span>
            </button>
          </div>
        </header>

        {/* Inline Toast Feedback */}
        {toast && (
          <div className="no-print fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-medium text-white shadow-lg border border-slate-700">
            <Check className="h-4 w-4 text-teal-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeView === 'dashboard' && (
            <div className="space-y-6">
              {/* Welcome Banner */}
              <section className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden items-stretch">
                <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
                  <div>
                    <p className="text-xs font-semibold text-[#0D9488] capitalize">
                      {todayFrench}
                    </p>
                    <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#0B132B] text-balance tracking-tight">
                      Bonjour, {user.fullName}
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-2xl">
                      {patients.length > 0
                        ? `Vous suivez actuellement ${patients.length} patient(s) avec ${sessionsThisMonth} séance(s) réalisée(s) ce mois-ci et ${totalReports} rapport(s) généré(s).`
                        : 'Créez votre premier dossier patient pour lancer un bilan clinique guidé en 7 étapes, importer des ordonnances et générer vos rapports PDF ou Word.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openNewPatientModal(1)}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Démarrer un Bilan
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('patients')}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Users className="h-4 w-4" />
                      Voir les Dossiers
                    </button>
                  </div>
                </div>
                <div className="hidden lg:block lg:col-span-4 relative bg-slate-100">
                  <img
                    src={DESK_IMG}
                    alt="Poste d'évaluation clinique de kinésithérapie"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent pointer-events-none" />
                </div>
              </section>

              {/* 4 KPI Metric Cards */}
              <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">Patients Actifs</p>
                    <Users className="h-4 w-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-[#0B132B] tabular-nums">
                    {patients.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Dossiers suivis au cabinet</p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">Séances Réalisées ce Mois</p>
                    <Activity className="h-4 w-4 text-[#0D9488] shrink-0" />
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-[#0D9488] tabular-nums">
                    {sessionsThisMonth}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {totalSessionsAllTime} séance(s) cumulées
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">Bilans & Rapports Générés</p>
                    <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-[#0B132B] tabular-nums">
                    {totalBilans + totalReports}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {totalBilans} bilan(s) · {totalReports} rapport(s)
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      {user.role === 'admin' ? 'Praticiens Invités Actifs' : 'Dossiers en Progression'}
                    </p>
                    {user.role === 'admin' ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold text-emerald-700 tabular-nums">
                    {user.role === 'admin' ? adminActivePractitioners : improvingPatientsCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {user.role === 'admin'
                      ? 'Comptes actifs ou en essai'
                      : 'Statut en amélioration clinique'}
                  </p>
                </div>
              </section>

              {/* Main Split View: 65% / 35% */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                {/* Left Column (65% -> 8/12): Patients Récents & Suivi des Séances */}
                <section className="lg:col-span-8 rounded-xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#0B132B]">
                        Patients Récents & Suivi des Séances
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Progression des séances prescrites et actions cliniques rapides.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatientId(null);
                        setActiveView('patients');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Tout voir</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {loadingPatients ? (
                    <div className="p-6 space-y-3">
                      <div className="h-16 rounded-lg bg-slate-100" />
                      <div className="h-16 rounded-lg bg-slate-100" />
                      <div className="h-16 rounded-lg bg-slate-100" />
                    </div>
                  ) : recentPatients.length === 0 ? (
                    <div className="p-12 text-center">
                      <Users className="mx-auto h-9 w-9 text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-slate-700">
                        {searchQuery.trim()
                          ? `Aucun patient ne correspond à « ${searchQuery} ».`
                          : 'Aucun dossier patient enregistré pour le moment.'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Démarrez un nouveau bilan pour suivre vos séances et éditer vos rapports.
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewPatientModal(1)}
                        className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-4 w-4" />
                        Créer mon premier dossier
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {recentPatients.map((p) => {
                        const done = computeSessionsDone(p);
                        const prescribed = computePrescribedTotal(p);
                        const pct = prescribed > 0 ? Math.min(100, Math.round((done / prescribed) * 100)) : 0;
                        const evo = getLatestEvolutionStatus(p);
                        const isAdding = incrementingPatientId === p.id;
                        return (
                          <div
                            key={p.id}
                            className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col gap-3.5"
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openPatientAtStep(p.id, 1)}
                                    className="font-display text-sm font-bold text-[#0B132B] hover:text-[#0D9488] transition-colors cursor-pointer text-left truncate"
                                  >
                                    {p.fullName}
                                  </button>
                                  <span className="text-xs text-slate-400">·</span>
                                  <span className="text-xs text-slate-500 tabular-nums">
                                    {p.age > 0 ? `${p.age} ans` : 'Âge n/c'}
                                  </span>
                                  {evo ? (
                                    <span
                                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getEvolutionBadgeClasses(
                                        evo
                                      )}`}
                                    >
                                      {evo}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-medium text-slate-500">
                                      En cours de suivi
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-slate-600 truncate max-w-xl">
                                  {p.pathologies && p.pathologies.length > 0
                                    ? p.pathologies.join(' · ')
                                    : 'Pathologies à renseigner'}
                                </p>
                              </div>

                              <div className="sm:text-right shrink-0 min-w-[140px]">
                                <div className="flex items-center justify-between sm:justify-end gap-2 text-xs font-semibold tabular-nums text-[#0B132B]">
                                  <span>
                                    {prescribed > 0 ? `${done} / ${prescribed} séances` : `${done} séance(s)`}
                                  </span>
                                </div>
                                {prescribed > 0 && (
                                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all ${
                                        pct >= 100 ? 'bg-emerald-600' : 'bg-[#0D9488]'
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openPatientAtStep(p.id, 1)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                Continuer Bilan
                              </button>
                              <button
                                type="button"
                                disabled={isAdding}
                                onClick={() => handleQuickAddSession(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                {isAdding ? 'Ajout...' : '+1 Séance'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openPatientAtStep(p.id, 7)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FileText className="h-3.5 w-3.5 text-slate-400" />
                                Générer Rapport
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Right Column (35% -> 4/12): Accès Rapide par Spécialité + Raccourcis */}
                <div className="lg:col-span-4 space-y-6">
                  <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="font-display text-sm font-bold text-[#0B132B]">
                        Accès Rapide par Spécialité
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setEncyclopediaCategory('Toutes');
                          navigate('encyclopedia');
                        }}
                        className="text-xs font-medium text-[#0D9488] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        15 fiches
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {SPECIALTY_SHORTCUTS.map((spec) => {
                        const Icon = spec.icon;
                        return (
                          <button
                            key={spec.label}
                            type="button"
                            onClick={() => {
                              setEncyclopediaCategory(spec.category);
                              setActiveView('encyclopedia');
                            }}
                            className="flex items-center gap-2.5 rounded-lg border border-slate-200/80 bg-white p-3 text-left hover:border-teal-300 hover:bg-teal-50/40 transition-colors cursor-pointer group"
                          >
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 ${spec.tone}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="text-xs font-semibold text-[#0B132B] group-hover:text-teal-800 truncate">
                              {spec.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                    <h2 className="font-display text-sm font-bold text-[#0B132B]">
                      Raccourcis Rapides
                    </h2>
                    <button
                      type="button"
                      onClick={handleQuickImportDocs}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-left hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Upload className="h-4 w-4 text-[#0D9488] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0B132B] truncate">
                            Importer Ordonnance / EMG
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Ouvre directement l’analyse IA (Étape 2)
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={handleShareApp}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-left hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Share2 className="h-4 w-4 text-[#0B132B] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0B132B] truncate">
                            Partager l’Application
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            QR Code, WhatsApp, Email & lien direct
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                    </button>
                  </section>
                </div>
              </div>
            </div>
          )}

          {activeView === 'patients' &&
            (selectedPatient ? (
              <PatientStepperWorkspace
                key={`${selectedPatient.id}-${patientInitialStep}`}
                patient={selectedPatient}
                practitionerName={user.fullName}
                clinicCity={user.clinicCity}
                enableArabicTranslation={user.enableArabicTranslation}
                initialStep={patientInitialStep}
                onBack={() => setSelectedPatientId(null)}
                onUpdatePatient={handleUpdatePatient}
                onDeletePatient={handleDeletePatient}
              />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-[#0B132B]">
                      {pageTitle}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                      Espace confidentiel et isolé ({filteredPatients.length} dossier(s) affiché(s)).
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                    <div className="relative md:hidden w-full">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher un patient..."
                        className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-base focus:border-[#0D9488] outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          Effacer filtre
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openNewPatientModal(1)}
                        className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-[#0D9488] px-4 py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white hover:bg-[#0F766E] cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-4 w-4" />
                        Nouveau Patient
                      </button>
                    </div>
                  </div>
                </div>

                {loadingPatients ? (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-6 space-y-3 shadow-sm">
                    <div className="h-12 rounded bg-slate-100" />
                    <div className="h-12 rounded bg-slate-100" />
                  </div>
                ) : filteredPatients.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-12 text-center shadow-sm">
                    <p className="text-sm font-semibold text-slate-700">
                      Aucun dossier patient trouvé.
                    </p>
                    <button
                      type="button"
                      onClick={() => openNewPatientModal(1)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Créer un dossier
                    </button>
                  </div>
                ) : (
                  <>
                  {/* Smartphone vertical patient cards (< 768px) */}
                  <div className="md:hidden space-y-3">
                    {filteredPatients.map((p) => {
                      const done = computeSessionsDone(p);
                      const prescribed = computePrescribedTotal(p);
                      const evo = getLatestEvolutionStatus(p);
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-display text-sm font-bold text-[#0B132B] truncate">
                                {p.fullName}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {p.age > 0 ? `${p.age} ans` : 'Âge n/c'} · {p.sex}
                              </p>
                            </div>
                            <span className="text-xs font-semibold tabular-nums text-[#0B132B] shrink-0">
                              {prescribed > 0 ? `${done}/${prescribed}` : `${done} s.`}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {p.pathologies && p.pathologies.length > 0
                              ? p.pathologies.join(' · ')
                              : 'Pathologies à renseigner'}
                          </p>
                          {evo && (
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getEvolutionBadgeClasses(
                                evo
                              )}`}
                            >
                              {evo}
                            </span>
                          )}
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => openPatientAtStep(p.id, 1)}
                              className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0B132B] cursor-pointer"
                            >
                              Ouvrir
                            </button>
                            <button
                              type="button"
                              onClick={() => openPatientAtStep(p.id, 7)}
                              className="min-h-[44px] rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-800 cursor-pointer"
                            >
                              Rapport
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop / Tablet Table */}
                  <div className="hidden md:block rounded-xl border border-slate-200/80 bg-white overflow-x-auto shadow-sm">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3.5">Patient</th>
                          <th className="px-5 py-3.5">Pathologies</th>
                          <th className="px-5 py-3.5">Progression</th>
                          <th className="px-5 py-3.5">Évolution</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPatients.map((p) => {
                          const done = computeSessionsDone(p);
                          const prescribed = computePrescribedTotal(p);
                          const evo = getLatestEvolutionStatus(p);
                          return (
                            <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="px-5 py-3.5">
                                <p className="font-semibold text-[#0B132B]">{p.fullName}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {p.age > 0 ? `${p.age} ans` : 'Âge n/c'} · {p.sex} · {p.phone || '—'}
                                </p>
                              </td>
                              <td className="px-5 py-3.5 text-xs text-slate-700 max-w-xs truncate">
                                {p.pathologies && p.pathologies.length > 0
                                  ? p.pathologies.join(', ')
                                  : 'Non renseignées'}
                              </td>
                              <td className="px-5 py-3.5 text-xs font-semibold tabular-nums text-[#0B132B] whitespace-nowrap">
                                {prescribed > 0 ? `${done} / ${prescribed}` : `${done} séance(s)`}
                              </td>
                              <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                                {evo ? (
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getEvolutionBadgeClasses(
                                      evo
                                    )}`}
                                  >
                                    {evo}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">En cours</span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openPatientAtStep(p.id, 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 cursor-pointer"
                                  >
                                    Ouvrir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openPatientAtStep(p.id, 7)}
                                    className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                                  >
                                    Rapport
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </div>
            ))}

          {activeView === 'encyclopedia' && (
            <ClinicalEncyclopedia initialCategory={encyclopediaCategory} />
          )}

          {activeView === 'supervision' && user.role === 'admin' && (
            <AdminConsole section="supervision" syncTick={adminSyncTick} />
          )}

          {activeView === 'invitations' && user.role === 'admin' && (
            <AdminConsole section="invitations" syncTick={adminSyncTick} />
          )}

          {activeView === 'settings' && (
            <SettingsView
              user={user}
              onUserUpdated={setUser}
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              syncing={isForcingSync}
              onForceSync={handleForceSync}
            />
          )}
        </main>

        {/* Bottom Navigation Bar Smartphone (< 768px) : 4 icônes pouce-friendly + safe-area */}
        <nav
          aria-label="Navigation mobile"
          className="no-print fixed bottom-0 inset-x-0 z-50 h-16 pb-safe flex items-center justify-around border-t border-slate-200 bg-white/95 backdrop-blur md:hidden shadow-[0_-2px_10px_rgba(15,23,42,0.06)]"
        >
          {[
            { id: 'dashboard' as const, label: 'Accueil', icon: LayoutDashboard },
            { id: 'new_bilan' as const, label: 'Nouveau Bilan', icon: FilePlus2 },
            { id: 'patients' as const, label: 'Patients', icon: Users },
            { id: 'encyclopedia' as const, label: 'Encyclopédie', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const active = item.id !== 'new_bilan' && activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-1 flex-col items-center justify-center gap-1 h-full px-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'text-[#0D9488]'
                    : item.id === 'new_bilan'
                    ? 'text-[#0B132B]'
                    : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Modal Nouveau Bilan / Patient */}
      {showNewPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B132B]">
                  Nouveau Bilan Patient
                </h2>
                {newPatientTargetStep === 2 && (
                  <p className="text-xs text-teal-700 mt-0.5">
                    Ouverture directe sur l’importation d’ordonnance / EMG.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowNewPatient(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePatient} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nom *</label>
                  <input
                    type="text"
                    required
                    value={newLastName}
                    onChange={(e) => setNewLastName(e.target.value)}
                    placeholder="Moreau"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D9488] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prénom *</label>
                  <input
                    type="text"
                    required
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    placeholder="Claire"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D9488] outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Âge</label>
                  <input
                    type="number"
                    min={0}
                    max={130}
                    value={newAge}
                    onChange={(e) => setNewAge(e.target.value)}
                    placeholder="45"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#0D9488] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sexe</label>
                  <select
                    value={newSex}
                    onChange={(e) => setNewSex(e.target.value as 'Femme' | 'Homme' | 'Autre')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0D9488] outline-none"
                  >
                    <option value="Femme">Femme</option>
                    <option value="Homme">Homme</option>
                    <option value="Autre">Autre</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="06 12 34 56 78"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D9488] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Médecin prescripteur
                </label>
                <input
                  type="text"
                  value={newDoctor}
                  onChange={(e) => setNewDoctor(e.target.value)}
                  placeholder="Dr. Lefebvre"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D9488] outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPatient(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creatingPatient}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                >
                  {creatingPatient ? 'Création...' : `Ouvrir l’étape ${newPatientTargetStep}`}
                  <ChevronLeft className="h-3.5 w-3.5 rotate-180" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showShareModal && (
        <ShareAppModal onClose={() => setShowShareModal(false)} />
      )}

      <MobileInstallBanner />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
