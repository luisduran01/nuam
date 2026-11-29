import { useCallback, useEffect, useState } from 'react';
import { AppShell, type NavSection } from './components/AppShell.tsx';
import { AssistantView } from './components/AssistantView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { Dj1948View } from './components/Dj1948View.tsx';
import { LoginView } from './components/LoginView.tsx';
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
import { supabase, subscribeSupabaseRealtime } from './lib/supabase.ts';
import type {
  AuditLog,
  AuthSession,
  DashboardSummary,
  Dj1948Batch,
  NuamUser,
  RoleDefinition,
  TaxQualification,
} from './types/nuam.ts';

const EMPTY_SUMMARY: DashboardSummary = {
  totalCalificaciones: 0,
  vigentes: 0,
  borrador: 0,
  presentadas: 0,
  cargasDj1948: 0,
  yoyGrowthPct: 0,
  totalMontoBruto: 0,
  byMarket: [
    { market: 'CL', label: 'Santiago (CL)', count: 0, montoTotal: 0 },
    { market: 'PE', label: 'Lima (PE)', count: 0, montoTotal: 0 },
    { market: 'CO', label: 'Colombia (CO)', count: 0, montoTotal: 0 },
  ],
  byYear: [
    { year: 2023, vigentes: 0, borrador: 0, presentadas: 0 },
    { year: 2024, vigentes: 0, borrador: 0, presentadas: 0 },
    { year: 2025, vigentes: 0, borrador: 0, presentadas: 0 },
    { year: 2026, vigentes: 0, borrador: 0, presentadas: 0 },
  ],
};

function readDarkModePreference(): boolean {
  try {
    return localStorage.getItem('nuam_dark_mode') === 'true';
  } catch {
    return false;
  }
}

const LOCAL_USERS_KEY = 'nuam_stored_users_v1';

