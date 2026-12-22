import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { DEFAULT_LEVEL, LEVELS, Level } from './game/ai';
import { DEFAULT_TARGET, MAX_TARGET, MIN_TARGET } from './game/engine';

/** Player choices kept on the device between launches. Nothing leaves the phone. */
export interface Settings {
  target: number;
  level: Level;
  /** The rules are shown once, on first launch. */
  rulesSeen: boolean;
}

const STORAGE_KEY = 'fanti.settings.v1';
const DEFAULTS: Settings = { target: DEFAULT_TARGET, level: DEFAULT_LEVEL, rulesSeen: false };

/** Accept only values this version understands; anything else falls back to the default. */
function sanitize(raw: unknown): Settings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const target =
    typeof value.target === 'number' && value.target >= MIN_TARGET && value.target <= MAX_TARGET
      ? Math.round(value.target)
      : DEFAULTS.target;
  const level = LEVELS.includes(value.level as Level) ? (value.level as Level) : DEFAULTS.level;
  return { target, level, rulesSeen: value.rulesSeen === true };
}

interface SettingsContextValue {
  settings: Settings;
  /** False until the saved settings have been read. */
  loaded: boolean;
  update: (change: Partial<Settings>) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((text) => (text ? sanitize(JSON.parse(text)) : DEFAULTS))
      .catch(() => DEFAULTS)
      .then((saved) => {
        if (cancelled) return;
        setSettings(saved);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback((change: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...change };
      // Saving is best effort: if it fails, the choice still holds until the app closes.
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, loaded, update }), [settings, loaded, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used inside SettingsProvider');
  return value;
}
