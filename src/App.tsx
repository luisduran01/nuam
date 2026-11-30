import { useCallback, useEffect, useState } from 'react';
import { ApiHubView } from './components/ApiHubView.tsx';
import { AppShell, type NavSection } from './components/AppShell.tsx';
import { AssistantView } from './components/AssistantView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { Dj1948View } from './components/Dj1948View.tsx';
import { FrontendLoginGate } from './components/FrontendLoginGate.tsx';
import { GovernanceCenterView } from './components/GovernanceCenterView.tsx';
import { ProjectQaView } from './components/ProjectQaView.tsx';
import {
  PresentDj1948Modal,
  QualificationModal,
} from './components/QualificationModal.tsx';
import { QualificationsView } from './components/QualificationsView.tsx';
import { RealtimeReportsView } from './components/RealtimeReportsView.tsx';
import { UsersAdminView } from './components/UsersAdminView.tsx';
import {
  ROLE_DEFINITIONS,
  clearStoredSession,
  loadStoredSession,
  nuamApi,
  saveStoredSession,
} from './lib/api.ts';
import type {
  AuditLog,
  AuthSession,
  ComplianceDeadline,
  DashboardSummary,
  Dj1948Batch,
  MarketCode,
  NuamUser,
  RoleDefinition,
  TaxAnomaly,
  TaxQualification,
  UserRole,
} from './types/nuam.ts';

