import { useCallback, useEffect, useState } from 'react';
import { ApiHubView } from './components/ApiHubView.tsx';
import { FrontendLoginGate } from './components/FrontendLoginGate.tsx';
import { getApiUrl } from './lib/api.ts';
import type { AuthSession } from './types/nuam.ts';

function readDarkModePreference(): boolean {
  try {
    return localStorage.getItem('nuam_dark_mode') === 'true';
  } catch {
    return false;
  }
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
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

  const handleLogout = useCallback(async () => {
    const token = session?.accessToken;
    setSession(null);
    if (!token) return;
    try {
      await fetch(getApiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Session already cleared locally in memory
    }
  }, [session?.accessToken]);

  if (!session) {
    return (
      <FrontendLoginGate
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onAuthenticated={setSession}
      />
    );
  }

  return (
    <ApiHubView
      session={session}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      onLogout={() => void handleLogout()}
    />
  );
}
