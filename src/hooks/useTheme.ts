import { useCallback, useEffect, useRef, useState } from 'react';
import { ThemeMode } from '../types/interview';

const THEME_STORAGE_KEY = 'interviewlab_theme_v1';

function readInitialTheme(preferred?: ThemeMode): ThemeMode {
  if (preferred === 'light' || preferred === 'dark') {
    return preferred;
  }
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  }
  return 'dark';
}

export function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#020D2F' : '#F3F6FC');
  }
}

export function useTheme(profileTheme?: ThemeMode) {
  const [theme, setThemeState] = useState<ThemeMode>(() => readInitialTheme(profileTheme));
  const prevProfileThemeRef = useRef<ThemeMode | undefined>(profileTheme);

  useEffect(() => {
    if (profileTheme !== prevProfileThemeRef.current) {
      prevProfileThemeRef.current = profileTheme;
      if (profileTheme === 'light' || profileTheme === 'dark') {
        setThemeState(profileTheme);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(THEME_STORAGE_KEY, profileTheme);
        }
        applyThemeToDom(profileTheme);
      }
    }
  }, [profileTheme]);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    }
    applyThemeToDom(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      }
      applyThemeToDom(next);
      return next;
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}
