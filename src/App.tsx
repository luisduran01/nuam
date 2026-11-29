import { useCallback, useEffect, useState } from 'react';
import { ApiHubView } from './components/ApiHubView.tsx';
import { FrontendLoginGate } from './components/FrontendLoginGate.tsx';
import {
  clearStoredSession,
  loadStoredSession,
  nuamApi,
  saveStoredSession,
} from './lib/api.ts';
import type { AuthSession } from './types/nuam.ts';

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

  const handleAuthenticated = useCallback((nextSession: AuthSession) => {
    setSession(nextSession);
    saveStoredSession(nextSession, false);
  }, []);

  const handleSessionRefreshed = useCallback((nextSession: AuthSession) => {
    setSession(nextSession);
    saveStoredSession(nextSession, true);
  }, []);

  const handleLogout = useCallback(async () => {
    const active = session;
    setSession(null);
    clearStoredSession();
    if (!active) return;
    try {
      await nuamApi.logout(active);
    } catch {
      // Already cleared locally
    }
  }, [session]);

  if (!session) {
    return (
      <FrontendLoginGate
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <ApiHubView
      session={session}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      onLogout={() => void handleLogout()}
      onSessionRefreshed={handleSessionRefreshed}
    />
  );
}