function getStoredCustomUsers(): NuamUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveStoredCustomUsers(users: NuamUser[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch {}
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [rememberSession, setRememberSession] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordRecoveryRequested, setPasswordRecoveryRequested] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => readDarkModePreference());

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [qualifications, setQualifications] = useState<TaxQualification[]>([]);
  const [batches, setBatches] = useState<Dj1948Batch[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<NuamUser[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>(() => Object.values(ROLE_DEFINITIONS));
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());
  const [searchQuery, setSearchQuery] = useState('');

  const [qualModalOpen, setQualModalOpen] = useState(false);
  const [editingQual, setEditingQual] = useState<TaxQualification | null>(null);
  const [presentModalOpen, setPresentModalOpen] = useState(false);

  useEffect(() => {
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        clearStoredSession();
        setSession(null);
        setSummary(null);
        setQualifications([]);
        setBatches([]);
        setAuditLogs([]);
        setUsers([]);
        setPasswordRecoveryRequested(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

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

  const handleTokenRefresh = useCallback(
    (nextSession: AuthSession) => {
      setSession(nextSession);
      saveStoredSession(nextSession, rememberSession);
    },
    [rememberSession]
  );

  const fetchAllData = useCallback(
    async (activeSession: AuthSession) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const [sumRes, qualRes, batchRes, auditRes, usersRes, rolesRes] = await Promise.all([
          nuamApi.getSummary(activeSession, handleTokenRefresh),
          nuamApi.getQualifications(activeSession, handleTokenRefresh),
          nuamApi.getBatches(activeSession, handleTokenRefresh),
          nuamApi.getAuditLogs(activeSession, handleTokenRefresh),
          nuamApi.getUsers(activeSession, handleTokenRefresh),
          nuamApi.getRoles(activeSession, handleTokenRefresh),
        ]);
        let mergedUsers = usersRes || [];
        const localCustom = getStoredCustomUsers();
        if (localCustom.length > 0) {
          const apiIds = new Set(mergedUsers.map((u) => u.id));
          const apiEmails = new Set(mergedUsers.map((u) => u.email.toLowerCase()));
          const onlyLocal = localCustom.filter((lu) => !apiIds.has(lu.id) && !apiEmails.has(lu.email.toLowerCase()));
          mergedUsers = [...mergedUsers, ...onlyLocal];
        }

        setSummary(sumRes);
        setQualifications(qualRes);
        setBatches(batchRes);
        setAuditLogs(auditRes);
        setUsers(mergedUsers);
        setRoles(rolesRes);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al sincronizar datos.';
        if (message.includes('401') || message.toLowerCase().includes('expirada')) {
          clearStoredSession();
          setSession(null);
          setAuthError('Su sesión JWT ha expirado. Ingrese nuevamente.');
        } else {
          setDataError(message);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [handleTokenRefresh]
  );

  useEffect(() => {
    if (!session) return;
    void fetchAllData(session);

    const unsubSupabase = subscribeSupabaseRealtime(() => {
      void fetchAllData(session);
    });
    const refreshInterval = window.setInterval(() => {
      void fetchAllData(session);
    }, 60_000);

    return () => {
      window.clearInterval(refreshInterval);
      unsubSupabase();
    };
  }, [session?.accessToken, fetchAllData]);

  const handleAuthenticated = (newSession: AuthSession, remember: boolean) => {
    setAuthError(null);
    setRememberSession(remember);
    saveStoredSession(newSession, remember);
    setSession(newSession);
    setActiveSection('dashboard');
  };

  const handleLogout = async () => {
    let supabaseLogoutError: string | null = null;
    if (session) {
      try {
        await nuamApi.logout(session);
      } catch {
        // Ignore network errors on logout
      }
    }
    if (supabase) {
      try {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) supabaseLogoutError = error.message;
      } catch (err) {
        supabaseLogoutError =
          err instanceof Error ? err.message : 'No se pudo cerrar la sesión de Supabase.';
      }
    }
    clearStoredSession();
    setSession(null);
    setSummary(null);
    setQualifications([]);
    setBatches([]);
    setAuditLogs([]);
    setUsers([]);
    setDataError(null);
    setAuthError(
      supabaseLogoutError
        ? `Se cerró la sesión NUAM, pero no la sesión de autenticación: ${supabaseLogoutError}`
        : null
    );
  };

  if (!session) {
    return (
      <LoginView
        externalError={authError}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onAuthenticated={handleAuthenticated}
        passwordRecoveryRequested={passwordRecoveryRequested}
        onPasswordRecoveryComplete={() => setPasswordRecoveryRequested(false)}
      />
    );
  }

  return (
    <>
      <AppShell
        session={session}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onOpenNewQualification={() => {
          setEditingQual(null);
          setQualModalOpen(true);
        }}
        onOpenPresentModal={() => setPresentModalOpen(true)}
        onLogout={handleLogout}
        recentAlerts={auditLogs}
        qualifications={qualifications}
        users={users}
        loadingData={loadingData}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            summary={summary}
            auditLogs={auditLogs}
            loading={loadingData}
            error={dataError}
            onRefresh={() => void fetchAllData(session)}
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery('')}
          />
        )}

        {activeSection === 'qualifications' && (
          <QualificationsView
            items={qualifications}
            loading={loadingData}
            permissions={session.permissions}
            searchQuery={searchQuery}
            onOpenNew={() => {
              setEditingQual(null);
              setQualModalOpen(true);
            }}
            onEdit={(q) => {
              setEditingQual(q);
              setQualModalOpen(true);
            }}
            onApprove={async (q) => {
              await nuamApi.updateQualification(
                session,
                q.id,
                { estado: 'VIGENTE' },
                handleTokenRefresh
              );
              await fetchAllData(session);
            }}
            onDelete={async (q) => {
              await nuamApi.deleteQualification(session, q.id, handleTokenRefresh);
              await fetchAllData(session);
            }}
          />
        )}

        {activeSection === 'dj1948' && (
          <Dj1948View
            batches={batches}
            permissions={session.permissions}
            onRefresh={() => void fetchAllData(session)}
            onUpload={async (payload) => {
              await nuamApi.uploadDj1948(session, payload, handleTokenRefresh);
              await fetchAllData(session);
            }}
            onDeleteBatch={async (batch) => {
              await nuamApi.deleteBatch(session, batch.id, handleTokenRefresh);
              await fetchAllData(session);
            }}
          />
        )}

        {activeSection === 'assistant' && (
          <AssistantView
            session={session}
            onRefreshed={handleTokenRefresh}
          />
        )}

        {activeSection === 'reports' && (
          <RealtimeReportsView
            summary={summary ?? EMPTY_SUMMARY}
            qualifications={qualifications}
            batches={batches}
            auditLogs={auditLogs}
            activeUsersCount={users.filter((u) => u.active).length || 1}
            lastSyncedAt={lastSyncedAt}
            onTriggerSync={() => void fetchAllData(session)}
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
            onCreateUser={async (payload) => {
              try {
                const created = await nuamApi.createUser(session, payload, handleTokenRefresh);
                const currentLocal = getStoredCustomUsers().filter((u) => u.email.toLowerCase() !== payload.email.toLowerCase());
                saveStoredCustomUsers([...currentLocal, created]);
              } catch {
                // Si la API remota está en modo de prueba o falla la conexión, guardar localmente
                const fallbackUser: NuamUser = {
                  id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  email: payload.email.trim().toLowerCase(),
                  fullName: payload.fullName.trim(),
                  role: payload.role,
                  market: payload.market,
                  active: true,
                  lastLoginAt: null,
                  createdAt: new Date().toISOString(),
                };
                const currentLocal = getStoredCustomUsers().filter((u) => u.email.toLowerCase() !== payload.email.toLowerCase());
                saveStoredCustomUsers([...currentLocal, fallbackUser]);
              }
              await fetchAllData(session);
            }}
            onUpdateUser={async (id, payload) => {
              try {
                await nuamApi.updateUser(session, id, payload, handleTokenRefresh);
              } catch {
                // Actualizar en almacenamiento local si falla en la API remota
              }
              const currentLocal = getStoredCustomUsers().map((u) => {
                if (u.id === id) {
                  return {
                    ...u,
                    ...(payload.fullName ? { fullName: payload.fullName } : {}),
                    ...(payload.role ? { role: payload.role } : {}),
                    ...(payload.market ? { market: payload.market } : {}),
                    ...(payload.active !== undefined ? { active: payload.active } : {}),
                  };
                }
                return u;
              });
              saveStoredCustomUsers(currentLocal);
              await fetchAllData(session);
            }}
            onDeleteUser={async (user) => {
              try {
                await nuamApi.deleteUser(session, user.id, handleTokenRefresh);
              } catch {
                // Eliminar en almacenamiento local
              }
              const currentLocal = getStoredCustomUsers().filter((u) => u.id !== user.id && u.email.toLowerCase() !== user.email.toLowerCase());
              saveStoredCustomUsers(currentLocal);
              setUsers((prev) => prev.filter((u) => u.id !== user.id));
              await fetchAllData(session);
            }}
          />
        )}
      </AppShell>

      <QualificationModal
        open={qualModalOpen}
        editing={editingQual}
        onClose={() => {
          setQualModalOpen(false);
          setEditingQual(null);
        }}
        onSave={async (payload) => {
          if (editingQual) {
            await nuamApi.updateQualification(session, editingQual.id, payload, handleTokenRefresh);
          } else {
            await nuamApi.createQualification(session, payload, handleTokenRefresh);
          }
          await fetchAllData(session);
        }}
      />

      <PresentDj1948Modal
        open={presentModalOpen}
        onClose={() => setPresentModalOpen(false)}
        onPresent={async (year) => {
          const result = await nuamApi.presentDj1948(session, year, handleTokenRefresh);
          await fetchAllData(session);
          return result;
        }}
      />
    </>
  );
}
