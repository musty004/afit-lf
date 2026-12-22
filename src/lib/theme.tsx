import { Moon, Sun } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'lfhub-theme';
const META: Record<Theme, string> = { dark: '#0c1524', light: '#edf1f6' };

function initial(): Theme {
  if (typeof document !== 'undefined') {
    const set = document.documentElement.dataset.theme;
    if (set === 'light' || set === 'dark') return set;
  }
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* storage unavailable */ }
  return 'dark';
}

const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[theme]);
    try { localStorage.setItem(KEY, theme); } catch { /* storage unavailable */ }
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/** Reads the current theme's colours for charts, which need real colour values. */
export function useThemeColors(names: string[]) {
  const { theme } = useTheme();
  const [colors, setColors] = useState<Record<string, string>>({});
  const key = names.join(',');
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    setColors(Object.fromEntries(key.split(',').map((n) => [n, css.getPropertyValue(`--${n}`).trim()])));
  }, [theme, key]);
  return colors;
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-raised hover:text-ink ${className}`}>
      {theme === 'dark' ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}
