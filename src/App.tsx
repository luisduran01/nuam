import { useEffect, useState } from 'react';
import { ApiHubView } from './components/ApiHubView.tsx';

function readDarkModePreference(): boolean {
  try {
    return localStorage.getItem('nuam_dark_mode') === 'true';
  } catch {
    return false;
  }
}

export default function App() {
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

  return (
    <ApiHubView
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((prev) => !prev)}
    />
  );
}
