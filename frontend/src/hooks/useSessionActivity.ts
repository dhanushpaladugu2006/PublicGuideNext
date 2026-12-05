import { useCallback, useState } from 'react';
import { Language } from '../types';

export type ActivityKind = 'chat' | 'voice' | 'scheme' | 'document' | 'translate' | 'legal';

export interface SessionActivityEntry {
  id: string;
  kind: ActivityKind;
  language: Language;
  timestamp: string;
}

const STORAGE_KEY = 'publicguide_session_activity_v1';
const MAX_ENTRIES = 50;

const VALID_KINDS = new Set<ActivityKind>([
  'chat',
  'voice',
  'scheme',
  'document',
  'translate',
  'legal',
]);

function readStoredActivities(): SessionActivityEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SessionActivityEntry => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      return (
        typeof obj.id === 'string' &&
        typeof obj.kind === 'string' &&
        VALID_KINDS.has(obj.kind as ActivityKind) &&
        (obj.language === 'en' || obj.language === 'te') &&
        typeof obj.timestamp === 'string'
      );
    });
  } catch {
    return [];
  }
}

export function useSessionActivity() {
  const [activities, setActivities] = useState<SessionActivityEntry[]>(() =>
    readStoredActivities()
  );

  // Records only generic service category, language, and timestamp (never PII or user text)
  const recordActivity = useCallback((kind: ActivityKind, language: Language) => {
    const entry: SessionActivityEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      language,
      timestamp: new Date().toISOString(),
    };
    setActivities((prev) => {
      const next = [entry, ...prev].slice(0, MAX_ENTRIES);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const clearActivity = useCallback(() => {
    setActivities([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    activities,
    recordActivity,
    clearActivity,
  };
}
