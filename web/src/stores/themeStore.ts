import { create } from 'zustand';
import type { ThemeName } from '@/types';

// ─────────────────────────────────────────────────────────────────────────────
// THEME STORE — theme name & persistence for the web app.
// Applies the chosen theme to <html data-theme="..."> so globals.css picks up
// the matching CSS variables, and remembers it between visits.
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'easytrip:theme';

interface ThemeStoreState {
  theme: ThemeName;
  themeName: ThemeName;
  isTransitioning: boolean;
  setTheme: (name: ThemeName) => void;
  setThemeName: (name: ThemeName) => void;
  setTransitioning: (transitioning: boolean) => void;
}

function applyTheme(name: ThemeName): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', name);
}

function initialTheme(): ThemeName {
  if (typeof window === 'undefined') return 'bubbly';
  const saved = localStorage.getItem(STORAGE_KEY) as ThemeName | null;
  return saved ?? 'bubbly';
}

export const useThemeStore = create<ThemeStoreState>((set) => ({
  theme: initialTheme(),
  themeName: initialTheme(),
  isTransitioning: false,
  setTheme: (theme) => {
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, theme);
    applyTheme(theme);
    set({ theme, themeName: theme });
  },
  setThemeName: (themeName) => {
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, themeName);
    applyTheme(themeName);
    set({ theme: themeName, themeName });
  },
  setTransitioning: (isTransitioning) => set({ isTransitioning }),
}));

export const useThemeName = () => useThemeStore((s) => s.themeName);
export const useIsThemeTransitioning = () =>
  useThemeStore((s) => s.isTransitioning);