function readDarkModePreference(): boolean {
  try {
    return localStorage.getItem('nuam_dark_mode') === 'true';
  } catch {
    return false;
  }
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [darkMode, setDarkMode] = useState<boolean>(() => readDarkModePreference());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');

  // Operational state from backend API
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [qualifications, setQualifications] = useState<TaxQualification[]>([]);
  const [batches, setBatches] = useState<Dj1948Batch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<NuamUser[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>(() => Object.values(ROLE_DEFINITIONS));
  const [deadlines, setDeadlines] = useState<ComplianceDeadline[]>([]);
  const [anomalies, setAnomalies] = useState<TaxAnomaly[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());

  // Modals
  const [qualModalOpen, setQualModalOpen] = useState(false);
  const [editingQual, setEditingQual] = useState<TaxQualification | null>(null);
  const [presentModalOpen, setPresentModalOpen] = useState(false);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('nuam_dark_mode', String(darkMode));
    } catch {
      // Ignore storage access restrictions
    }
  }, [darkMode]);

  const handleSessionRefreshed = useCallback((nextSession: AuthSession) => {
    setSession(nextSession);
    saveStoredSession(nextSession, true);
  }, []);

  const handleAuthenticated = useCallback((nextSession: AuthSession) => {
    setSession(nextSession);
    saveStoredSession(nextSession, false);
    setActiveSection('dashboard');
  }, []);

  const refreshAllData = useCallback(async () => {
    if (!session) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [
        summaryData,
        qualData,
        batchData,
        auditData,
        deadlineData,
        anomalyData,
        usersData,
        rolesData,
      ] = await Promise.all([
        nuamApi.getSummary(session, handleSessionRefreshed),
        nuamApi.getQualifications(session, handleSessionRefreshed),
        nuamApi.getBatches(session, handleSessionRefreshed),
        nuamApi.getAuditLogs(session, handleSessionRefreshed),
        nuamApi.getDeadlines('ALL').catch(() => [] as ComplianceDeadline[]),
        nuamApi.getAnomalies(session, handleSessionRefreshed).catch(() => [] as TaxAnomaly[]),
        session.permissions.manageUsers
          ? nuamApi.getUsers(session, handleSessionRefreshed).catch(() => [] as NuamUser[])
          : Promise.resolve([] as NuamUser[]),
        nuamApi
          .getRoles(session, handleSessionRefreshed)
          .catch(() => Object.values(ROLE_DEFINITIONS)),
      ]);

      setSummary(summaryData);
      setQualifications(qualData);
      setBatches(batchData);
      setAuditLogs(auditData);
      setDeadlines(deadlineData);
      setAnomalies(anomalyData);
      setUsers(usersData);
      if (rolesData.length > 0) setRoles(rolesData);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Error sincronizando datos con el servidor.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [session, handleSessionRefreshed]);

  useEffect(() => {
    if (!session) return;
    void refreshAllData();
  }, [session, refreshAllData]);

  // Periodic background sync every 20 seconds while authenticated
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      void refreshAllData();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [session, refreshAllData]);

  const handleLogout = useCallback(async () => {
    const active = session;
    setSession(null);
    clearStoredSession();
    setSummary(null);
    setQualifications([]);
    setBatches([]);
    setAuditLogs([]);
    setUsers([]);
    setAnomalies([]);
    if (!active) return;
    try {
      await nuamApi.logout(active);
    } catch {
      // Already cleared locally
    }
  }, [session]);

  const handleSaveQualification = async (payload: Partial<TaxQualification>) => {
    if (!session) return;
    if (editingQual) {
      await nuamApi.updateQualification(session, editingQual.id, payload, handleSessionRefreshed);
    } else {
      await nuamApi.createQualification(session, payload, handleSessionRefreshed);
    }
    setEditingQual(null);
    await refreshAllData();
  };

  const handleApproveQualification = async (item: TaxQualification) => {
    if (!session) return;
    await nuamApi.updateQualification(
      session,
      item.id,
      { estado: 'VIGENTE' },
      handleSessionRefreshed
    );
    await refreshAllData();
  };

  const handleDeleteQualification = async (item: TaxQualification) => {
    if (!session) return;
    await nuamApi.deleteQualification(session, item.id, handleSessionRefreshed);
    await refreshAllData();
  };

  const handleDuplicateQualification = async (item: TaxQualification) => {
    if (!session) return;
    await nuamApi.duplicateQualification(session, item.id, handleSessionRefreshed);
    await refreshAllData();
  };

  const handleUploadDj1948 = async (payload: {
    fileName: string;
    ejercicio: number;
    processType: string;
    content: string;
  }) => {
    if (!session) return undefined;
    const batch = await nuamApi.uploadDj1948(session, payload, handleSessionRefreshed);
    await refreshAllData();
    return batch;
  };

  const handleDeleteBatch = async (batch: Dj1948Batch) => {
    if (!session) return;
    await nuamApi.deleteBatch(session, batch.id, handleSessionRefreshed);
    await refreshAllData();
  };

  const handlePresentDj1948 = async (year: number) => {
    if (!session) return { presentedCount: 0, folio: '' };
    const result = await nuamApi.presentDj1948(session, year, handleSessionRefreshed);
    await refreshAllData();
    return result;
  };

  const handleCreateUser = async (payload: {
    email: string;
    fullName: string;
    role: UserRole;
    market: MarketCode;
    password?: string;
  }) => {
    if (!session) return;
    await nuamApi.createUser(session, payload, handleSessionRefreshed);
    await refreshAllData();
  };

  const handleUpdateUser = async (
    id: string,
    payload: Partial<{
      fullName: string;
      role: UserRole;
      market: MarketCode;
      active: boolean;
      password?: string;
    }>
  ) => {
    if (!session) return;
    await nuamApi.updateUser(session, id, payload, handleSessionRefreshed);
    await refreshAllData();
  };

  const handleDeleteUser = async (user: NuamUser) => {
    if (!session) return;
    await nuamApi.deleteUser(session, user.id, handleSessionRefreshed);
    await refreshAllData();
  };

  if (!session) {
    return (
      <FrontendLoginGate
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const fallbackSummary: DashboardSummary = summary ?? {
    totalCalificaciones: qualifications.length,
    vigentes: qualifications.filter((q) => q.estado === 'VIGENTE').length,
    borrador: qualifications.filter((q) => q.estado === 'BORRADOR').length,
    presentadas: qualifications.filter((q) => q.estado === 'PRESENTADO').length,
    cargasDj1948: batches.length,
    yoyGrowthPct: 20,
    totalMontoBruto: qualifications.reduce((acc, q) => acc + q.montoBruto, 0),
    byMarket: [],
    byYear: [],
  };

  return (
    <>
      <AppShell
        session={session}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onOpenNewQualification={() => {
          setEditingQual(null);
          setQualModalOpen(true);
        }}
        onOpenPresentModal={() => setPresentModalOpen(true)}
        onLogout={() => void handleLogout()}
        recentAlerts={auditLogs}
        qualifications={qualifications}
        users={users}
        loadingData={loadingData}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            session={session}
            onRefreshed={handleSessionRefreshed}
            summary={summary}
            auditLogs={auditLogs}
            loading={loadingData}
            error={dataError}
            onRefresh={() => void refreshAllData()}
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery('')}
            anomaliesCount={anomalies.length}
            deadlines={deadlines}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        )}

        {activeSection === 'qualifications' && (
          <QualificationsView
            session={session}
            onRefreshed={handleSessionRefreshed}
            items={qualifications}
            loading={loadingData}
            permissions={session.permissions}
            searchQuery={searchQuery}
            onOpenNew={() => {
              setEditingQual(null);
              setQualModalOpen(true);
            }}
            onEdit={(item) => {
              setEditingQual(item);
              setQualModalOpen(true);
            }}
            onApprove={(item) => void handleApproveQualification(item)}
            onDelete={(item) => void handleDeleteQualification(item)}
            onDuplicate={handleDuplicateQualification}
            onBulkComplete={() => void refreshAllData()}
          />
        )}

        {activeSection === 'dj1948' && (
          <Dj1948View
            session={session}
            onRefreshed={handleSessionRefreshed}
            batches={batches}
            permissions={session.permissions}
            onRefresh={() => void refreshAllData()}
            onUpload={handleUploadDj1948}
            onDeleteBatch={handleDeleteBatch}
          />
        )}

        {activeSection === 'reports' && (
          <RealtimeReportsView
            summary={fallbackSummary}
            qualifications={qualifications}
            batches={batches}
            auditLogs={auditLogs}
            activeUsersCount={users.length > 0 ? users.filter((u) => u.active).length : 4}
            lastSyncedAt={lastSyncedAt}
            onTriggerSync={() => void refreshAllData()}
          />
        )}

        {activeSection === 'governance' && (
          <GovernanceCenterView
            session={session}
            onRefreshed={handleSessionRefreshed}
            onSyncTrigger={() => void refreshAllData()}
          />
        )}

        {activeSection === 'users' && (
          <UsersAdminView
            users={users}
            roles={roles}
            loading={loadingData}
            currentUserId={session.user.id}
            permissions={session.permissions}
            searchQuery={searchQuery}
            onCreateUser={handleCreateUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        )}

        {activeSection === 'assistant' && (
          <AssistantView session={session} onRefreshed={handleSessionRefreshed} />
        )}

        {activeSection === 'apihub' && (
          <ApiHubView
            session={session}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onLogout={() => void handleLogout()}
            embedded
          />
        )}

        {activeSection === 'projectqa' && (
          <ProjectQaView session={session} onRefreshed={handleSessionRefreshed} />
        )}
      </AppShell>

      <QualificationModal
        open={qualModalOpen}
        editing={editingQual}
        session={session}
        onClose={() => {
          setQualModalOpen(false);
          setEditingQual(null);
        }}
        onSave={handleSaveQualification}
      />

      <PresentDj1948Modal
        open={presentModalOpen}
        onClose={() => setPresentModalOpen(false)}
        onPresent={handlePresentDj1948}
      />
    </>
  );
}
